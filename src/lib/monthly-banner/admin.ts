"use server";

import { desc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { queueJob } from "@/inngest/send";
import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { db } from "@/lib/db";
import { platformControls, websiteMonthlyBanners, websites } from "@/lib/db/schema";
import { lifecycleEmailsEnabled } from "@/lib/email/lifecycle";
import { renderLifecycleEmail } from "@/lib/email/lifecycle-copy";
import { sendEmail } from "@/lib/email/send";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { siteUrl } from "@/lib/site-url";
import type { ActionResult } from "@/lib/websites/actions";

import { monthlyBannerEvents, owedEmailEvents } from "./events";
import { monthOf } from "./rules";
import { monthlyCandidates, owedEmails, prepareBanner } from "./store";
import { MONTHLY_BANNER_CONTROL_KEY } from "./switch";
import { bannerImageToken } from "./token";

/**
 * Admin -> Monthly banners (docs/monthly-banner.md): the switch "Monthly banner and email", what this month did, a
 * preview of any website's banner, "Make this month's banners now" and "Send a test to me". Every change is in the
 * admin audit log. The test emails ONLY the administrator who presses it and saves nothing.
 */

export type MonthlyBannerAdminRow = {
  id: string;
  websiteId: string;
  domain: string;
  month: string;
  headline: string;
  wordsFrom: string;
  costCents: number;
  emailStatus: string | null;
  emailReason: string | null;
  createdAt: Date;
};

export type MonthlyBannersAdmin = {
  enabled: boolean;
  updatedBy: string | null;
  updatedAt: Date | null;
  emailsOn: boolean;
  month: string;
  /** Eligible websites still without this month's banner. */
  waiting: number;
  made: number;
  emails: { status: string; count: number }[];
  recent: MonthlyBannerAdminRow[];
  /** Websites for the preview and the test: id and address. */
  websites: { id: string; domain: string }[];
};

export async function getMonthlyBannersAdmin(): Promise<MonthlyBannersAdmin> {
  await requireAdmin();
  const month = monthOf(new Date());
  const [[control], emailsOn, waiting, [made], emails, recent, sites] = await Promise.all([
    db.select().from(platformControls).where(eq(platformControls.key, MONTHLY_BANNER_CONTROL_KEY)).limit(1),
    lifecycleEmailsEnabled(),
    monthlyCandidates(month),
    db.select({ n: sql<number>`count(*)::int` }).from(websiteMonthlyBanners).where(eq(websiteMonthlyBanners.month, month)),
    db
      .select({ status: sql<string>`coalesce(${websiteMonthlyBanners.emailStatus}, 'not sent')`, count: sql<number>`count(*)::int` })
      .from(websiteMonthlyBanners)
      .where(eq(websiteMonthlyBanners.month, month))
      .groupBy(sql`1`),
    db
      .select({
        id: websiteMonthlyBanners.id,
        websiteId: websiteMonthlyBanners.websiteId,
        domain: websites.domain,
        month: websiteMonthlyBanners.month,
        headline: websiteMonthlyBanners.headline,
        wordsFrom: websiteMonthlyBanners.wordsFrom,
        costCents: websiteMonthlyBanners.costCents,
        emailStatus: websiteMonthlyBanners.emailStatus,
        emailReason: websiteMonthlyBanners.emailReason,
        createdAt: websiteMonthlyBanners.createdAt,
      })
      .from(websiteMonthlyBanners)
      .innerJoin(websites, eq(websites.id, websiteMonthlyBanners.websiteId))
      .orderBy(desc(websiteMonthlyBanners.createdAt))
      .limit(40),
    db.select({ id: websites.id, domain: websites.domain }).from(websites).orderBy(websites.domain).limit(500),
  ]);
  return {
    enabled: control?.enabled ?? false,
    updatedBy: control?.updatedBy ?? null,
    updatedAt: control?.updatedAt ?? null,
    emailsOn,
    month,
    waiting: waiting.length,
    made: Number(made?.n ?? 0),
    emails: emails.map((row) => ({ status: row.status, count: Number(row.count) })),
    recent,
    websites: sites,
  };
}

/** Turns "Monthly banner and email" on or off. */
export async function setMonthlyBanner(enabled: boolean): Promise<ActionResult<{ enabled: boolean }>> {
  const admin = await requireAdmin();
  const now = new Date();
  const on = Boolean(enabled);
  await db.transaction(async (tx) => {
    await tx
      .insert(platformControls)
      .values({ key: MONTHLY_BANNER_CONTROL_KEY, enabled: on, updatedBy: admin.email, updatedAt: now })
      .onConflictDoUpdate({ target: platformControls.key, set: { enabled: on, updatedBy: admin.email, updatedAt: now } });
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "platform.control_changed",
        targetType: "platform_control",
        targetId: MONTHLY_BANNER_CONTROL_KEY,
        summary: on ? "Turned the monthly banner and email on" : "Turned the monthly banner and email off",
        detail: { key: MONTHLY_BANNER_CONTROL_KEY, enabled: on },
      },
      tx,
    );
  });
  revalidatePath("/admin/monthly-banners");
  return { ok: true, data: { enabled: on } };
}

/**
 * Queues this month's missing banners now (the same events as the 1st's run: a website already done is not made
 * again), and the emails still owed for banners made already (Admin -> Emails was off, or the email failed).
 */
export async function runMonthlyBannersNow(): Promise<ActionResult<{ queued: number; emails: number }>> {
  const admin = await requireAdmin();
  const enabled = await db.select({ enabled: platformControls.enabled }).from(platformControls).where(eq(platformControls.key, MONTHLY_BANNER_CONTROL_KEY)).limit(1);
  if (!enabled[0]?.enabled) return { ok: false, error: "Switch the monthly banner and email on first." };
  const month = monthOf(new Date());
  const [websiteIds, owed] = await Promise.all([monthlyCandidates(month), owedEmails(month)]);
  const events = [...monthlyBannerEvents(websiteIds, month), ...owedEmailEvents(owed, month)];
  if (events.length > 0) await queueJob(events);
  await recordAdminAction({
    actorEmail: admin.email,
    action: "monthly_banner.run_now",
    targetType: "platform_control",
    targetId: MONTHLY_BANNER_CONTROL_KEY,
    summary: `Queued this month's banners (${websiteIds.length} websites, ${owed.length} emails still owed)`,
    detail: { month, queued: websiteIds.length, emails: owed.length },
  });
  revalidatePath("/admin/monthly-banners");
  return { ok: true, data: { queued: websiteIds.length, emails: owed.length } };
}

/** This month's email for one website, sent to the administrator only, in the chosen language. Saves nothing. */
export async function sendMonthlyBannerTest(websiteId: string, language: string): Promise<ActionResult<{ to: string }>> {
  const admin = await requireAdmin();
  const locale: Locale = isLocale(language) ? language : "en";
  const site = /^[0-9a-f-]{36}$/i.test(websiteId) ? await db.query.websites.findFirst({ where: eq(websites.id, websiteId) }) : undefined;
  if (!site) return { ok: false, error: "No such website." };
  const prepared = await prepareBanner(site);
  if (!prepared.ok) return { ok: false, error: `This website would get no banner: ${prepared.reason === "no_name" ? "it has no name" : "no usable words were found"}.` };
  const token = bannerImageToken(`preview:${site.id}`);
  const picture = token ? `${siteUrl()}/api/monthly-banners/preview?site=${site.id}&size=wide&token=${encodeURIComponent(token)}` : null;
  const email = renderLifecycleEmail(
    { kind: "monthly_banner", websiteId: site.id, brandName: prepared.values.brandName, month: monthOf(new Date()), pictureUrl: picture },
    { locale, name: null, appUrl: siteUrl(), unsubscribeUrl: null },
  );
  const result = await sendEmail({ to: admin.email, subject: `[Test] ${email.subject}`, html: email.html, text: email.text });
  await recordAdminAction({
    actorEmail: admin.email,
    action: "monthly_banner.test_sent",
    targetType: "website",
    targetId: site.id,
    organizationId: site.organizationId,
    summary: `Sent a monthly banner test for ${site.domain} to themselves`,
    detail: { locale, ok: result.ok },
  });
  return result.ok ? { ok: true, data: { to: admin.email } } : { ok: false, error: `The email was not sent: ${result.error}` };
}
