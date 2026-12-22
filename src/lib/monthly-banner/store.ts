import "server-only";

import { and, desc, eq, sql, type SQL } from "drizzle-orm";
import sharp from "sharp";

import { graphicLogoUrl } from "@/lib/articles/blocks/context";
import { readBannerCustom } from "@/lib/articles/blocks/banner-html";
import { normalHex } from "@/lib/articles/blocks/look";
import { lookReaders } from "@/lib/brand/read-site-look";
import type { SiteLook } from "@/lib/brand/site-look";
import { siteLookFor, type LookSite } from "@/lib/brand/site-look-store";
import { db } from "@/lib/db";
import { pages, websiteMonthlyBanners, websites } from "@/lib/db/schema";
import { sendLifecycleEmail, type LifecycleOutcome } from "@/lib/email/lifecycle";
import { isScannableWebsite, ownWebsiteSql } from "@/lib/opportunities/own-website";
import { outerColumn, planSql } from "@/lib/opportunities/service";
import { siteUrl } from "@/lib/site-url";

import type { MonthlyBannerLook } from "./image";
import { monthlyEligibility, type MonthlyPlan, type MonthlyVerdict } from "./rules";
import { monthlyBannerEnabled } from "./switch";
import { bannerImageToken } from "./token";
import { bannerWords, readHomepage, type HomepageWords, type WordsSource } from "./words";

/**
 * The monthly banner, made and emailed (docs/monthly-banner.md). For one website and one month:
 *  1. the rules again (rules.ts: an active plan, Free only with a confirmed account, a website of its own, none this
 *     month yet);
 *  2. the words (words.ts): the customer's banner words, else the homepage read now (plain request, no model call),
 *     else the analysis; none, no banner;
 *  3. the look: the colour the customer set, else the website's brand colour, else the one read from the website
 *     (lib/brand/site-look-store.ts, kept for 30 days and shared with the article banners); the logo the article
 *     graphic would use, checked (a picture that decodes, at least 16 pixels) and kept on the row, fitted;
 *  4. one row, inserted with ON CONFLICT DO NOTHING on (website, month): never two for the same month, whoever runs;
 *  5. the email, through the lifecycle emails (kind monthly_banner: tips, so it respects each person's choice and
 *     carries the unsubscribe link; Admin -> Emails must be on), once per website and month.
 *
 * COST: nothing. No model call, no paid picture, no screenshot: cost_cents is 0 on every row, and there is nothing to
 * add to the spending records. The homepage and the logo are read with the same plain, size- and time-limited
 * requests the article banners use.
 */

const DEADLINE_MS = 30_000;
/** The logo kept on the row: fitted inside this box (twice the drawn size, for sharp edges), at most this many bytes. */
const LOGO_BOX = { width: 560, height: 136 };
const LOGO_MAX_BYTES = 400_000;

export type BannerValues = {
  brandName: string;
  headline: string;
  line: string | null;
  domain: string;
  color: string | null;
  logo: { png: Buffer; width: number; height: number; tone: string | null } | null;
  wordsFrom: WordsSource;
};

export type SourceDeps = {
  /** The homepage's words as read now; the real reader by default. */
  homepage?: (url: string) => Promise<HomepageWords | null>;
  look?: (site: LookSite) => Promise<SiteLook | null>;
  logoUrl?: (websiteId: string, site: { domain: string; url: string; brandName: string | null }) => Promise<string | null>;
  fetchImage?: (url: string) => Promise<Buffer | null>;
};

type SiteRow = typeof websites.$inferSelect;

const bareDomain = (domain: string) => domain.trim().toLowerCase().replace(/^www\./, "");

async function readHomepageNow(url: string): Promise<HomepageWords | null> {
  const page = await lookReaders(AbortSignal.timeout(DEADLINE_MS)).page(url);
  return page ? readHomepage(page.html) : null;
}

/** The homepage as last crawled (Website Health), for when it cannot be read now. */
async function crawledHomepage(websiteId: string): Promise<HomepageWords | null> {
  const rows = await db
    .select({ url: pages.url, title: pages.title, h1: pages.h1, description: pages.metaDescription })
    .from(pages)
    .where(and(eq(pages.websiteId, websiteId), sql`${pages.url} ~ '^https?://[^/]+/?$'`))
    .limit(3);
  const row = rows.find((item) => item.title || item.h1 || item.description);
  return row ? { h1: row.h1, title: row.title, description: row.description } : null;
}

async function downloadImage(url: string): Promise<Buffer | null> {
  return lookReaders(AbortSignal.timeout(DEADLINE_MS)).image(url);
}

/** The logo checked and fitted, as a PNG; null when it cannot be fetched, does not decode or is too small. */
export async function fittedLogo(data: Buffer | null): Promise<{ png: Buffer; width: number; height: number } | null> {
  if (!data || data.length === 0) return null;
  try {
    const image = sharp(data, { limitInputPixels: 40_000_000, failOn: "error" });
    const meta = await image.metadata();
    if (!meta.width || !meta.height || meta.width < 16 || meta.height < 16) return null;
    const { data: png, info } = await image.resize(LOGO_BOX.width, LOGO_BOX.height, { fit: "inside", withoutEnlargement: true }).png().toBuffer({ resolveWithObject: true });
    return png.length <= LOGO_MAX_BYTES ? { png, width: info.width, height: info.height } : null;
  } catch {
    return null;
  }
}

/** What this month's banner of a website would be, read now; why not, when there is none. Makes nothing. */
export async function prepareBanner(site: SiteRow, deps: SourceDeps = {}): Promise<{ ok: true; values: BannerValues } | { ok: false; reason: string }> {
  const custom = readBannerCustom(site.articleBanner);
  const homepage = (await (deps.homepage ?? readHomepageNow)(site.url).catch(() => null)) ?? (await crawledHomepage(site.id).catch(() => null));
  const words = bannerWords({
    brandName: site.brandName,
    custom: { headline: custom.headerHeadline, line: custom.headerLine },
    homepage,
    analysis: { description: site.description, language: site.language },
  });
  if (!words.ok) return { ok: false, reason: words.reason };

  const look = await (deps.look ?? siteLookFor)({ id: site.id, url: site.url, domain: site.domain, brandName: site.brandName }).catch(() => null);
  const color = custom.color ?? normalHex(site.brandColor) ?? normalHex(look?.color) ?? null;
  const logoUrl = (await (deps.logoUrl ?? graphicLogoUrl)(site.id, { domain: site.domain, url: site.url, brandName: site.brandName }).catch(() => null)) ?? look?.logo?.url ?? null;
  const fitted = logoUrl && /^https:\/\//i.test(logoUrl) ? await fittedLogo(await (deps.fetchImage ?? downloadImage)(logoUrl).catch(() => null)) : null;
  const tone = fitted && look?.logo && look.logo.url === logoUrl ? look.logo.tone : null;

  return {
    ok: true,
    values: {
      brandName: words.brandName,
      headline: words.headline,
      line: words.line,
      domain: bareDomain(site.domain),
      color,
      logo: fitted ? { ...fitted, tone } : null,
      wordsFrom: words.from,
    },
  };
}

/* ------------------------------------------------------------ who gets one */

export type MonthlyFacts = {
  websiteId: string;
  organizationId: string;
  domain: string;
  plan: MonthlyPlan;
  ownerConfirmed: boolean;
  hasThisMonth: boolean;
};

/**
 * The websites' facts for the rules, in SQL. `onlyEligible`: the month's candidates only (an active plan, Free with a
 * confirmed account, a website of its own, none this month yet). A column inside a subquery goes through outerColumn
 * (lib/opportunities/service.ts), or drizzle drops its table's name.
 */
function factsQuery(month: string, where: { websiteId?: string; onlyEligible?: boolean; limit?: number }) {
  const id = outerColumn(websites.id);
  const org = sql`${websites.organizationId}`; // what outerColumn does; its type takes websites.id only
  const facts = db
    .select({
      websiteId: websites.id,
      organizationId: websites.organizationId,
      domain: websites.domain,
      createdAt: websites.createdAt,
      plan: planSql(websites.id).as("plan"),
      ownerConfirmed: sql<boolean>`exists (select 1 from member m join "user" u on u.id = m.user_id where m.organization_id = ${org} and u.email_verified)`.as("owner_confirmed"),
      hasThisMonth: sql<boolean>`exists (select 1 from website_monthly_banners b where b.website_id = ${id} and b.month = ${month})`.as("has_this_month"),
      ownWebsite: ownWebsiteSql(websites.domain).as("own_website"),
    })
    .from(websites)
    .where(where.websiteId ? eq(websites.id, where.websiteId) : undefined)
    .as("facts");
  const conditions: SQL[] = where.onlyEligible
    ? [sql`${facts.plan} <> 'none'`, sql`(${facts.plan} <> 'free' or ${facts.ownerConfirmed})`, sql`${facts.ownWebsite}`, sql`not ${facts.hasThisMonth}`]
    : [];
  return db
    .select()
    .from(facts)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(facts.createdAt)
    .limit(where.limit ?? 5_000);
}

const toFacts = (row: { websiteId: string; organizationId: string; domain: string; plan: string; ownerConfirmed: boolean; hasThisMonth: boolean }): MonthlyFacts => ({
  websiteId: row.websiteId,
  organizationId: row.organizationId,
  domain: row.domain,
  plan: (["paid", "trial", "free"].includes(row.plan) ? row.plan : "none") as MonthlyPlan,
  ownerConfirmed: Boolean(row.ownerConfirmed),
  hasThisMonth: Boolean(row.hasThisMonth),
});

const verdictOf = (facts: MonthlyFacts): MonthlyVerdict => monthlyEligibility({ ...facts, ownWebsite: isScannableWebsite(facts.domain) });

/** This month's websites: every eligible one without its banner yet, the oldest first. */
export async function monthlyCandidates(month: string): Promise<string[]> {
  const rows = (await factsQuery(month, { onlyEligible: true })).map(toFacts);
  return rows.filter((row) => verdictOf(row).eligible).map((row) => row.websiteId);
}

/* ------------------------------------------------------------- making one */

export type MakeOutcome =
  | { status: "made"; bannerId: string }
  | { status: "exists"; bannerId: string }
  | { status: "skipped"; reason: string };

/** One website's banner for one month: the rules again, the words and look, one row. Never two for a month. */
export async function makeMonthlyBanner(websiteId: string, month: string, deps: SourceDeps = {}): Promise<MakeOutcome> {
  if (!(await monthlyBannerEnabled())) return { status: "skipped", reason: "switched_off" };
  const existing = await bannerFor(websiteId, month);
  if (existing) return { status: "exists", bannerId: existing.id };
  const [row] = await factsQuery(month, { websiteId });
  if (!row) return { status: "skipped", reason: "no_website" };
  const verdict = verdictOf(toFacts(row));
  if (!verdict.eligible) return { status: "skipped", reason: verdict.reason };
  const site = await db.query.websites.findFirst({ where: eq(websites.id, websiteId) });
  if (!site) return { status: "skipped", reason: "no_website" };

  const prepared = await prepareBanner(site, deps);
  if (!prepared.ok) return { status: "skipped", reason: prepared.reason };
  const { values } = prepared;
  const [inserted] = await db
    .insert(websiteMonthlyBanners)
    .values({
      websiteId,
      organizationId: site.organizationId,
      month,
      brandName: values.brandName,
      headline: values.headline,
      line: values.line,
      domain: values.domain,
      color: values.color,
      logoPng: values.logo?.png ?? null,
      logoWidth: values.logo?.width ?? null,
      logoHeight: values.logo?.height ?? null,
      logoTone: values.logo?.tone ?? null,
      wordsFrom: values.wordsFrom,
      costCents: 0,
    })
    .onConflictDoNothing({ target: [websiteMonthlyBanners.websiteId, websiteMonthlyBanners.month] })
    .returning({ id: websiteMonthlyBanners.id });
  if (inserted) return { status: "made", bannerId: inserted.id };
  const raced = await bannerFor(websiteId, month);
  return raced ? { status: "exists", bannerId: raced.id } : { status: "skipped", reason: "not_saved" };
}

/* ------------------------------------------------------------------ reading */

export type BannerRow = typeof websiteMonthlyBanners.$inferSelect;

export async function bannerFor(websiteId: string, month: string): Promise<BannerRow | null> {
  const [row] = await db
    .select()
    .from(websiteMonthlyBanners)
    .where(and(eq(websiteMonthlyBanners.websiteId, websiteId), eq(websiteMonthlyBanners.month, month)))
    .limit(1);
  return row ?? null;
}

export async function bannerById(id: string): Promise<BannerRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await db.select().from(websiteMonthlyBanners).where(eq(websiteMonthlyBanners.id, id)).limit(1);
  return row ?? null;
}

/** A website's banners, the newest month first (the banner page). */
export async function bannersForWebsite(websiteId: string, limit = 24): Promise<{ id: string; month: string; brandName: string }[]> {
  return db
    .select({ id: websiteMonthlyBanners.id, month: websiteMonthlyBanners.month, brandName: websiteMonthlyBanners.brandName })
    .from(websiteMonthlyBanners)
    .where(eq(websiteMonthlyBanners.websiteId, websiteId))
    .orderBy(desc(websiteMonthlyBanners.month))
    .limit(limit);
}

/** What the picture is drawn with, from a row or from prepared values. */
export function lookOf(source: BannerRow | BannerValues): MonthlyBannerLook {
  if ("logoPng" in source) {
    return {
      brandName: source.brandName,
      headline: source.headline,
      line: source.line,
      domain: source.domain,
      color: source.color,
      logo: source.logoPng && source.logoWidth && source.logoHeight ? { png: Buffer.from(source.logoPng), width: source.logoWidth, height: source.logoHeight, tone: source.logoTone } : null,
    };
  }
  return { brandName: source.brandName, headline: source.headline, line: source.line, domain: source.domain, color: source.color, logo: source.logo };
}

/** The address of a banner's picture: signed for an email (no session there), plain for the signed-in page. */
export function bannerImagePath(bannerId: string, size: "wide" | "square", options: { download?: boolean; signed?: boolean } = {}): string | null {
  const params = new URLSearchParams({ size });
  if (options.download) params.set("download", "1");
  if (options.signed) {
    const token = bannerImageToken(bannerId);
    if (!token) return null;
    params.set("token", token);
  }
  return `/api/monthly-banners/${bannerId}?${params.toString()}`;
}

/* -------------------------------------------------------------- the email */

/** An email outcome that may be tried again: none yet, a failure, or skipped while Admin -> Emails was off. */
export const emailDue = (row: Pick<BannerRow, "emailStatus" | "emailReason">) =>
  row.emailStatus === null || row.emailStatus === "failed" || (row.emailStatus === "skipped" && row.emailReason === "disabled");

/** This month's banners whose email is still owed (emailDue), for "Make this month's banners now". */
export async function owedEmails(month: string): Promise<string[]> {
  const rows = await db
    .select({ websiteId: websiteMonthlyBanners.websiteId })
    .from(websiteMonthlyBanners)
    .where(
      and(
        eq(websiteMonthlyBanners.month, month),
        sql`(${websiteMonthlyBanners.emailStatus} is null or ${websiteMonthlyBanners.emailStatus} = 'failed' or (${websiteMonthlyBanners.emailStatus} = 'skipped' and ${websiteMonthlyBanners.emailReason} = 'disabled'))`,
      ),
    );
  return rows.map((row) => row.websiteId);
}

/**
 * The banner's email to the website's owner (lifecycle kind monthly_banner): once per website and month (the dedupe
 * key), in their language, with the picture and the button to the banner page. The outcome is kept on the row.
 */
export async function emailMonthlyBanner(bannerId: string): Promise<LifecycleOutcome | { status: "skipped"; reason: string }> {
  const row = await bannerById(bannerId);
  if (!row) return { status: "skipped", reason: "no_banner" };
  if (!emailDue(row)) return { status: "skipped", reason: "already_handled" };
  const picture = bannerImagePath(row.id, "wide", { signed: true });
  const outcome = await sendLifecycleEmail({
    organizationId: row.organizationId,
    kind: "monthly_banner",
    dedupeKey: `${row.websiteId}:${row.month}`,
    build: () => ({ kind: "monthly_banner", websiteId: row.websiteId, brandName: row.brandName, month: row.month, pictureUrl: picture ? `${siteUrl()}${picture}` : null }),
  });
  const now = new Date();
  await db
    .update(websiteMonthlyBanners)
    .set({
      emailStatus: outcome.status,
      emailReason: outcome.status === "skipped" || outcome.status === "failed" ? outcome.reason.slice(0, 300) : null,
      emailedAt: outcome.status === "sent" ? now : row.emailedAt,
      updatedAt: now,
    })
    .where(eq(websiteMonthlyBanners.id, row.id));
  return outcome;
}
