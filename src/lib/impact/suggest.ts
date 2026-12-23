import "server-only";

import { and, count, eq, gt, isNotNull, isNull, lt, or, sql } from "drizzle-orm";

import { consumeReservation, reserveAll, type Executor as QuotaExecutor, type QuotaRule } from "@/lib/billing/spend-quota";
import { db } from "@/lib/db";
import { impactProjects, impactPublications, member, user } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { emailButton, emailLayout, emailNote, emailText, escapeHtml } from "@/lib/email/layout";
import { sendEmail } from "@/lib/email/send";
import { isEmailAddress } from "@/lib/feedback/shared";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { plural } from "@/lib/i18n/format";
import { SUGGEST_COPY, type SuggestError } from "@/lib/i18n/impact-suggest";
import { siteUrl } from "@/lib/site-url";

import { isConnectedChannel } from "./calc";
import { PUBLICATIONS_MAX, TEXT_MAX } from "./config";
import { channelOf, isShortPostLink, keptLink, titleFromUrl, urlKey } from "./links";

/**
 * "Suggest a publication" on a public Impact report (Daniel, 23 December
 * 2026; docs/impact.md, "Suggestions and feedback"). Anyone reading a public report can
 * send the link of an article or post; it is kept as a publication that waits
 * (approval "pending", suggested_at set), in no number and not in the report,
 * until the project's people add it ("Add to report", setInReport) or dismiss
 * it (removeRow, which deletes it). The owner hears about new ones by email,
 * at most once a day (mailSuggestions, in the daily Impact job).
 */

/** How many a visitor may send, and how many a report and RepGet take, before "later". Counted in the spend ledger, like feedback. */
export const SUGGEST_RATE = { perVisitorPerHour: 5, perVisitorPerDay: 20, perProjectPerDay: 50, globalPerHour: 200 } as const;
/** A form sent sooner than this after it opened was filled in by a bot. */
export const SUGGEST_MIN_ELAPSED_MS = 2_000;
const EMAIL_MAX = 254;

export type SuggestInput = {
  slug: string;
  url: string;
  email: string;
  /** The field people never see; only a bot fills it in. */
  trap: string;
  /** From the form opening to it being sent. */
  elapsedMs: number;
};

export type SuggestResult = { ok: true } | { ok: false; code: SuggestError };

class Refused extends Error {
  constructor(readonly code: SuggestError) {
    super(code);
  }
}

function refuse(code: SuggestError): never {
  throw new Refused(code);
}

function rules(visitor: string, projectId: string): QuotaRule[] {
  return [
    { key: `impact-suggest:visitor:${visitor}`, limit: SUGGEST_RATE.perVisitorPerHour, window: { seconds: 3600 } },
    { key: `impact-suggest:visitor-day:${visitor}`, limit: SUGGEST_RATE.perVisitorPerDay, window: { seconds: 86_400 } },
    { key: `impact-suggest:project:${projectId}`, limit: SUGGEST_RATE.perProjectPerDay, window: { seconds: 86_400 } },
    { key: "impact-suggest:global", limit: SUGGEST_RATE.globalPerHour, window: { seconds: 3600 } },
  ];
}

const isUniqueViolation = (error: unknown): boolean => {
  const code = (error as { code?: unknown; cause?: { code?: unknown } } | null)?.code ?? (error as { cause?: { code?: unknown } } | null)?.cause?.code;
  return code === "23505";
};

/** Keeps a reader's suggestion for the project's people to decide about. */
export async function suggestPublication(input: SuggestInput, sender: { visitor: string }, executor: QuotaExecutor = db, now: Date = new Date()): Promise<SuggestResult> {
  // A bot is thanked like anyone else, so it learns nothing; nothing is kept.
  if (String(input.trap ?? "").trim() || !(Number(input.elapsedMs) >= SUGGEST_MIN_ELAPSED_MS)) return { ok: true };
  try {
    const link = keptLink(String(input.url ?? "").slice(0, TEXT_MAX.url + 10)) ?? refuse("url");
    if (link.url.length > TEXT_MAX.url) refuse("url");
    const channel = channelOf(link.url);
    // Network posts come in under the project's hashtag, and the owner decides about them there.
    if (channel === "network") refuse("network");
    // A short link of a platform RepGet reads could never get its numbers.
    if (isConnectedChannel(channel) && isShortPostLink(link.url)) refuse("short_link");
    const key = urlKey(link.url) ?? refuse("url");
    const email = String(input.email ?? "").trim().toLowerCase();
    if (email && (email.length > EMAIL_MAX || !isEmailAddress(email))) refuse("email");

    const reservations = await executor.transaction(async (tx) => {
      const [project] = await tx
        .select({ id: impactProjects.id, organizationId: impactProjects.organizationId })
        .from(impactProjects)
        .where(and(eq(impactProjects.slug, String(input.slug ?? "")), eq(impactProjects.visibility, "public"), eq(impactProjects.isSample, false), isNull(impactProjects.removedAt)))
        .limit(1);
      if (!project) refuse("closed");
      const [kept] = await tx
        .select({ all: count(), same: sql<number>`(count(*) filter (where ${impactPublications.urlKey} = ${key}))::int` })
        .from(impactPublications)
        .where(and(eq(impactPublications.projectId, project.id), isNotNull(impactPublications.urlKey)));
      if (Number(kept?.same ?? 0) > 0) refuse("duplicate");
      if (Number(kept?.all ?? 0) >= PUBLICATIONS_MAX) refuse("full");
      const admitted = await reserveAll(rules(sender.visitor, project.id), { operation: "impact.suggest", organizationId: project.organizationId, metadata: { projectId: project.id } }, { executor: tx, now });
      if (!admitted.ok) refuse(admitted.rule.key === "impact-suggest:global" ? "busy" : "too_many");
      const host = new URL(link.url).hostname.replace(/^www\./, "");
      await tx.insert(impactPublications).values({
        projectId: project.id,
        channel,
        // An article about the project mentions it; on a social network nobody knows yet whose post it is.
        relationship: channel === "article" ? "mention" : "unclassified",
        publisher: host.slice(0, TEXT_MAX.publisher),
        title: titleFromUrl(link.url),
        url: link.url,
        urlKey: key,
        recordedOn: now.toISOString().slice(0, 10),
        approval: "pending",
        inPublicReport: false,
        suggestedAt: now,
        suggesterEmail: email || null,
        createdAt: now,
      });
      return admitted.reservations;
    });
    // Used, not just reserved: a reserved slot is handed back after six hours, and the day's limit would forget it.
    for (const reservation of reservations) await consumeReservation(reservation.id, "paid").catch(() => undefined);
    return { ok: true };
  } catch (error) {
    if (error instanceof Refused) return { ok: false, code: error.code };
    // Two readers sending the same link at once: the unique address index keeps one.
    if (isUniqueViolation(error)) return { ok: false, code: "duplicate" };
    console.error("[impact] a suggestion was not kept", error);
    return { ok: false, code: "generic" };
  }
}

/** Once a day per project at most. A little under a day, so the daily job's start time moving a few minutes does not skip one. */
const MAIL_EVERY_MS = 23 * 3_600_000;
const MAIL_BATCH = 50;

/** Who hears about a project's suggestions: whoever made it, else the workspace's owner. */
async function recipientOf(project: { createdBy: string | null; organizationId: string }, executor: Executor): Promise<{ email: string; locale: Locale } | null> {
  const pick = async (where: ReturnType<typeof eq>) => {
    const [found] = await executor.select({ email: user.email, locale: user.locale }).from(user).where(where).limit(1);
    return found ? { email: found.email, locale: found.locale && isLocale(found.locale) ? found.locale : ("en" as Locale) } : null;
  };
  if (project.createdBy) {
    const maker = await pick(eq(user.id, project.createdBy));
    if (maker) return maker;
  }
  const [owner] = await executor
    .select({ userId: member.userId })
    .from(member)
    .where(and(eq(member.organizationId, project.organizationId), eq(member.role, "owner")))
    .limit(1);
  return owner ? pick(eq(user.id, owner.userId)) : null;
}

/** The email about new suggestions, in the owner's language. */
export function suggestionsEmail(locale: Locale, project: { id: string; name: string }, fresh: number): { subject: string; html: string; text: string } {
  const words = SUGGEST_COPY[locale].email;
  const href = `${siteUrl()}/dashboard/impact/${project.id}`;
  const body = `<p style="margin:0 0 16px 0;">${escapeHtml(plural(words.body, fresh, { project: project.name }))}</p>${emailButton(href, words.button)}${emailNote(escapeHtml(words.note))}`;
  const html = emailLayout({ heading: words.heading, preheader: plural(words.subject, fresh, { project: project.name }), body, lang: locale });
  return { subject: plural(words.subject, fresh, { project: project.name }), html, text: emailText(html) };
}

/**
 * One step of the daily job: tells the owners of projects with suggestions
 * that came since their last email, and that were not emailed in the last
 * day. The project is marked first, so a retried step does not send twice;
 * a send that fails gives the mark back, so the next day tries again.
 */
export async function mailSuggestions(executor: Executor = db, now: Date = new Date(), send: typeof sendEmail = sendEmail): Promise<{ mailed: number; more: boolean }> {
  const since = new Date(now.getTime() - MAIL_EVERY_MS);
  const due = await executor
    .select({ id: impactProjects.id, name: impactProjects.name, organizationId: impactProjects.organizationId, createdBy: impactProjects.createdBy, mailedAt: impactProjects.suggestionsMailedAt })
    .from(impactProjects)
    .where(
      and(
        isNull(impactProjects.removedAt),
        or(isNull(impactProjects.suggestionsMailedAt), lt(impactProjects.suggestionsMailedAt, since)),
        sql`exists (select 1 from ${impactPublications} where ${impactPublications.projectId} = ${impactProjects.id} and ${impactPublications.approval} = 'pending' and ${impactPublications.suggestedAt} > coalesce(${impactProjects.suggestionsMailedAt}, 'epoch'::timestamp))`,
      ),
    )
    .limit(MAIL_BATCH);
  let mailed = 0;
  for (const project of due) {
    const [{ fresh } = { fresh: 0 }] = await executor
      .select({ fresh: count() })
      .from(impactPublications)
      .where(and(eq(impactPublications.projectId, project.id), eq(impactPublications.approval, "pending"), project.mailedAt ? gt(impactPublications.suggestedAt, project.mailedAt) : isNotNull(impactPublications.suggestedAt)));
    const claimed = await executor
      .update(impactProjects)
      .set({ suggestionsMailedAt: now })
      .where(and(eq(impactProjects.id, project.id), project.mailedAt ? eq(impactProjects.suggestionsMailedAt, project.mailedAt) : isNull(impactProjects.suggestionsMailedAt)))
      .returning({ id: impactProjects.id });
    if (claimed.length === 0 || Number(fresh) === 0) continue;
    const to = await recipientOf(project, executor);
    if (!to) continue;
    const mail = suggestionsEmail(to.locale, project, Number(fresh));
    const sent = await send({ to: to.email, ...mail, idempotencyKey: `impact-suggestions:${project.id}:${now.toISOString().slice(0, 10)}` });
    if (sent.ok) {
      mailed += 1;
      continue;
    }
    console.warn("[impact] the suggestions email was not sent", sent.error);
    await executor.update(impactProjects).set({ suggestionsMailedAt: project.mailedAt }).where(and(eq(impactProjects.id, project.id), eq(impactProjects.suggestionsMailedAt, now)));
  }
  return { mailed, more: due.length === MAIL_BATCH };
}
