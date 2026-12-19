import "server-only";

import { ACCOUNT_AUDIT_MAX_PAGES } from "@/lib/audit/limits";
import { formatPrice, listPlans } from "@/lib/billing";
import { MESSAGES_PER_DAY } from "@/lib/club/config";
import { actingProfile } from "@/lib/club/ownership";
import { formatEuro, PRO_MONTHLY_CREDITS, PRO_PATH } from "@/lib/club/pay-config";
import { allPayMethods, onSale } from "@/lib/club/pay-prices";
import { proState } from "@/lib/club/pro";
import { proPrices } from "@/lib/club/shell-rules";
import { maxPromptsForTier } from "@/lib/geo/shared";
import type { Locale } from "@/lib/i18n/config";
import { format, formatDate, formatNumber } from "@/lib/i18n/format";
import { BENEFIT_KEYS, PRO_BENEFITS_COPY, type BenefitKey } from "@/lib/i18n/pro-benefits";
import { impactEnabled } from "@/lib/impact/switch";
import { GRANT_TIER } from "@/lib/plans/grant-rules";
import { IDEAS_PER_DAY } from "@/lib/video/formats";

import { REWARDS } from "./config";
import { pointsSummary, type PointsSummary } from "./summary";

/** What the "What Pro gives" popup shows, in words already: it crosses to the browser (components/points/pro-benefits.tsx). */
export type ProBenefitsView = {
  lines: { key: BenefitKey; title: string; text: string }[];
  business: { month: string; orYear: string; points: string[]; state: "active" | "open" | "soon"; href: string };
  /** Null when no Grow plan is on sale: then there is nothing true to say about its price. */
  grow: {
    name: string;
    price: string;
    /** "paid": a website of the account has a plan or its trial; "running": a free period is on. */
    state: "open" | "paid" | "running";
    note: string | null;
    free: string;
    href: string;
  } | null;
};

/** The website the plan step opens for: the first one without a plan. */
function growHref(summary: PointsSummary | null): string {
  const site = summary?.websites.find((entry) => entry.block === null) ?? summary?.websites[0];
  return site ? `/onboarding/plan?site=${encodeURIComponent(site.id)}&plan=${GRANT_TIER}` : "/onboarding/website";
}

/**
 * The popup's facts for one member. Every number and price comes from where
 * the product reads it: Grow's from its live plan row, so the popup follows a
 * change of price by itself.
 */
export async function proBenefits(userId: string, locale: Locale, now: Date = new Date()): Promise<ProBenefitsView> {
  const copy = PRO_BENEFITS_COPY[locale];
  const [plans, impact, profile, summary] = await Promise.all([listPlans(), impactEnabled(), actingProfile(userId, null), pointsSummary(userId, now)]);
  const plan = plans.find((row) => row.tier === GRANT_TIER && row.interval === "month") ?? null;
  const pro = profile ? await proState(profile.id) : null;
  const methods = allPayMethods();
  const prices = proPrices();
  const number = (value: number) => formatNumber(value, locale);
  const values = {
    articles: number(plan?.articleLimit ?? 0),
    posts: number(plan?.socialPostLimit ?? 0),
    ideas: number(IDEAS_PER_DAY),
    prompts: number(maxPromptsForTier(GRANT_TIER)),
    pages: number(ACCOUNT_AUDIT_MAX_PAGES),
  };
  const shown = BENEFIT_KEYS.filter((key) => {
    if (key === "impact") return impact;
    if (key === "articles") return (plan?.articleLimit ?? 0) > 0;
    if (key === "posts") return (plan?.socialPostLimit ?? 0) > 0;
    return true;
  });
  const running = summary?.websites.find((site) => site.block === "running" && site.endsAt) ?? null;
  const open = !summary || summary.websites.length === 0 || summary.websites.some((site) => site.block === null);
  const state = running ? "running" : open ? "open" : "paid";
  return {
    lines: shown.map((key) => ({ key, title: format(copy.lines[key].title, values), text: copy.lines[key].text })),
    business: {
      month: formatEuro(prices.monthCents, locale),
      orYear: format(copy.business.orYear, { price: formatEuro(prices.yearCents, locale) }),
      points: copy.business.points.map((line) => format(line, { messages: MESSAGES_PER_DAY.paid, credits: PRO_MONTHLY_CREDITS })),
      state: pro?.pro ? "active" : onSale(methods.pro_month) || onSale(methods.pro_year) ? "open" : "soon",
      href: PRO_PATH,
    },
    grow: plan && {
      name: plan.name,
      price: formatPrice(plan.priceCents, plan.currency),
      state,
      note: running?.endsAt
        ? format(copy.grow.running, { domain: running.domain, date: formatDate(new Date(running.endsAt), locale, { day: "numeric", month: "long", timeZone: "UTC" }) })
        : state === "paid"
          ? copy.grow.paid
          : null,
      free: format(copy.grow.freeBody, { week: number(REWARDS[0].points), month: number(REWARDS[1].points) }),
      href: state === "open" || state === "running" ? growHref(summary) : "/billing",
    },
  };
}
