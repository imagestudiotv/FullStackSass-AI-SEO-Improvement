import { and, count, eq, gte, inArray, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { OPENAI_IMAGE_PER_IMAGE_USD, OPENAI_IMAGE_TOKEN_RATES, REPLICATE_FLUX_SCHNELL_PER_IMAGE_USD } from "@/lib/images/pricing";
import { UNLIMITED, type LimitCheck } from "@/lib/usage-shared";
import { agencyLimits } from "@/lib/agency/core";
import type { QuotaRule } from "@/lib/billing/spend-quota";
import {
  allowanceWindowStart,
  calendarMonth,
  isFreeArticlesTrial,
  isTrialPeriod,
  trialAllowance,
} from "@/lib/billing/entitlement-period";
import { FREE_ARTICLES, TRIAL_DAYS } from "@/lib/plans/features";
import { FREE_PLAN } from "@/lib/plans/free-plan";
import { afterGrants, grantedPlan } from "@/lib/plans/grants";
import { isStarterPlan } from "@/lib/plans/starter";
import { noteSpend } from "@/lib/spending/limits";
import {
  articles,
  freePlanAccounts,
  keywords,
  plans,
  spendReservations,
  subscriptions,
  usageEvents,
  websites,
} from "@/lib/db/schema";

/**
 * Usage metering.
 *
 * Every metered external call (crawl, LLM, embedding, image, SEO API, GEO
 * query) is a per-tenant cost. If these are not recorded from the beginning,
 * unit economics break silently and there is no way to reconstruct them.
 */

export type UsageKind =
  | "crawl"
  | "llm"
  | "embedding"
  | "image"
  | "seo_api"
  | "geo_query"
  /** A picture of a web page (ScreenshotOne, lib/site-intel/screenshot.ts). */
  | "screenshot"
  /** A metered social network API call (X video posts through bundle.social, lib/video/x-spend.ts). */
  | "social_api";

/**
 * Provider unit prices in USD. Cost calculation lives here and nowhere else,
 * so a price change is a one-line edit.
 *
 * Units differ per kind:
 *  - llm / embedding: USD per 1,000 tokens
 *  - image:           USD per 1M tokens (OpenAI) or per image (lib/images/pricing.ts)
 *  - crawl:           USD per page fetched
 *  - seo_api:         USD per API call
 *  - geo_query:       USD per prompt checked per engine
 *
 * These are LIST prices and will drift. They exist so cost per tenant is
 * recorded from the first metered call; re-check them against the providers'
 * pricing pages before quoting margins to anyone.
 */
export const PRICING = {
  llm: {
    /**
     * Article generation. Sonnet 5 is the default: at roughly 12k input and
     * 6k output tokens per article it costs about $0.08, under 3% of even the
     * entry plan's revenue, so quality is worth more here than saving cents.
     * Haiku handles cheap structured extraction (brand, industry, language)
     * during onboarding. Opus is listed for jobs that justify it.
     */
    "claude-sonnet-5": { inputPer1k: 0.002, outputPer1k: 0.01 },
    // Verified against Anthropic's pricing page on 2026-10-20.
    // 5.5 cache hits cost 0.05x input, rather than the older 0.1x.
    "claude-sonnet-5-5": { inputPer1k: 0.002, outputPer1k: 0.01, cacheReadPer1k: 0.0001 },
    "claude-opus-5-5": { inputPer1k: 0.004, outputPer1k: 0.02, cacheReadPer1k: 0.0002 },
    "claude-haiku-4-5": { inputPer1k: 0.001, outputPer1k: 0.005 },
    "claude-opus-5": { inputPer1k: 0.005, outputPer1k: 0.025 },
    /**
     * Owner, 2026-12-18: priced for a later test, used nowhere yet. A prompt
     * over 100K tokens is billed at the longPrompt rates for the whole call
     * (llmCostUsd below, estimatedAiCost in lib/ai/article-tasks.ts).
     */
    "claude-haiku-5-5": { inputPer1k: 0.0001, outputPer1k: 0.0005, longPrompt: { overTokens: 100_000, inputPer1k: 0.0005, outputPer1k: 0.0025 } },
  },
  embedding: {
    // OpenAI text-embedding-3-small: $0.02 per 1M tokens.
    "text-embedding-3-small": { per1k: 0.00002 },
  },
  image: {
    /**
     * Images are priced in lib/images/pricing.ts (OpenAI per token, measured
     * from each response; a per-image estimate without usage; Replicate flat)
     * and each one records its cost on its usage_events row - so the Free
     * plan's caps count pictures. Listed here so this stays the one table.
     */
    openaiTokensPer1M: OPENAI_IMAGE_TOKEN_RATES,
    openaiPerImageEstimate: OPENAI_IMAGE_PER_IMAGE_USD,
    replicateFluxSchnell: { perImage: REPLICATE_FLUX_SCHNELL_PER_IMAGE_USD },
  },
  crawl: {
    // Self-hosted crawling: bandwidth/compute only.
    default: { perPage: 0 },
  },
  seo_api: {
    /**
     * DataForSEO, priced per endpoint rather than per call, so these are the
     * three shapes we actually use.
     *
     * rankTrackingPerKeyword is charged EVERY time a keyword is checked, which
     * makes check frequency — not plan size — the real cost driver: 1,500
     * keywords daily is ~$27/mo (8% of Scale's revenue), the same keywords
     * weekly is ~$3.60 (1%). Track weekly and cache; rankings do not move
     * enough day to day to justify 7x the spend.
     */
    dataforseo: { perCall: 0.002 },
    dataforseoKeywordsPer1kRows: { perCall: 0.02 },
    dataforseoRankTrackingPerKeyword: { perCall: 0.0006 },
    /**
     * SpeedyIndex, per URL Google indexed (lib/indexing): 100 tokens, and
     * the smallest package is $5 for 5,000 tokens. Larger packages are
     * cheaper; URLs not indexed are refunded, so they cost nothing.
     */
    speedyindexIndexedUrl: { perCall: 0.1 },
  },
  geo_query: {
    // TODO: cost per engine differs; set per engine when wired up.
    default: { perQuery: 0 },
  },
} as const;

export type TrackInput = {
  kind: UsageKind;
  provider?: string;
  model?: string;
  quantity?: number;
  costUsd?: number;
  websiteId?: string;
  metadata?: Record<string, unknown>;
};

/**
 * What one model call cost, from PRICING, or null for a model not priced
 * here (its usage_events row then has no cost, rather than a wrong one).
 */
export function llmCostUsd(model: string, inputTokens: number, outputTokens: number): number | null {
  const known = PRICING.llm[model as keyof typeof PRICING.llm];
  if (!known) return null;
  const price = "longPrompt" in known && inputTokens > known.longPrompt.overTokens ? known.longPrompt : known;
  return Number(((inputTokens / 1000) * price.inputPer1k + (outputTokens / 1000) * price.outputPer1k).toFixed(6));
}

/** Records one metered event against an organization. */
export async function track(orgId: string, event: TrackInput): Promise<void> {
  noteSpend(event.provider, event.kind, event.costUsd);
  await db.insert(usageEvents).values({
    organizationId: orgId,
    websiteId: event.websiteId ?? null,
    kind: event.kind,
    provider: event.provider ?? null,
    model: event.model ?? null,
    quantity: event.quantity ?? 1,
    costUsd: event.costUsd === undefined ? null : event.costUsd.toFixed(6),
    metadata: event.metadata ?? null,
  });
}

/**
 * A model call made for a visitor WITHOUT an account (the free AI Social
 * Media Post Generator, lib/tools/social-posts.ts).
 *
 * usage_events rows belong to an organization, and a guest has none, so the
 * call is recorded on the spend reservations that admitted it instead:
 * spend_reservations.metadata.usage, next to the row's `operation`. Summing
 * those for one operation gives the tool's real token use and cost. Admin >
 * Spending reads the same call from recordToolUse (lib/tools/tool-tracking.ts). Never
 * throws: the visitor's posts are not lost because a ledger write failed.
 */
export async function trackGuestUsage(
  reservationIds: string[],
  event: { purpose: string; provider: string; model: string; inputTokens: number; outputTokens: number },
): Promise<void> {
  if (reservationIds.length === 0) return;
  const price = PRICING.llm[event.model as keyof typeof PRICING.llm];
  const costUsd = price ? (event.inputTokens / 1000) * price.inputPer1k + (event.outputTokens / 1000) * price.outputPer1k : null;
  const usage = { kind: "llm" satisfies UsageKind, ...event, costUsd: costUsd === null ? null : Number(costUsd.toFixed(6)) };
  try {
    await db
      .update(spendReservations)
      .set({
        metadata: sql`coalesce(${spendReservations.metadata}, '{}'::jsonb) || ${JSON.stringify({ usage })}::jsonb`,
        updatedAt: new Date(),
      })
      .where(inArray(spendReservations.id, reservationIds));
  } catch (error) {
    console.error("[usage] could not record guest usage", error);
  }
}

export type LimitKind = "articles" | "keywords" | UsageKind;

// Defined in usage-shared.ts so client components can import them without
// pulling in the database driver; re-exported here for server callers.
export { UNLIMITED } from "@/lib/usage-shared";
export type { LimitCheck } from "@/lib/usage-shared";

/**
 * Statuses that grant access. Stripe keeps a subscription alive through
 * payment retries as "past_due", so treating any non-"active" value as
 * cancelled would lock out customers mid-dunning; "trialing" is a new
 * customer in their free trial (card given, plan chosen). Anything else
 * (canceled, unpaid, incomplete*) does not grant access.
 */
const ENTITLED_STATUSES = new Set(["active", "trialing", "past_due"]);

/**
 * Start of the MONTHLY allowance window for a subscription.
 *
 * Not the billing period: an annual plan's billing period is a year, and
 * using it as the usage window let an annual customer spend one month's
 * allowance and then wait eleven months. Periods are months anchored on the
 * billing anchor: during a trial, the trial (its free articles); after it, a
 * fresh paid month - see allowanceWindowStart and the full policy in
 * lib/billing/entitlement-period.ts (month ends, leap years, trials,
 * upgrades, UTC). This is the ONLY place the
 * article window is resolved: display, enforcement and the reservation's
 * stored window all take it from resolvePlan.
 */
function periodStart(
  sub: {
    currentPeriodStart: Date | null;
    currentPeriodEnd: Date | null;
    interval: string | null;
    createdAt: Date | null;
  },
  now: Date = new Date(),
): Date {
  return allowanceWindowStart(sub, now) ?? calendarMonth(now).start;
}

/**
 * The plan paying for a website, its limits and the start of its period, or
 * why there is none. Shared by checkLimit and articleAllowanceRule so the
 * display and the enforcement can never disagree.
 */
async function resolvePlan(
  websiteId: string,
  executor: Pick<typeof db, "select">,
) {
  /**
   * The owning workspace, still needed for agency limits and metered usage,
   * both of which are account-level. Read from the website rather than passed
   * in so the two can never disagree.
   */
  const [site] = await executor
    .select({ organizationId: websites.organizationId })
    .from(websites)
    .where(eq(websites.id, websiteId))
    .limit(1);

  if (!site) {
    return { ok: false as const, reason: "no_active_plan" as const };
  }
  const orgId = site.organizationId;
  /**
   * Agency workspaces are ours, not sold, so they have no subscription and
   * would otherwise fail the entitlement check below. Their limits come from
   * their own row — real numbers rather than unlimited, so an internal
   * workspace still cannot run away with cost.
   *
   * Checked first because the two branches are mutually exclusive: an agency
   * workspace never has a plan to fall back to.
   */
  const agency = await agencyLimits(orgId, executor);

  const [sub] = await executor
    .select({
      currentPeriodStart: subscriptions.currentPeriodStart,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
      createdAt: subscriptions.createdAt,
      interval: plans.interval,
      status: subscriptions.status,
      provider: subscriptions.provider,
      articleLimit: plans.articleLimit,
      keywordLimit: plans.keywordLimit,
      tier: plans.tier,
      catalogVersion: plans.catalogVersion,
    })
    .from(subscriptions)
    .leftJoin(plans, eq(subscriptions.planId, plans.id))
    // This website's own subscription, not the workspace's.
    .where(eq(subscriptions.websiteId, websiteId))
    .limit(1);

  /*
    The Free plan (lib/plans/free-plan.ts, 2026-11-19): a website whose
    workspace started Free for it and that does not pay. Its limits are
    FREE_PLAN's, written in code - Free has no plans row - over the UTC
    calendar month. A subscription that grants access always wins, so an
    upgrade needs nothing here; one that has ended falls back to Free.
  */
  const paying =
    Boolean(agency) ||
    Boolean(sub && sub.articleLimit !== null && sub.keywordLimit !== null && ENTITLED_STATUSES.has(sub.status));
  if (!paying) {
    /*
      A free Grow period (lib/plans/grants.ts, 2026-12-19): the plan's limits
      pro-rated to its days. Before Free, so a Free website has Grow while it
      runs, and after a subscription, which always wins.
    */
    const granted = await grantedPlan(websiteId, executor);
    if (granted) {
      return {
        ok: true as const,
        orgId,
        planLimits: { articles: granted.articles, keywords: granted.keywords },
        monthlyArticles: granted.monthlyArticles,
        from: granted.from,
        freeArticles: false,
        paypalFreeArticles: false,
        trial: false,
        free: false,
        granted: true,
        starter: false,
      };
    }
    const [free] = await executor
      .select({ id: freePlanAccounts.id })
      .from(freePlanAccounts)
      .where(eq(freePlanAccounts.websiteId, websiteId))
      .limit(1);
    if (free) {
      return {
        ok: true as const,
        orgId,
        planLimits: { articles: FREE_PLAN.articlesPerMonth, keywords: FREE_PLAN.searchTerms },
        monthlyArticles: FREE_PLAN.articlesPerMonth,
        from: await afterGrants(websiteId, calendarMonth().start, executor),
        freeArticles: false,
        paypalFreeArticles: false,
        trial: false,
        free: true,
        granted: false,
        starter: false,
      };
    }
  }

  // leftJoin makes every plan column nullable; no plan row means no plan.
  if (
    !agency &&
    (!sub || sub.articleLimit === null || sub.keywordLimit === null)
  ) {
    return { ok: false as const, reason: "no_active_plan" as const };
  }

  // A plan row alone is not entitlement: a cancelled or unpaid subscription
  // still points at the plan it used to have.
  if (!agency && sub && !ENTITLED_STATUSES.has(sub.status)) {
    return { ok: false as const, reason: "subscription_inactive" as const };
  }

  /*
    A new account's free articles (lib/billing/free-articles.ts): the trial
    allows FREE_ARTICLES, whatever the plan it will start; the keyword limit
    is the plan's, for the research that plans them.
  */
  const freeArticles = !agency && isFreeArticlesTrial(sub!);
  // Through PayPal the plan does not start by itself after the last of them (free-articles.ts).
  const paypalFreeArticles = freeArticles && sub!.provider === "paypal";
  /*
    The free trial (lib/plans/features.ts TRIAL_DAYS, 2026-11-13): the plan's
    normal service at the plan's daily pace - every MONTHLY allowance
    pro-rated to the trial (Scale's 60 articles: 6 in 3 days). Articles are the
    one monthly count kept here. The keyword limit is not monthly (topics
    kept, not used up), so it is the plan's; social posts and videos are paid
    in credits, which the trial's daily credits cover (lib/credits/daily.ts).
  */
  const trial = !agency && isTrialPeriod(sub!);
  const planLimits = agency ?? {
    articles: freeArticles
      ? FREE_ARTICLES
      : trial
        ? trialAllowance(sub!.articleLimit!, TRIAL_DAYS)
        : sub!.articleLimit!,
    keywords: sub!.keywordLimit!,
  };

  /**
   * An agency workspace has no billing period, so its monthly counts run from
   * the calendar month. Without this, periodStart would be given two nulls
   * and every article ever written would count against the monthly limit.
   */
  /*
    The free articles are counted over the whole trial, from its start: a
    30-day trial is longer than February, and a second month opening inside
    it would hand out the free articles twice.
  */
  /*
    The free trial's articles are counted from its start as well, and the
    paid month after it starts in full (lib/billing/entitlement-period.ts).
  */
  const from = agency
    ? calendarMonth().start
    : freeArticles
      ? sub!.currentPeriodStart!
      : trial && sub!.currentPeriodStart
        ? sub!.currentPeriodStart
        : periodStart(sub!);

  // The plan's monthly article allowance, unchanged by the trial: what pacing and planning read.
  const monthlyArticles = agency ? agency.articles : sub!.articleLimit!;

  return {
    ok: true as const,
    orgId,
    planLimits,
    monthlyArticles,
    from,
    freeArticles,
    paypalFreeArticles,
    trial,
    free: false,
    granted: false,
    // Starter's own limits (lib/plans/starter.ts). An agency workspace has no plan, so it is never on it.
    starter: !agency && isStarterPlan(sub!),
  };
}

/**
 * Whether this website is on Starter now, its trial included: the one question
 * behind Starter's monthly audit, monthly AI visibility check and locked parts
 * (lib/plans/starter.ts). Asked of resolvePlan, so anything that lifts
 * the website's plan there lifts these too.
 */
export async function isStarterWebsite(websiteId: string, executor: Pick<typeof db, "select"> = db): Promise<boolean> {
  const plan = await resolvePlan(websiteId, executor);
  return plan.ok && plan.starter;
}

/** Ledger key for a website's monthly article allowance. */
export function articleAllowanceKey(websiteId: string): string {
  return `articles:${websiteId}`;
}

/**
 * Articles on this website since `from` that the ledger does not yet know
 * about - created before the ledger existed (or by old code during the
 * deploy). The same predicate as migration 0042 (which corrects 0041's) and
 * the articles_allowance_baseline trigger it installs.
 */
function uncoveredArticles(websiteId: string, from: Date) {
  const key = articleAllowanceKey(websiteId);
  return sql`
    from ${articles} a
    where a.website_id = ${websiteId}
      and a.created_at >= ${from.toISOString()}::timestamp
      and not exists (
        select 1 from ${spendReservations} r
        where r.key = ${key}
          and (
            -- The article's OWN reservation covers it in any state: one that
            -- was released (its job never ran) must not be re-counted here.
            r.subject_id = a.id::text
            or r.metadata ->> 'articleId' = a.id::text
            or (a.calendar_item_id is not null
                and r.state in ('reserved', 'consumed')
                and r.metadata ->> 'calendarItemId' = a.calendar_item_id::text)
          )
      )`;
}

/**
 * Makes legacy article consumption DURABLE: one consumed ledger row per
 * article the ledger does not know about, dated when the article was made.
 *
 * Runs under the allowance key's lock, before counting (QuotaRule.backfill),
 * and does what migration 0041 did for every site, for the articles old code
 * created after that migration ran. Once written, deleting the article
 * changes nothing - which is the point. The previous max(ledger, rows)
 * transition let deleting a legacy article hand its slot back.
 */
export async function materializeArticleBaseline(
  executor: Pick<typeof db, "execute">,
  websiteId: string,
  from: Date,
): Promise<void> {
  const key = articleAllowanceKey(websiteId);
  await executor.execute(sql`
    insert into ${spendReservations} (
      key, operation, organization_id, website_id, state, limit_value,
      counted_at, spend_outcome, consumed_at, subject_id, metadata,
      created_at, updated_at
    )
    select ${key}, 'article.legacy',
      (select w.organization_id from ${websites} w where w.id = a.website_id),
      a.website_id, 'consumed', 0, a.created_at, 'legacy', timezone('utc', now()),
      a.id::text, jsonb_build_object('source', 'baseline'), timezone('utc', now()), timezone('utc', now())
    ${uncoveredArticles(websiteId, from)}
    on conflict (operation, key, subject_id) where subject_id is not null
    do nothing`);
}

/**
 * Articles used on a website since `from`: the ledger, plus articles the
 * ledger has not absorbed yet (see materializeArticleBaseline). The two sets
 * are disjoint by construction, so nothing is counted twice, and a reserve
 * absorbs the second into the first before it counts.
 */
async function articlesUsedSince(
  executor: Pick<typeof db, "select" | "execute">,
  websiteId: string,
  from: Date,
): Promise<number> {
  const [ledger] = await executor
    .select({ n: count() })
    .from(spendReservations)
    .where(
      and(
        eq(spendReservations.key, articleAllowanceKey(websiteId)),
        inArray(spendReservations.state, ["reserved", "consumed"]),
        gte(spendReservations.countedAt, from),
      ),
    );
  const result = await executor.execute(
    sql`select count(*)::int as n ${uncoveredArticles(websiteId, from)}`,
  );
  const rows = (Array.isArray(result) ? result : (result as { rows: unknown[] }).rows) as {
    n: number;
  }[];
  return (ledger?.n ?? 0) + Number(rows[0]?.n ?? 0);
}

/**
 * The reservation rule for one more article this period, or why not.
 *
 * Counted from spend_reservations, not from article rows: a row can be
 * deleted, and counting rows meant generate, delete, generate again spent
 * the same slot over and over. Legacy articles are made ledger rows first
 * (backfill), so they count durably too.
 */
export async function articleAllowanceRule(
  websiteId: string,
  executor: Pick<typeof db, "select" | "execute"> = db,
): Promise<
  | {
      ok: true;
      rule: QuotaRule;
      organizationId: string;
      freeArticles: boolean;
      /** In the free trial (TRIAL_DAYS): rule.limit is the plan's allowance pro-rated to it. */
      trial: boolean;
      /** On the Free plan (lib/plans/free-plan.ts): rule.limit is FREE_PLAN's monthly articles. */
      free: boolean;
      /** The plan's MONTHLY allowance, even in the free trial, where rule.limit is pro-rated to it: what the pace reads. */
      perMonth: number;
      /** On Starter (lib/plans/starter.ts), whose articles are spread over the month. */
      starter: boolean;
    }
  | { ok: false; reason: "no_active_plan" | "subscription_inactive" }
> {
  const plan = await resolvePlan(websiteId, executor);
  if (!plan.ok) return plan;
  return {
    ok: true,
    organizationId: plan.orgId,
    freeArticles: plan.freeArticles,
    trial: plan.trial,
    free: plan.free,
    perMonth: plan.monthlyArticles,
    starter: plan.starter,
    rule: {
      key: articleAllowanceKey(websiteId),
      limit: plan.planLimits.articles,
      // The monthly period, resolved in one place (resolvePlan/periodStart).
      window: { since: plan.from },
      backfill: (tx) => materializeArticleBaseline(tx, websiteId, plan.from),
    },
  };
}

/**
 * Reports usage against the organization's plan limit.
 *
 * Nothing enforces limits yet — Day 3 wires this into the paths that create
 * articles, websites and keywords. The signature is fixed now so callers do
 * not need changing later.
 */
export async function checkLimit(
  /**
   * The website whose allowance is being checked.
   *
   * Each website carries its own subscription, so the limit belongs to the
   * site rather than the account: one workspace can run a small site on
   * Launch and a busy one on Scale, and neither eats the other's articles.
   */
  websiteId: string,
  kind: LimitKind,
  /**
   * Where to run the queries. A caller holding a lock inside a transaction
   * passes the transaction, so the count it reads is the one the lock
   * protects. See queueArticleForCalendarItem.
   */
  executor: Pick<typeof db, "select" | "execute"> = db,
): Promise<LimitCheck> {
  const plan = await resolvePlan(websiteId, executor);
  if (!plan.ok) {
    return { allowed: false, used: 0, limit: 0, reason: plan.reason };
  }
  const { orgId, planLimits, monthlyArticles, from, freeArticles, paypalFreeArticles, trial, free, granted } = plan;

  let used: number;
  let limit: number;

  if (kind === "articles") {
    // This website's allowance used this period, from the ledger: deleting
    // an article does not give its slot back. See articleAllowanceRule.
    limit = planLimits.articles;
    used = await articlesUsedSince(executor, websiteId, from);
  } else if (kind === "keywords") {
    limit = planLimits.keywords;
    const [row] = await executor
      .select({ n: count() })
      .from(keywords)
      .where(eq(keywords.websiteId, websiteId));
    used = row?.n ?? 0;
  } else {
    // Metered provider usage: counted from usage_events for the period.
    limit = UNLIMITED;
    const [row] = await executor
      .select({ n: count() })
      .from(usageEvents)
      .where(
        and(
          eq(usageEvents.organizationId, orgId),
          eq(usageEvents.kind, kind),
          gte(usageEvents.createdAt, from),
        ),
      );
    used = row?.n ?? 0;
  }

  const allowed = limit === UNLIMITED || used < limit;
  return {
    allowed,
    used,
    limit,
    reason: allowed ? null : "limit_reached",
    freeArticles,
    paypalFreeArticles,
    trial,
    ...(free ? { free: true } : {}),
    ...(granted ? { granted: true } : {}),
    ...(kind === "articles" ? { monthlyLimit: trial || granted ? monthlyArticles : limit } : {}),
  };
}

/** Thrown when an action would exceed the organization's plan limit. */
export class LimitExceededError extends Error {
  readonly status = 402;
  constructor(
    readonly kind: LimitKind,
    readonly check: LimitCheck,
  ) {
    super(
      check.reason === "no_active_plan" ||
        check.reason === "subscription_inactive"
        ? "This workspace has no active subscription"
        : `Plan limit reached for ${kind} (${check.used}/${check.limit})`,
    );
    this.name = "LimitExceededError";
  }
}

/**
 * Enforcing counterpart to checkLimit: throws instead of reporting.
 *
 * Call this at the START of every create path for a limited resource, before
 * any external spend. checkLimit alone only reports — a caller that forgets to
 * read `allowed` silently grants unlimited usage, so paths that must enforce
 * should use this and let the error propagate.
 *
 * NOT race-proof on its own: two concurrent requests can both pass the check
 * before either inserts. That is acceptable for article/site/keyword counts
 * (worst case one extra), but anything billable per unit needs a database
 * constraint or a transaction as well.
 */
export async function requireWithinLimit(
  websiteId: string,
  kind: LimitKind,
): Promise<LimitCheck> {
  const check = await checkLimit(websiteId, kind);
  if (!check.allowed) {
    throw new LimitExceededError(kind, check);
  }
  return check;
}
