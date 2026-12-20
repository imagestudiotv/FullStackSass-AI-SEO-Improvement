import { calendarMonth } from "@/lib/billing/entitlement-period";
import type { Locale } from "@/lib/i18n/config";
import { format, formatDate } from "@/lib/i18n/format";
import { DEC12_S2_COPY } from "@/lib/i18n/dec12-s2";
import { DEC16_FREE_FLOW } from "@/lib/i18n/dec16-free-flow";
import { FREE_PAUSE_COPY } from "@/lib/i18n/dec17-articles-budget";
import { freePlanCopy, type FreePlanCopy } from "@/lib/i18n/free-plan";
import { FREE_FLOW_MAX_ARTICLES, type FlowHold } from "@/lib/plans/free-flow";
import { TRIAL_DAYS } from "@/lib/plans/features";

/**
 * The Free Forever plan (Daniel, 2026-11-19): "a free RepGet plan without a
 * credit card ... let free users discover the value, then charge when they
 * want to grow consistently". It REPLACES Launch on every sale surface
 * ("We will replace it with our basic Launch plan, we don't need it").
 *
 * DEFINED IN CODE, NOT AS A PLAN ROW. Free has no price at Stripe or PayPal
 * and nothing is ever charged for it, so it needs none of what a plans row is
 * for (a price id, a catalog version, a subscription). A Free website is the
 * one recorded in free_plan_accounts (lib/plans/free-plan-server.ts), and its
 * allowances are FREE_PLAN below, read by lib/usage.ts where a paid plan's
 * come from its row. A website that pays has a subscription, which always
 * wins: upgrading needs no clean-up, and the Free row stays as history for
 * the launch dashboard.
 *
 * Launch is not deleted: its rows keep is_active and every Launch subscriber
 * keeps their row, limits, price and billing (docs/plan-catalog.md, "a
 * catalog is never repriced"). It is only taken off sale here
 * (RETIRED_FROM_SALE_TIERS), in code, so nothing in Stripe, PayPal or the
 * production plans table changes.
 *
 * This file is PURE (no database, no server-only import): the pricing card,
 * the homepage, the onboarding plan step and the growth-plan flow's billing
 * step all render freePlanDisplay in the browser bundle.
 */

/**
 * CLOSED FOR NEW CUSTOMERS (Daniel, 2026-12-19: "We close the free plan from
 * now, and the existing users are having free access"). In code, not by the
 * launch cap: nobody can start Free any more - not by a press, not by RepGet
 * itself (auto-free.ts), not by an administrator (startFreePlan refuses with
 * "closed") - and no page, email or text offers it.
 *
 * A workspace that started Free before keeps everything: its allowances, the
 * 3-article flow, its emails and upgrade offers, the AI cost limits, and the
 * right to move Free to a new website when its Free one was deleted. New
 * customers have the paid plans' free trial and the free Network instead.
 */
export const FREE_PLAN_CLOSED: boolean = true;

/** The tier string the sale surfaces and the sign-up links use for Free. */
export const FREE_TIER = "free";

/**
 * What Free includes (the card, free-plan-card.png). Every surface and every
 * check reads these numbers, so the card cannot promise what the allowance
 * does not give.
 *
 * - articlesPerMonth / socialPostsPerMonth / auditsPerMonth /
 *   visibilitySnapshotsPerMonth: per UTC calendar month.
 * - searchTerms: kept topics, like a paid plan's keyword limit (not used up).
 * - copilotPerDay: free Growth Copilot messages per UTC day (paid plans:
 *   lib/chat/config.ts CHAT_FREE_PER_DAY).
 * - visibilityQuestions: the questions one snapshot asks (a paid plan tracks
 *   20 or 50, lib/geo/shared.ts): each is two model calls.
 * - auditPages: the "limited" SEO audit - the same audit, over at most this
 *   many pages of the site (a paid audit reads the whole sitemap).
 * - socialPostsPerMonth is a hard limit of its own, unlike a paid plan's
 *   posts, which are paid in credits (scripts/plan-catalog.mjs, "SOCIAL
 *   POSTS ARE NOT A SECOND METER"). Free's are part of the plan: no credit
 *   is charged or granted for them, and bought credits do not add more
 *   (lib/plans/free-plan-server.ts takeFreePlanPost). Granted credits never
 *   expire, so a monthly grant piled up and paid for Copilot as well.
 * - socialSuggestionsPerMonth: the drafts the AI writes for the posts each
 *   UTC month (a paid plan gets lib/social/platforms.ts SUGGESTIONS_PER_DAY
 *   a day). Each daily run is a model call and a few Google searches, so
 *   Free gets enough to choose its posts from - twice the posts - and the
 *   runs stop once they are written.
 */
export const FREE_PLAN = {
  articlesPerMonth: 4,
  socialPostsPerMonth: 8,
  socialSuggestionsPerMonth: 16,
  searchTerms: 10,
  websites: 1,
  auditsPerMonth: 1,
  auditPages: 10,
  visibilitySnapshotsPerMonth: 1,
  visibilityQuestions: 5,
  copilotPerDay: 3,
} as const;

/** The launch cap when no administrator has set one (Admin -> Free plan launch; env FREE_PLAN_CAP). */
export const FREE_PLAN_DEFAULT_CAP = 500;

/** The observation window from the first Free account (Daniel: "an initial 30-day observation period"). */
export const FREE_PLAN_OBSERVATION_DAYS = 30;

/**
 * Tiers no longer SOLD, though their subscribers keep them: left out of every
 * plan list a customer chooses from (lib/billing.ts listPlans) and refused
 * as a new purchase at checkout (isTierOnSale). Launch, replaced by Free.
 */
export const RETIRED_FROM_SALE_TIERS: readonly string[] = ["launch"];

export function isRetiredFromSale(tier: string | null | undefined): boolean {
  return Boolean(tier) && RETIRED_FROM_SALE_TIERS.includes(tier as string);
}

/** The launch counter: Free accounts started against the cap. */
export type FreePlanCounter = {
  taken: number;
  cap: number;
  /** The cap is reached: new sign-ups get the paid plans' free trial instead. */
  full: boolean;
  /** 0-100, for the progress bar. */
  percent: number;
};

export function freePlanCounter(taken: number, cap: number): FreePlanCounter {
  const safeCap = Math.max(0, Math.floor(cap));
  const safeTaken = Math.max(0, Math.floor(taken));
  return {
    taken: Math.min(safeTaken, safeCap),
    cap: safeCap,
    full: safeTaken >= safeCap,
    percent: safeCap === 0 ? 100 : Math.min(100, Math.round((safeTaken / safeCap) * 100)),
  };
}

/**
 * The articles Free gives: so many a month, or - while the Admin switch
 * "Free 3-article flow" is on (freeFlowEnabled, passed as `flow`) - three in
 * all. Every page that names the figure takes it from here.
 */
export function freeArticles(flow = false): number {
  return flow ? FREE_FLOW_MAX_ARTICLES : FREE_PLAN.articlesPerMonth;
}

/** The values the copy's `{placeholders}` are filled with. `flow`: the Free 3-article flow is on. */
export function freePlanValues(locale: Locale = "en", flow = false) {
  const number = (n: number) => n.toLocaleString(locale === "en" ? "en-IE" : locale);
  return {
    articles: freeArticles(flow),
    posts: FREE_PLAN.socialPostsPerMonth,
    terms: number(FREE_PLAN.searchTerms),
    copilot: FREE_PLAN.copilotPerDay,
    days: TRIAL_DAYS,
  };
}

/**
 * Sign-up for Free: through the website step to the plan step with Free
 * chosen (lib/plans/features.ts signUpForPlan), where it starts with one
 * click and no card. When the cap is reached the card links to Grow's free
 * trial instead.
 */
export function freePlanHref(full = false): string {
  const tier = full ? "grow" : FREE_TIER;
  return `/sign-up?next=${encodeURIComponent(`/onboarding/website?plan=${tier}`)}`;
}

/** The in-app lines (lib/i18n/free-plan.ts `app`) a server can return. */
export type FreePlanMessageKey = Exclude<keyof FreePlanCopy["app"], "indicator" | "indicatorNone">;

/**
 * One in-app line, filled in. Servers return the English one (as every
 * refusal in this codebase is English on the wire) and the screen showing
 * it swaps it for the reader's language with localiseFreePlanMessage.
 */
export function freePlanMessage(key: FreePlanMessageKey, locale: Locale = "en"): string {
  return format(freePlanCopy(locale).app[key], freePlanValues(locale));
}

/** A paid feature refused on Free (lib/billing/entitled.ts). */
export const FREE_PLAN_LOCKED = freePlanMessage("upgradeTitle");
/** Free AI generation paused by the cost protection (lib/plans/free-plan-server.ts freePlanPause): this website's month. */
export const FREE_PLAN_PAUSED = freePlanMessage("paused");
/** The same, for the day's budget of every Free website together (or the kill switch). */
export const FREE_PLAN_PAUSED_TODAY = freePlanMessage("pausedToday");

/** Which of the two cost limits paused Free (lib/plans/free-plan-server.ts freePlanBudget). */
export type FreePlanPauseReason = "monthly_cap" | "daily_budget";

/** The first moment after a limit's window: the next UTC month, or the next UTC day. */
export function freePlanResetsAt(limit: FreePlanPauseReason, now: Date): Date {
  return limit === "monthly_cap" ? calendarMonth(now).end : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

/**
 * How long an article a Free limit stopped is still tried again by itself:
 * past the longest wait, a limit reached on the first day of a month
 * (inngest/functions/scheduled-articles.ts, lib/articles/first-article-status.ts).
 */
export const PAUSED_RETRY_FOR_DAYS = 40;

/**
 * An article a Free limit stopped, as its customer reads it: which limit and
 * the day it can be tried again. Null for any other failure. `stored` is the
 * article's error, which stays the plain English constant above (screens and
 * jobs compare it), so the day is worked out from when it `failedAt`.
 */
export function freePauseNotice(stored: string | null | undefined, failedAt: Date, now: Date, locale: Locale = "en"): { title: string; body: string; resetsAt: Date } | null {
  const error = stored?.trim();
  const limit: FreePlanPauseReason | null = error === FREE_PLAN_PAUSED ? "monthly_cap" : error === FREE_PLAN_PAUSED_TODAY ? "daily_budget" : null;
  if (!limit) return null;
  const copy = FREE_PAUSE_COPY[locale];
  const resetsAt = freePlanResetsAt(limit, failedAt);
  const line = now >= resetsAt ? copy.over : limit === "monthly_cap" ? copy.month : copy.day;
  return { title: copy.title, body: format(line, { date: formatDate(resetsAt, locale, { dateStyle: "long", timeZone: "UTC" }) }), resetsAt };
}

/** Free's written articles are waiting to be published: no new one until one is live (lib/plans/free-publish-hold.ts). */
export const FREE_PLAN_PUBLISH_FIRST = freePlanMessage("publishFirst");

/**
 * The Free 3-article flow's refusals (lib/plans/free-flow.ts), by why
 * nothing new is written: an article waits to be published, the last one
 * went live today, or the free articles are all written.
 */
const FLOW_KEYS = { waiting: "waiting", tomorrow: "tomorrow", used_up: "usedUp" } as const;

export function freeFlowMessage(hold: FlowHold, locale: Locale = "en"): string {
  return DEC12_S2_COPY[locale].flow[FLOW_KEYS[hold]];
}

/** Why a Free website writes nothing new, as a server returns it (English; localiseFreePlanMessage on screen). */
export function freeHoldMessage(hold: { flow?: FlowHold }): string {
  return hold.flow ? freeFlowMessage(hold.flow) : FREE_PLAN_PUBLISH_FIRST;
}

/** A server's English Free line in the reader's language; any other text unchanged. */
export function localiseFreePlanMessage(message: string, locale: Locale): string {
  if (locale === "en") return message;
  for (const hold of Object.keys(FLOW_KEYS) as FlowHold[]) {
    if (freeFlowMessage(hold, "en") === message) return freeFlowMessage(hold, locale);
  }
  const keys = Object.keys(freePlanCopy("en").app) as (keyof FreePlanCopy["app"])[];
  for (const key of keys) {
    if (key === "indicator" || key === "indicatorNone") continue;
    if (freePlanMessage(key, "en") === message) return freePlanMessage(key, locale);
  }
  return message;
}

/**
 * Everything a surface needs to draw the Free card, in the reader's
 * language: the pricing page, the homepage, the onboarding plan step and the
 * growth-plan flow's last step (agent C's stepper) render this, so the card
 * reads the same everywhere. `**words**` in features/locked are bold.
 *
 * `counter` is the launch counter (lib/plans/free-plan-server.ts
 * getFreePlanCounter), or null to leave the counter out. When it is full the
 * CTA becomes the paid plans' free trial and `ctaHref` goes to Grow.
 */
export type FreePlanDisplay = {
  tier: typeof FREE_TIER;
  name: string;
  priceCents: 0;
  currency: "eur";
  /** "€0" */
  price: string;
  desc: string;
  badge: string;
  perMonth: string;
  caption: string;
  cta: string;
  ctaLabel: string;
  ctaHref: string;
  includedLabel: string;
  features: string[];
  locked: string[];
  more: string;
  counter: (FreePlanCounter & { text: string; label: string }) | null;
  /** Set when the cap is reached: the line under the counter. */
  fullNote: string | null;
  limits: typeof FREE_PLAN;
  /** The articles as a figure and, with the Free 3-article flow on, its caption ("in total"); null: a month's, as before. */
  articles: { count: number; caption: string | null };
};

/** `flow`: the Admin switch "Free 3-article flow" is on (freeFlowEnabled), so the card says three articles in all. */
export function freePlanDisplay(locale: Locale = "en", counter: FreePlanCounter | null = null, flow = false): FreePlanDisplay {
  const t = freePlanCopy(locale).card;
  const values = freePlanValues(locale, flow);
  // The card's first line is its articles (FreePlanCopy.card.features, in the card's order).
  const features = flow ? [DEC16_FREE_FLOW[locale].cardArticles, ...t.features.slice(1)] : t.features;
  const full = counter?.full ?? false;
  const fill = (text: string) => format(text, { ...values, taken: counter?.taken ?? 0, cap: counter?.cap ?? FREE_PLAN_DEFAULT_CAP });
  return {
    tier: FREE_TIER,
    name: t.name,
    priceCents: 0,
    currency: "eur",
    price: "€0",
    desc: t.desc,
    badge: t.badge,
    perMonth: t.perMonth,
    caption: t.caption,
    cta: full ? fill(t.fullCta) : t.cta,
    ctaLabel: full ? fill(t.fullCta) : t.ctaLabel,
    ctaHref: freePlanHref(full),
    includedLabel: t.includedLabel,
    features: features.map(fill),
    locked: t.locked.map(fill),
    more: t.more,
    counter: counter
      ? { ...counter, text: full ? fill(t.full) : fill(t.counter), label: full ? fill(t.full) : fill(t.counterLabel) }
      : null,
    fullNote: full ? fill(t.fullNote) : null,
    limits: FREE_PLAN,
    articles: { count: freeArticles(flow), caption: flow ? DEC16_FREE_FLOW[locale].homeArticles : null },
  };
}
