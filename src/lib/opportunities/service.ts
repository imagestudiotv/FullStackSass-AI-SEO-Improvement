import "server-only";

import { createHash } from "node:crypto";

import { and, asc, desc, eq, gte, inArray, isNull, lte, not, notLike, or, sql, type SQL } from "drizzle-orm";

import { db } from "@/lib/db";
import { creditSettings, websiteOpportunities, websiteOpportunityRuns, websiteProjects, websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { improvementsCopy } from "@/lib/i18n/dec12-s4";
import { postMessage, prepareUpload, finishUpload, startProject, type ClientActor } from "@/lib/website-projects/service";

import { MODELS } from "@/lib/ai/client";
import { readSiteIntelImage } from "@/lib/site-intel/storage";
import { track } from "@/lib/usage";

import { onOwnWebsiteSql, ownWebsiteSql } from "./own-website";
import { optOutKey, SETTING_PREFIX, settingsFromRows, type OpportunitySettings } from "./settings";
import { cachedTranslation, localizeViews } from "./translate";
import { proofOf } from "./proof";
import {
  hasPreview,
  isOpportunityKind,
  isOpportunityStatus,
  KIND_FOCUS,
  MOBILE_KINDS,
  NEW_STATUSES,
  OPEN_STATUSES,
  opportunityImageHref,
  proofPictureOf,
  SNOOZE_DAYS,
  TEST_PREFIX,
  type OpportunityKind,
  type OpportunityStatus,
  type OpportunityView,
} from "./shared";

/**
 * Website improvement opportunities in the database:
 * what the customer's screens read, the customer's answers (remind me later,
 * not interested, I want this, a question) and the administrators' list.
 *
 * WHO SEES WHAT. An opportunity belongs to its website's workspace
 * (organization_id = the website's owner). Every customer read and write
 * names that workspace, from the session (requireOrg, in actions.ts), never
 * from the browser; another workspace's id finds nothing. Invited editors and
 * viewers see nothing: the offer is the owner's to accept.
 */

/* --------------------------------------------------------------- settings */

export async function readOpportunitySettings(executor: Pick<Executor, "select"> = db): Promise<OpportunitySettings> {
  const rows = await executor
    .select({ key: creditSettings.key, value: creditSettings.value })
    .from(creditSettings)
    .where(and(sql`${creditSettings.key} like ${`${SETTING_PREFIX}%`}`, sql`${creditSettings.key} not like ${`${SETTING_PREFIX}optout:%`}`));
  return settingsFromRows(rows);
}

export async function writeOpportunitySetting(key: string, value: number | null, updatedBy: string | null): Promise<void> {
  if (value === null) {
    await db.delete(creditSettings).where(eq(creditSettings.key, key));
    return;
  }
  const now = new Date();
  await db
    .insert(creditSettings)
    .values({ key, value, updatedBy, updatedAt: now })
    .onConflictDoUpdate({ target: creditSettings.key, set: { value, updatedBy, updatedAt: now } });
}

export async function websiteOptedOut(websiteId: string): Promise<boolean> {
  const [row] = await db.select({ value: creditSettings.value }).from(creditSettings).where(eq(creditSettings.key, optOutKey(websiteId))).limit(1);
  return (row?.value ?? 0) > 0;
}

/* ------------------------------------------------------------------ views */

type Row = typeof websiteOpportunities.$inferSelect;

export function toView(row: Row, settings: OpportunitySettings): OpportunityView {
  const kind: OpportunityKind = isOpportunityKind(row.kind) ? row.kind : "no_cta";
  const status: OpportunityStatus = isOpportunityStatus(row.status) ? row.status : "ready";
  const picture = proofPictureOf(row);
  return {
    id: row.id,
    websiteId: row.websiteId,
    kind,
    status,
    pageUrl: row.pageUrl,
    headline: row.headline ?? "",
    problem: row.problem ?? "",
    solution: row.solution ?? "",
    benefits: Array.isArray(row.benefits) ? row.benefits.filter((item): item is string => typeof item === "string").slice(0, 3) : [],
    cta: row.cta,
    proof: proofOf(kind, row.evidence),
    proofPicture: picture ? { src: opportunityImageHref(row.id, "proof"), device: picture.device } : null,
    preview: row.afterPath && hasPreview(kind) ? { src: opportunityImageHref(row.id, "after"), device: MOBILE_KINDS.includes(kind) ? "mobile" : "desktop" } : null,
    projectId: row.projectId,
    detectedAt: row.readyAt ?? row.detectedAt,
    price: settings.prices[kind],
  };
}

/** Open, shown, and not waiting out a "remind me later". */
function visibleSql(now: Date): SQL {
  return and(
    eq(websiteOpportunities.suppressed, false),
    or(
      inArray(websiteOpportunities.status, [...OPEN_STATUSES]),
      and(eq(websiteOpportunities.status, "snoozed"), lte(websiteOpportunities.snoozedUntil, now)),
    ),
  )!;
}

/**
 * The biggest first: the weight the rules gave the problem (detect/rules.ts),
 * then the newest. The same order on the page, the card, the bubble and in
 * the emails. The id last, so two equal ones never swap places.
 */
const BIGGEST_FIRST = sql`case when jsonb_typeof(${websiteOpportunities.evidence} -> 'weight') = 'number' then (${websiteOpportunities.evidence} ->> 'weight')::numeric else 0 end desc, ${websiteOpportunities.detectedAt} desc, ${websiteOpportunities.id}`;

/**
 * Every problem saved for the website, for its in-app page: the open ones,
 * biggest first, then the requested ones (so a customer finds the
 * conversation again). Empty while the global switch is off.
 */
export async function listForWebsite(websiteId: string, organizationId: string, now = new Date()): Promise<{ open: OpportunityView[]; requested: OpportunityView[] }> {
  const settings = await readOpportunitySettings();
  if (!settings.enabled) return { open: [], requested: [] };
  const rows = await db
    .select()
    .from(websiteOpportunities)
    .where(
      and(
        eq(websiteOpportunities.websiteId, websiteId),
        eq(websiteOpportunities.organizationId, organizationId),
        onOwnWebsiteSql,
        or(visibleSql(now), and(eq(websiteOpportunities.status, "requested"), eq(websiteOpportunities.suppressed, false))),
      ),
    )
    .orderBy(BIGGEST_FIRST)
    .limit(40);
  const views = rows.filter((row) => settings.kinds[row.kind as OpportunityKind] !== false).map((row) => toView(row, settings));
  return { open: views.filter((view) => view.status !== "requested"), requested: views.filter((view) => view.status === "requested") };
}

/** The dashboard's card: the biggest open problem and how many more there are, or null. */
export async function heroForWebsite(websiteId: string, organizationId: string, now = new Date()): Promise<{ opportunity: OpportunityView; more: number } | null> {
  const { open } = await listForWebsite(websiteId, organizationId, now);
  return open[0] ? { opportunity: open[0], more: open.length - 1 } : null;
}

/**
 * The owner's views in their dashboard language (translate.ts): the rows are
 * read again by id AND the workspace, not hidden, so an id the viewer cannot
 * see is never translated (nor paid for). Never throws.
 */
export async function localizeOpportunities(organizationId: string, views: OpportunityView[], locale: Locale): Promise<OpportunityView[]> {
  return localizeViews(views, locale, {
    load: (ids) =>
      db
        .select({
          id: websiteOpportunities.id,
          websiteId: websiteOpportunities.websiteId,
          locale: websiteOpportunities.locale,
          evidence: websiteOpportunities.evidence,
          headline: websiteOpportunities.headline,
          problem: websiteOpportunities.problem,
          solution: websiteOpportunities.solution,
          benefits: websiteOpportunities.benefits,
          cta: websiteOpportunities.cta,
        })
        .from(websiteOpportunities)
        .where(and(inArray(websiteOpportunities.id, ids), eq(websiteOpportunities.organizationId, organizationId), eq(websiteOpportunities.suppressed, false))),
    save: async (row, target, outcome) => {
      // Merged into evidence.translations (other languages, and the picture paths, stay), cost added to the row's AI cost.
      await db
        .update(websiteOpportunities)
        .set({
          evidence: sql`jsonb_set(coalesce(${websiteOpportunities.evidence}, '{}'::jsonb), '{translations}', coalesce(${websiteOpportunities.evidence} -> 'translations', '{}'::jsonb) || jsonb_build_object(${target}::text, ${JSON.stringify(outcome.text)}::jsonb))`,
          aiCostCents: sql`${websiteOpportunities.aiCostCents} + ${Math.max(0, Math.ceil(outcome.costCents))}`,
        })
        .where(and(eq(websiteOpportunities.id, row.id), eq(websiteOpportunities.organizationId, organizationId)));
      await trackTranslation(organizationId, row, target, outcome);
    },
    // A paid answer that could not be used still cost money: recorded, not cached.
    spent: (row, target, outcome) => trackTranslation(organizationId, row, target, { model: outcome.model ?? MODELS.GENERATION, usage: outcome.usage ?? { inputTokens: 0, outputTokens: 0 }, costCents: outcome.costCents }),
  });
}

async function trackTranslation(
  organizationId: string,
  row: { id: string; websiteId?: string },
  locale: Locale,
  outcome: { model: string; usage: { inputTokens: number; outputTokens: number }; costCents: number },
): Promise<void> {
  await track(organizationId, {
    kind: "llm",
    provider: "anthropic",
    model: outcome.model,
    quantity: outcome.usage.inputTokens + outcome.usage.outputTokens,
    costUsd: outcome.costCents / 100,
    websiteId: row.websiteId,
    metadata: { purpose: "website_opportunity_translation", opportunityId: row.id, locale, inputTokens: outcome.usage.inputTokens, outputTokens: outcome.usage.outputTokens },
  }).catch(() => undefined);
}

/** "1 new" beside Website improvements: open and not yet looked at. 0 while switched off. */
export async function newForWebsite(websiteId: string, organizationId: string, now = new Date()): Promise<{ count: number; latestId: string | null }> {
  const settings = await readOpportunitySettings();
  if (!settings.enabled) return { count: 0, latestId: null };
  const [row] = await db
    .select({
      n: sql<number>`count(*)::int`,
      latestId: sql<string | null>`(array_agg(${websiteOpportunities.id}::text order by ${BIGGEST_FIRST}))[1]`,
    })
    .from(websiteOpportunities)
    .where(
      and(
        eq(websiteOpportunities.websiteId, websiteId),
        eq(websiteOpportunities.organizationId, organizationId),
        eq(websiteOpportunities.suppressed, false),
        onOwnWebsiteSql,
        or(inArray(websiteOpportunities.status, [...NEW_STATUSES]), and(eq(websiteOpportunities.status, "snoozed"), lte(websiteOpportunities.snoozedUntil, now))),
      ),
    );
  return { count: Number(row?.n ?? 0), latestId: row?.latestId ?? null };
}

/**
 * One of the workspace's own, not hidden. With `live`, also only while the
 * feature and the opportunity's kind are switched on (a request opens a
 * project; "remind me later" and "not interested" stay allowed).
 */
async function ownedRow(organizationId: string, id: string, options: { live?: boolean } = {}): Promise<Row | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await db
    .select()
    .from(websiteOpportunities)
    .where(and(eq(websiteOpportunities.id, id), eq(websiteOpportunities.organizationId, organizationId), eq(websiteOpportunities.suppressed, false)))
    .limit(1);
  if (!row) return null;
  if (options.live) {
    const settings = await readOpportunitySettings();
    if (!settings.enabled || (isOpportunityKind(row.kind) && !settings.kinds[row.kind])) return null;
  }
  return row;
}

/** The page was opened: new -> viewed. Nothing else changes. */
export async function markViewed(organizationId: string, id: string): Promise<void> {
  const now = new Date();
  await db
    .update(websiteOpportunities)
    .set({ status: "viewed", viewedAt: now, updatedAt: now })
    .where(
      and(
        eq(websiteOpportunities.id, id),
        eq(websiteOpportunities.organizationId, organizationId),
        or(inArray(websiteOpportunities.status, [...NEW_STATUSES]), and(eq(websiteOpportunities.status, "snoozed"), lte(websiteOpportunities.snoozedUntil, now))),
      ),
    );
}

/** "Remind me later": hidden for SNOOZE_DAYS, then new again. */
export async function snooze(organizationId: string, id: string, now = new Date()): Promise<boolean> {
  const until = new Date(now.getTime() + SNOOZE_DAYS * 86_400_000);
  const rows = await db
    .update(websiteOpportunities)
    .set({ status: "snoozed", snoozedUntil: until, updatedAt: now })
    .where(and(eq(websiteOpportunities.id, id), eq(websiteOpportunities.organizationId, organizationId), or(inArray(websiteOpportunities.status, [...OPEN_STATUSES]), eq(websiteOpportunities.status, "snoozed"))))
    .returning({ id: websiteOpportunities.id });
  return rows.length > 0;
}

/** "Not interested": gone for good. With `all`, no more suggestions for this website either. */
export async function dismiss(organizationId: string, id: string, options: { all?: boolean; userEmail?: string | null } = {}): Promise<boolean> {
  const now = new Date();
  const rows = await db
    .update(websiteOpportunities)
    .set({ status: "dismissed", dismissedAt: now, updatedAt: now })
    .where(and(eq(websiteOpportunities.id, id), eq(websiteOpportunities.organizationId, organizationId), or(inArray(websiteOpportunities.status, [...OPEN_STATUSES]), eq(websiteOpportunities.status, "snoozed"))))
    .returning({ websiteId: websiteOpportunities.websiteId });
  if (rows.length === 0) return false;
  if (options.all) {
    await db
      .insert(creditSettings)
      .values({ key: optOutKey(rows[0].websiteId), value: 1, updatedBy: options.userEmail ?? null, updatedAt: now })
      .onConflictDoUpdate({ target: creditSettings.key, set: { value: 1, updatedBy: options.userEmail ?? null, updatedAt: now } });
  }
  return true;
}

/* ------------------------------------------------------ the website project */

/** One project per opportunity, however often the button is pressed: a UUID made from the opportunity's id. */
export function requestKeyFor(opportunityId: string): string {
  const hex = createHash("sha256").update(`opportunity:${opportunityId}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** The project's first message: what was found and offered, in the customer's words. */
export function projectBrief(row: Pick<Row, "problem" | "solution" | "benefits" | "pageUrl">, domain: string, locale: Locale): string {
  const p = improvementsCopy(locale).project;
  const benefits = Array.isArray(row.benefits) ? row.benefits.filter((item) => typeof item === "string").join(" · ") : "";
  return [
    format(p.intro, { domain }),
    row.problem ? format(p.found, { text: row.problem }) : null,
    row.solution ? format(p.suggested, { text: row.solution }) : null,
    benefits ? format(p.benefits, { text: benefits }) : null,
    format(p.page, { url: row.pageUrl }),
  ]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 3900);
}

export type RequestOutcome = { ok: true; projectId: string } | { ok: false; error: string; code: string };

/**
 * "I want this on my website" (intent "want") or "Ask a question" (intent
 * "ask" with the question): opens the opportunity's website project the first
 * time - kind "improvements", prefilled with the finding, its proof and the
 * preview - or reuses it, then posts the customer's words in its
 * conversation. The opportunity moves to requested (or interested).
 */
export async function requestOpportunity(
  actor: ClientActor & { contactName: string; contactEmail: string },
  id: string,
  intent: { kind: "want" } | { kind: "ask"; question: string },
): Promise<RequestOutcome> {
  const copy = improvementsCopy(actor.locale);
  const row = await ownedRow(actor.organizationId, id, { live: true });
  if (!row || ["dismissed", "fixed", "expired"].includes(row.status)) return { ok: false, error: copy.page.errors.notFound, code: "notFound" };
  const [site] = await db.select({ domain: websites.domain, url: websites.url }).from(websites).where(eq(websites.id, row.websiteId)).limit(1);
  const domain = site?.domain ?? row.pageUrl;

  let projectId = row.projectId;
  let created = false;
  if (!projectId) {
    const kind = isOpportunityKind(row.kind) ? row.kind : "no_cta";
    const started = await startProject(actor, {
      kind: "improvements",
      requestKey: requestKeyFor(row.id),
      name: format(copy.project.name, { thing: copy.kinds[kind], domain }).slice(0, 120),
      siteType: KIND_FOCUS[kind],
      // In the words the owner read on the page: the cached translation into their language, when there is one.
      brief: projectBrief({ ...row, ...(cachedTranslation(row, actor.locale) ?? {}) }, domain, actor.locale),
      domain: site?.url ?? null,
      contactName: actor.contactName,
      contactEmail: actor.contactEmail,
    });
    if (!started.ok) return { ok: false, error: started.error, code: started.code };
    projectId = started.id;
    created = started.created;
  }

  const body = intent.kind === "ask" ? intent.question : copy.project.want;
  // The brief already says it all for a first "I want this"; a question, or a later press, is posted.
  if (intent.kind === "ask" || !created) {
    const posted = await postMessage(actor, projectId, { body });
    if (!posted.ok && posted.code !== "empty") return { ok: false, error: posted.error, code: posted.code };
  }

  const now = new Date();
  const next: OpportunityStatus = intent.kind === "want" || row.status === "requested" ? "requested" : "interested";
  await db
    .update(websiteOpportunities)
    .set({ projectId, status: next, requestedAt: next === "requested" ? (row.requestedAt ?? now) : row.requestedAt, viewedAt: row.viewedAt ?? now, updatedAt: now })
    .where(eq(websiteOpportunities.id, row.id));

  if (created) {
    // The proof, then the new section: in the conversation for the team, without an email for each (the request's own email says it all).
    const pictures = [
      { path: proofPictureOf(row)?.path ?? null, name: "problem" },
      { path: hasPreview(isOpportunityKind(row.kind) ? row.kind : "no_cta") ? row.afterPath : null, name: "improvement-preview" },
    ];
    for (const { path, name } of pictures) {
      if (path) await attachPicture(actor, projectId, path, name).catch((error) => console.error("[opportunities] could not attach a picture", error));
    }
  }
  return { ok: true, projectId };
}

/** One of the improvement's pictures, shared in the new project's conversation through its ordinary upload path. */
async function attachPicture(actor: ClientActor, projectId: string, path: string, label: string): Promise<void> {
  const bytes = await readSiteIntelImage(path);
  if (!bytes) return;
  const contentType = path.endsWith(".png") ? "image/png" : path.endsWith(".webp") ? "image/webp" : "image/jpeg";
  const name = `${label}.${path.split(".").pop() ?? "jpg"}`;
  const prepared = await prepareUpload(actor, projectId, { name, type: contentType, size: bytes.byteLength });
  if (!prepared.ok) return;
  const put = await fetch(prepared.uploadUrl, { method: "PUT", headers: { "content-type": prepared.contentType }, body: new Uint8Array(bytes) });
  if (!put.ok) return;
  await finishUpload(actor, prepared.fileId, { quiet: true });
}

/** A custom improvement, typed on the page: a new improvements project for the website. */
export async function requestCustom(
  actor: ClientActor & { contactName: string; contactEmail: string },
  websiteId: string,
  input: { requestKey: string; brief: string },
): Promise<RequestOutcome> {
  const copy = improvementsCopy(actor.locale);
  const brief = input.brief.trim();
  if (brief.length < 20) return { ok: false, error: copy.page.errors.tooShort, code: "briefShort" };
  const [site] = await db
    .select({ domain: websites.domain, url: websites.url })
    .from(websites)
    .where(and(eq(websites.id, websiteId), eq(websites.organizationId, actor.organizationId)))
    .limit(1);
  if (!site) return { ok: false, error: copy.page.errors.owner, code: "owner" };
  const started = await startProject(actor, {
    kind: "improvements",
    requestKey: input.requestKey,
    name: format(copy.project.customName, { domain: site.domain }).slice(0, 120),
    siteType: "review",
    brief,
    domain: site.url,
    contactName: actor.contactName,
    contactEmail: actor.contactEmail,
  });
  return started.ok ? { ok: true, projectId: started.id } : { ok: false, error: started.error, code: started.code };
}

/* ------------------------------------------------------------- the admins */

export type AdminFilters = { status?: string; kind?: string; plan?: "free" | "trial" | "paid" | "none" | "all"; page?: number };

export type AdminRow = Row & { domain: string; projectStatus: string | null; plan: "free" | "trial" | "paid" | "none" };

/**
 * A column for use inside a subquery. In a single-table select drizzle drops
 * the table's name from the columns written directly in a field's sql``, so
 * `c.website_id = ${websites.id}` became `c.website_id = "id"` - the inner
 * table's own id, never true - and the daily job picked no website (15 Dec
 * 2026). Nested in its own sql it keeps its table's name (as in
 * lib/articles/review.ts liveOnSiteSql).
 */
export const outerColumn = (column: SQL | typeof websites.id): SQL => sql`${column}`;

/** The plan a website is on, as SQL: paid, trial, free or none. */
export function planSql(websiteId: SQL | typeof websites.id): SQL<"free" | "trial" | "paid" | "none"> {
  const id = outerColumn(websiteId);
  return sql<"free" | "trial" | "paid" | "none">`(case
    when exists (select 1 from subscriptions s where s.website_id = ${id} and s.status = 'active' and s.plan_id is not null) then 'paid'
    when exists (select 1 from subscriptions s where s.website_id = ${id} and s.status in ('trialing', 'past_due') and s.plan_id is not null) then 'trial'
    when exists (select 1 from plan_grants gp where gp.website_id = ${id} and gp.stopped_at is null and gp.starts_at <= (now() at time zone 'utc') and gp.ends_at > (now() at time zone 'utc')) then 'trial'
    when exists (select 1 from free_plan_accounts fp where fp.website_id = ${id}) then 'free'
    when exists (select 1 from network_registrations nr where nr.website_id = ${id}) then 'free'
    else 'none' end)`;
}

export const ADMIN_PAGE = 50;

/** Found on addresses that are not websites, before those were left out: kept (it cost money), not listed. */
export type NotWebsites = { findings: number; domains: string[] };

/** The found list, without addresses that are not websites (a TikTok link; client, 19 Dec): those are only counted. */
export async function adminList(filters: AdminFilters): Promise<{ rows: AdminRow[]; total: number; notWebsites: NotWebsites }> {
  const plan = planSql(websites.id);
  const conditions: SQL[] = [ownWebsiteSql(websites.domain)];
  if (filters.status && isOpportunityStatus(filters.status)) conditions.push(eq(websiteOpportunities.status, filters.status));
  if (filters.kind && isOpportunityKind(filters.kind)) conditions.push(eq(websiteOpportunities.kind, filters.kind));
  if (filters.plan && filters.plan !== "all") conditions.push(sql`${plan} = ${filters.plan}`);
  const where = and(...conditions);
  const page = Math.max(1, filters.page ?? 1);
  const [rows, [count], left] = await Promise.all([
    db
      .select({ row: websiteOpportunities, domain: websites.domain, projectStatus: websiteProjects.status, plan })
      .from(websiteOpportunities)
      .innerJoin(websites, eq(websites.id, websiteOpportunities.websiteId))
      .leftJoin(websiteProjects, eq(websiteProjects.id, websiteOpportunities.projectId))
      .where(where)
      .orderBy(desc(websiteOpportunities.detectedAt))
      .limit(ADMIN_PAGE)
      .offset((page - 1) * ADMIN_PAGE),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(websiteOpportunities)
      .innerJoin(websites, eq(websites.id, websiteOpportunities.websiteId))
      .where(where),
    db
      .select({ domain: websites.domain, n: sql<number>`count(*)::int` })
      .from(websiteOpportunities)
      .innerJoin(websites, eq(websites.id, websiteOpportunities.websiteId))
      .where(not(ownWebsiteSql(websites.domain)))
      .groupBy(websites.domain)
      .orderBy(asc(websites.domain)),
  ]);
  return {
    rows: rows.map((r) => ({ ...r.row, domain: r.domain, projectStatus: r.projectStatus, plan: r.plan })),
    total: Number(count?.n ?? 0),
    notWebsites: { findings: left.reduce((sum, row) => sum + Number(row.n), 0), domains: left.map((row) => row.domain) },
  };
}

export type Funnel = { detected: number; notified: number; viewed: number; requested: number; quoted: number; paid: number; costCents: number; runs: number };

/** detected -> notified -> viewed -> requested -> quoted -> paid; quoted and paid from the linked website project. */
export async function adminFunnel(since: Date): Promise<Funnel> {
  const [row] = await db
    .select({
      detected: sql<number>`count(*)::int`,
      notified: sql<number>`count(${websiteOpportunities.notifiedAt})::int`,
      viewed: sql<number>`count(${websiteOpportunities.viewedAt})::int`,
      requested: sql<number>`count(${websiteOpportunities.requestedAt})::int`,
      quoted: sql<number>`count(*) filter (where ${websiteProjects.status} in ('quoted', 'paid', 'fulfilled'))::int`,
      paid: sql<number>`count(*) filter (where ${websiteProjects.status} in ('paid', 'fulfilled'))::int`,
    })
    .from(websiteOpportunities)
    .leftJoin(websiteProjects, eq(websiteProjects.id, websiteOpportunities.projectId))
    .where(and(gte(websiteOpportunities.detectedAt, since), notLike(websiteOpportunities.signature, `${TEST_PREFIX}%`)));
  const [runs] = await db
    .select({ runs: sql<number>`count(*)::int`, cost: sql<number>`coalesce(sum(${websiteOpportunityRuns.costCents}), 0)::int` })
    .from(websiteOpportunityRuns)
    .where(gte(websiteOpportunityRuns.startedAt, since));
  return {
    detected: Number(row?.detected ?? 0),
    notified: Number(row?.notified ?? 0),
    viewed: Number(row?.viewed ?? 0),
    requested: Number(row?.requested ?? 0),
    quoted: Number(row?.quoted ?? 0),
    paid: Number(row?.paid ?? 0),
    costCents: Number(runs?.cost ?? 0),
    runs: Number(runs?.runs ?? 0),
  };
}

export type RecentRun = { id: string; domain: string; websiteId: string; trigger: string; status: string; outcome: string | null; findings: number; costCents: number; note: string | null; startedAt: Date };

/** The last scans, newest first, with how each ended and why (Admin: "Last scans"). */
export async function recentRuns(limit = 20): Promise<RecentRun[]> {
  return db
    .select({
      id: websiteOpportunityRuns.id,
      domain: websites.domain,
      websiteId: websiteOpportunityRuns.websiteId,
      trigger: websiteOpportunityRuns.trigger,
      status: websiteOpportunityRuns.status,
      outcome: websiteOpportunityRuns.outcome,
      findings: websiteOpportunityRuns.findings,
      costCents: websiteOpportunityRuns.costCents,
      note: websiteOpportunityRuns.error,
      startedAt: websiteOpportunityRuns.startedAt,
    })
    .from(websiteOpportunityRuns)
    .innerJoin(websites, eq(websites.id, websiteOpportunityRuns.websiteId))
    .orderBy(desc(websiteOpportunityRuns.startedAt))
    .limit(limit);
}

/** The websites an administrator means by an id or an address ("example.com", "https://www.example.com/"). */
export async function websitesByIdOrDomain(value: string): Promise<{ id: string; domain: string }[]> {
  const text = value.trim().toLowerCase();
  if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(text)) return db.select({ id: websites.id, domain: websites.domain }).from(websites).where(eq(websites.id, text)).limit(1);
  const domain = text.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/[/?#].*$/, "");
  if (!/^[^\s/]+\.[^\s/]+$/.test(domain)) return [];
  return db.select({ id: websites.id, domain: websites.domain }).from(websites).where(inArray(websites.domain, [domain, `www.${domain}`])).orderBy(asc(websites.createdAt)).limit(10);
}

/** Hides or shows one. A test scan's finding stays hidden: its owner was never told about it, and it was made to be judged here. */
export async function adminSetSuppressed(id: string, suppressed: boolean): Promise<Row | null> {
  const [row] = await db
    .update(websiteOpportunities)
    .set({ suppressed, updatedAt: new Date() })
    .where(and(eq(websiteOpportunities.id, id), suppressed ? undefined : notLike(websiteOpportunities.signature, `${TEST_PREFIX}%`)))
    .returning();
  return row ?? null;
}

export async function adminMarkFixed(id: string): Promise<Row | null> {
  const now = new Date();
  const [row] = await db
    .update(websiteOpportunities)
    .set({ status: "fixed", fixedAt: now, updatedAt: now })
    .where(and(eq(websiteOpportunities.id, id), isNull(websiteOpportunities.fixedAt)))
    .returning();
  return row ?? null;
}

export async function opportunityById(id: string): Promise<Row | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await db.select().from(websiteOpportunities).where(eq(websiteOpportunities.id, id)).limit(1);
  return row ?? null;
}

/** One opportunity with its website's domain, for the administrators' email preview. */
export async function opportunityWithDomain(id: string): Promise<{ row: Row; domain: string } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [found] = await db
    .select({ row: websiteOpportunities, domain: websites.domain })
    .from(websiteOpportunities)
    .innerJoin(websites, eq(websites.id, websiteOpportunities.websiteId))
    .where(eq(websiteOpportunities.id, id))
    .limit(1);
  return found ?? null;
}
