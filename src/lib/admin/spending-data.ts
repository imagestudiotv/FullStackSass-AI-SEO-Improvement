import "server-only";

import { and, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";

import { articlePart, type ArticlePart } from "@/lib/articles/article-cost";
import { db } from "@/lib/db";
import { articles, platformUsageEvents, serviceSpendLimits, serviceSpendNotices, usageEvents } from "@/lib/db/schema";
import { limitStates, periodStart, SERVICES, serviceOf, categoryOf, type ServiceId, type Use, type WindowState } from "@/lib/spending/services";

import { requireAdmin } from "./guard";

/**
 * What Admin > Spending shows, from the recorded costs: usage_events (work
 * for a customer) and platform_usage_events (RepGet's own: blog, free tools,
 * visitors). Reads only, no provider is asked. The second table, the limits
 * and the notices come with migration 0126; until it is applied their parts
 * say so and the rest of the page works.
 */
const DAY_MS = 24 * 60 * 60 * 1000;

export type Spent = { today: number; month: number; last30: number };
export type UseRow = { use: Use } & Spent;
export type ServiceSpending = {
  service: ServiceId;
  spent: Spent;
  /** Calls of the last 30 days without a recorded cost: the figures do not hold them. */
  unknownCalls: number;
  uses: UseRow[];
  limits: { dailyUsd: number | null; monthlyUsd: number | null; updatedBy: string | null; updatedAt: Date | null };
  states: WindowState[];
  /** The service refused because of the limit in its own account, and has not answered a paid call since. */
  refused: { since: Date; lastSeenAt: Date; detail: string | null } | null;
};
export type ArticleAverage = {
  /** Articles whose text was written in the last 30 days and is there. */
  articles: number;
  /** Everything spent on articles in that time, failed tries included, divided by them. Null: none was written. */
  perArticle: Record<ArticlePart, number> | null;
  unknownCalls: number;
};
export type Spending = {
  at: Date;
  services: ServiceSpending[];
  total: Spent;
  average: ArticleAverage;
  /** The migration is applied: limits can be set, and RepGet's own costs are recorded. */
  limitsReady: boolean;
};

const none = (): Spent => ({ today: 0, month: 0, last30: 0 });
const plus = (a: Spent, b: Spent): Spent => ({ today: a.today + b.today, month: a.month + b.month, last30: a.last30 + b.last30 });

/** Null when the table is not there yet (or cannot be read); logged, so a real fault is seen. */
async function optional<T>(what: string, read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    console.error(`[spending] ${what} could not be read`, error instanceof Error ? error.message : error);
    return null;
  }
}

async function recorded(now: Date) {
  const last30 = new Date(now.getTime() - 30 * DAY_MS);
  const month = periodStart("month", now);
  const from = month < last30 ? month : last30;
  const at = (value: Date) => value.toISOString();
  const windows = (table: typeof usageEvents | typeof platformUsageEvents) => ({
    provider: sql<string | null>`${table.provider}`,
    kind: sql<string>`${table.kind}`,
    today: sql<string>`coalesce(sum(${table.costUsd}) filter (where ${table.createdAt} >= ${at(periodStart("day", now))}::timestamp), 0)`,
    month: sql<string>`coalesce(sum(${table.costUsd}) filter (where ${table.createdAt} >= ${at(month)}::timestamp), 0)`,
    last30: sql<string>`coalesce(sum(${table.costUsd}) filter (where ${table.createdAt} >= ${at(last30)}::timestamp), 0)`,
    unknownCalls: sql<number>`count(*) filter (where ${table.costUsd} is null and ${table.createdAt} >= ${at(last30)}::timestamp)::int`,
    lastPaidAt: sql<string | null>`max(${table.createdAt}) filter (where ${table.costUsd} > 0)::text`,
  });
  const purpose = sql<string | null>`${usageEvents.metadata}->>'purpose'`;
  const [customers, platform] = await Promise.all([
    db
      .select({ ...windows(usageEvents), purpose })
      .from(usageEvents)
      .where(gte(usageEvents.createdAt, from))
      .groupBy(usageEvents.provider, usageEvents.kind, purpose),
    optional("RepGet's own costs", () =>
      db
        .select({ ...windows(platformUsageEvents), purpose: sql<string | null>`${platformUsageEvents.purpose}` })
        .from(platformUsageEvents)
        .where(gte(platformUsageEvents.createdAt, from))
        .groupBy(platformUsageEvents.provider, platformUsageEvents.kind, platformUsageEvents.purpose),
    ),
  ]);
  return { rows: [...customers, ...(platform ?? [])], last30, platformReady: platform !== null };
}

/** Articles with a text whose body was written since `from`: what the period delivered. */
async function writtenSince(from: Date): Promise<number> {
  const id = sql<string>`${usageEvents.metadata}->>'articleId'`;
  const [row] = await db
    .select({ n: sql<number>`count(distinct ${articles.id})::int` })
    .from(usageEvents)
    .innerJoin(articles, sql`${articles.id}::text = ${id}`)
    .where(and(gte(usageEvents.createdAt, from), sql`${usageEvents.metadata}->>'purpose' = 'article_body'`, isNotNull(articles.bodyHtml)));
  return row?.n ?? 0;
}

const when = (text: string | null): number => (text ? new Date(`${text.replace(" ", "T")}Z`).getTime() : 0);
const usd = (value: string | null): number | null => (value === null ? null : Number(value));

export async function getSpending(now: Date = new Date()): Promise<Spending> {
  await requireAdmin();
  const [{ rows, last30, platformReady }, limits, notices] = await Promise.all([
    recorded(now),
    optional("the limits", () => db.select().from(serviceSpendLimits)),
    optional("the notices", () =>
      db
        .select()
        .from(serviceSpendNotices)
        .where(and(eq(serviceSpendNotices.kind, "provider_limit"), gte(serviceSpendNotices.lastSeenAt, new Date(now.getTime() - DAY_MS)), inArray(serviceSpendNotices.service, [...SERVICES])))
        .orderBy(desc(serviceSpendNotices.lastSeenAt)),
    ),
  ]);
  const written = await writtenSince(last30);

  const services = SERVICES.map((service): ServiceSpending => {
    const own = rows.filter((row) => serviceOf(row.provider, row.kind) === service);
    const uses = new Map<Use, Spent>();
    for (const row of own) {
      const use = categoryOf(row.purpose);
      uses.set(use, plus(uses.get(use) ?? none(), { today: Number(row.today), month: Number(row.month), last30: Number(row.last30) }));
    }
    const spent = [...uses.values()].reduce(plus, none());
    const limit = limits?.find((row) => row.service === service);
    const values = { dailyUsd: usd(limit?.dailyUsd ?? null), monthlyUsd: usd(limit?.monthlyUsd ?? null) };
    const notice = notices?.find((row) => row.service === service);
    const lastPaid = Math.max(0, ...own.map((row) => when(row.lastPaidAt)));
    return {
      service,
      spent,
      unknownCalls: own.reduce((sum, row) => sum + row.unknownCalls, 0),
      uses: [...uses].map(([use, amounts]) => ({ use, ...amounts })).sort((a, b) => b.last30 - a.last30 || b.month - a.month),
      limits: { ...values, updatedBy: limit?.updatedBy ?? null, updatedAt: limit?.updatedAt ?? null },
      states: limitStates(values, { dayUsd: spent.today, monthUsd: spent.month }, now),
      refused: notice && lastPaid <= notice.lastSeenAt.getTime() ? { since: notice.createdAt, lastSeenAt: notice.lastSeenAt, detail: notice.detail } : null,
    };
  });

  const parts: Record<ArticlePart, number> = { words: 0, images: 0, banners: 0, other: 0 };
  let unknownCalls = 0;
  for (const row of rows) {
    if (!row.purpose?.startsWith("article_")) continue;
    parts[articlePart(row.purpose)] += Number(row.last30);
    unknownCalls += row.unknownCalls;
  }
  const each = (part: ArticlePart) => parts[part] / written;
  return {
    at: now,
    // Replicate is only there for the days it was used, or while it has a limit.
    services: services.filter((one) => one.service !== "replicate" || one.uses.length > 0 || one.states.length > 0),
    total: services.map((one) => one.spent).reduce(plus, none()),
    average: {
      articles: written,
      perArticle: written > 0 ? { words: each("words"), images: each("images"), banners: each("banners"), other: each("other") } : null,
      unknownCalls,
    },
    limitsReady: platformReady && limits !== null && notices !== null,
  };
}
