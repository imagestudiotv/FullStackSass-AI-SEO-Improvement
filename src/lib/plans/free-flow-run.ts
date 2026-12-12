import "server-only";

import { and, asc, eq, gte, inArray, sql } from "drizzle-orm";

import { customerTitleSql, heldFromCustomerSql } from "@/lib/articles/review";
import { db } from "@/lib/db";
import { articles, emailPreferences, member, notifications, user, websites } from "@/lib/db/schema";
import { sendLifecycleEmail, type LifecycleOutcome } from "@/lib/email/lifecycle";
import { DEC12_S2_COPY } from "@/lib/i18n/dec12-s2";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { checkSites, type LiveSite } from "@/lib/indexing/live-check";
import { notify } from "@/lib/notifications/create";
import { onFreePlan } from "@/lib/plans/free-plan-server";
import {
  liveCheckDue,
  lockedEmailDue,
  lockedSince,
  SLOW_CHECK_DAYS,
  utcDay,
  waitingStepDue,
  type WaitingStep,
} from "@/lib/plans/free-flow";
import { extendFlowPlan } from "@/lib/plans/free-flow-plan";
import { lockedTopicCount, nextLockedTopic, readFreeFlow, type FreeFlowSnapshot } from "@/lib/plans/free-flow-server";

/**
 * The Free 3-article flow's run (inngest/functions/free-flow.ts, every three
 * hours while the Admin switch is on), per Free website:
 *
 *  1. LIVE CHECK. A written article not live yet is looked for on the
 *     website - every run for its first three days, then once a day up to 30
 *     days (liveCheckDue) - with the live check's discovery on: feeds, the
 *     blog index and the home page's newest links, matched by slug, title or
 *     the article's opening paragraphs (lib/indexing/live-check.ts). Found
 *     live, the flow moves on by itself: the next article the day after.
 *  2. "READY TO PUBLISH" REMINDERS while an article waits: an email and a bell
 *     on days 0, 1, 3 and 7 (essential: nothing more is written until it is
 *     live). Deduplicated per article and day. The first article's day 0 has
 *     its own email already (first_article_ready), so only its bell.
 *  3. AFTER THE THIRD ARTICLE: a bell a day, "Tomorrow's article: <title>.
 *     Unlock to publish", and an email every 3 days for 14 days, then weekly
 *     (tips: the unsubscribe and email preferences apply).
 *
 * Emails go through sendLifecycleEmail, so the lifecycle kill switch (Admin
 * -> Emails) still decides whether any is sent.
 */

/** Free websites one run looks at (Free is capped at a few hundred accounts). */
const SITES_PER_RUN = 1000;

export type FreeFlowSite = { websiteId: string; organizationId: string; url: string; domain: string; sitemapUrl: string | null };

/** Free websites with at least one written article of their own: the only ones the flow has anything to do for. */
export async function freeFlowSites(): Promise<FreeFlowSite[]> {
  return db
    .select({
      websiteId: websites.id,
      organizationId: websites.organizationId,
      url: websites.url,
      domain: websites.domain,
      sitemapUrl: websites.sitemapUrl,
    })
    .from(websites)
    .where(
      and(
        onFreePlan(websites.id),
        sql`exists (select 1 from articles fa where fa.website_id = ${websites.id} and fa.body_html is not null and fa.translation_of is null)`,
      ),
    )
    .limit(SITES_PER_RUN);
}

/** The owner's language for the bell (the one chosen in Settings, else the browser's at sign-up). */
async function ownerLocale(organizationId: string): Promise<Locale> {
  const [row] = await db
    .select({ locale: user.locale, signup: emailPreferences.signupLocale })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .leftJoin(emailPreferences, eq(emailPreferences.userId, user.id))
    .where(eq(member.organizationId, organizationId))
    .orderBy(sql`case when ${member.role} = 'owner' then 0 else 1 end`, asc(member.createdAt))
    .limit(1);
  if (row?.locale && isLocale(row.locale)) return row.locale;
  if (row?.signup && isLocale(row.signup)) return row.signup;
  return DEFAULT_LOCALE;
}

/** A bell already sent with this href (and type) since `since`: one per reminder, or per day. */
async function belled(organizationId: string, type: "free_flow.article_waiting" | "free_flow.unlock_next", href: string, since: Date): Promise<boolean> {
  const [row] = await db
    .select({ id: notifications.id })
    .from(notifications)
    .where(and(eq(notifications.organizationId, organizationId), eq(notifications.type, type), eq(notifications.href, href), gte(notifications.createdAt, since)))
    .limit(1);
  return Boolean(row);
}

const bare = (domain: string) => domain.replace(/^www\./i, "");

/** The articles of a snapshot the live check should look for in this run. */
export function articlesToCheck(snapshot: FreeFlowSnapshot, now: Date): string[] {
  return snapshot.articles
    .filter((article) => !article.live && !article.held && now.getTime() - article.createdAt.getTime() <= SLOW_CHECK_DAYS * 86_400_000)
    .filter((article) => liveCheckDue(article.createdAt, now))
    .map((article) => article.id);
}

/** The live check's view of these articles (title as the customer reads it, slug, any known address). */
async function liveSiteFor(site: FreeFlowSite, articleIds: string[]): Promise<LiveSite> {
  const rows = await db
    .select({
      id: articles.id,
      title: customerTitleSql,
      slug: sql<string | null>`(case when ${heldFromCustomerSql} then ${articles.approvedRevision} ->> 'slug' else ${articles.slug} end)`,
      publishedUrl: articles.publishedUrl,
      createdAt: articles.createdAt,
    })
    .from(articles)
    .where(inArray(articles.id, articleIds));
  return {
    websiteId: site.websiteId,
    url: site.url,
    domain: site.domain,
    sitemapUrl: site.sitemapUrl,
    articles: rows.map((row) => ({ id: row.id, title: row.title, slug: row.slug, publishedUrl: row.publishedUrl, createdAt: row.createdAt.toISOString() })),
  };
}

export type SiteRun = { websiteId: string; checked: number; found: number; requests: number; emails: number; bells: number; /** Topics added by the one-time plan extension (free-flow-plan.ts). */ planned: number };

/** The flow's work for one Free website. Never throws for one website's trouble: logged and reported as nothing done. */
export async function runFreeFlowSite(site: FreeFlowSite, now: Date = new Date()): Promise<SiteRun> {
  const outcome: SiteRun = { websiteId: site.websiteId, checked: 0, found: 0, requests: 0, emails: 0, bells: 0, planned: 0 };
  try {
    let snapshot = await readFreeFlow(site.websiteId, now);
    if (!snapshot) return outcome;

    // 0. Planned before the switch (four topics a week apart): once, the flow's thirty, a day apart.
    try {
      const extended = await extendFlowPlan({ websiteId: site.websiteId, organizationId: site.organizationId }, now);
      if (extended.status === "extended") outcome.planned = extended.added;
    } catch (error) {
      console.error("[free-flow] plan extension failed", site.websiteId, error);
    }

    // 1. Live check, with discovery.
    const ids = articlesToCheck(snapshot, now);
    if (ids.length > 0) {
      outcome.checked = ids.length;
      const result = await checkSites([await liveSiteFor(site, ids)], {}, now, { discover: true });
      outcome.found = result.found;
      outcome.requests = result.requests;
      if (result.found > 0) snapshot = (await readFreeFlow(site.websiteId, now)) ?? snapshot;
    }

    const locale = await ownerLocale(site.organizationId);
    const t = DEC12_S2_COPY[locale].bell;
    const sent = (result: LifecycleOutcome) => {
      if (result.status === "sent") outcome.emails += 1;
    };

    // 2. An article waits: its reminders.
    const firstId = snapshot.articles[0]?.id;
    for (const article of snapshot.articles) {
      if (article.live || article.held) continue;
      const step = waitingStepDue(article.createdAt, now);
      if (step === null) continue;
      const path = `/websites/${site.websiteId}/articles/${article.id}`;
      const href = `${path}?reminder=${step}`;
      if (!(await belled(site.organizationId, "free_flow.article_waiting", href, article.createdAt))) {
        if (
          await notify({
            organizationId: site.organizationId,
            type: "free_flow.article_waiting",
            title: format(t.waitingTitle, { title: article.title }),
            body: t.waitingBody,
            href,
          })
        )
          outcome.bells += 1;
      }
      // The first article's day 0 is first_article_ready's (lib/email/lifecycle-triggers.ts).
      if (step === 0 && article.id === firstId) continue;
      sent(await emailReady(site, article, step));
    }

    // 3. The free articles are used: tomorrow's locked article.
    const since = lockedSince(snapshot.state);
    if (since && since.getTime() <= now.getTime()) {
      const topic = await nextLockedTopic(site.websiteId, snapshot.state.written);
      if (topic) {
        const href = `/billing?site=${encodeURIComponent(site.websiteId)}#plan`;
        if (!(await belled(site.organizationId, "free_flow.unlock_next", href, utcDay(now)))) {
          if (
            await notify({
              organizationId: site.organizationId,
              type: "free_flow.unlock_next",
              title: format(t.lockedTitle, { title: topic.title }),
              body: t.lockedBody,
              href,
            })
          )
            outcome.bells += 1;
        }
        const number = lockedEmailDue(since, now);
        if (number !== null) {
          const more = Math.max(0, (await lockedTopicCount(site.websiteId, snapshot.state.written)) - 1);
          sent(
            await sendLifecycleEmail({
              organizationId: site.organizationId,
              kind: "free_flow_unlock",
              dedupeKey: `${site.websiteId}:unlock:${number}`,
              build: () => ({ kind: "free_flow_unlock", websiteId: site.websiteId, domain: bare(site.domain), title: topic.title, more }),
            }),
          );
        }
      }
    }
  } catch (error) {
    console.error("[free-flow] website run failed", site.websiteId, error);
  }
  return outcome;
}

/** The "ready to publish" email of one step, once per article and step; checked again at send time. */
async function emailReady(site: FreeFlowSite, article: { id: string; title: string }, step: WaitingStep): Promise<LifecycleOutcome> {
  return sendLifecycleEmail({
    organizationId: site.organizationId,
    kind: "free_flow_ready",
    dedupeKey: `${article.id}:d${step}`,
    build: async () => {
      // Published in the meantime (or deleted): nothing to remind.
      const [row] = await db
        .select({ live: sql<boolean>`(${articles.status} = 'published' or (${articles.publishedUrl} is not null and ${articles.firstLiveAt} is not null))` })
        .from(articles)
        .where(eq(articles.id, article.id))
        .limit(1);
      if (!row || row.live) return null;
      return { kind: "free_flow_ready", websiteId: site.websiteId, articleId: article.id, domain: bare(site.domain), title: article.title, step };
    },
  });
}
