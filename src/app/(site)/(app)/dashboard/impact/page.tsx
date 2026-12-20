import type { Metadata } from "next";

import { ImpactHome } from "@/components/impact/manage/home";
import { requireSession } from "@/lib/auth-guard";
import { resolveAppLocale } from "@/lib/i18n/app-locale";
import { IMPACT_COPY } from "@/lib/i18n/impact";
import { MANAGE_COPY } from "@/lib/i18n/impact-manage";
import { impactAllowance, PROJECTS_PER_TIER } from "@/lib/impact/limits";
import { listManageCards } from "@/lib/impact/manage";
import { requireImpact } from "@/lib/impact/switch";
import { STARTER_TIER } from "@/lib/plans/features";
import { requireOrg } from "@/lib/tenant";

export const metadata: Metadata = { title: "RepGet Impact" };
export const dynamic = "force-dynamic";

const PLANS = [
  { name: "Starter", projects: PROJECTS_PER_TIER[STARTER_TIER] },
  { name: "Grow", projects: PROJECTS_PER_TIER.grow },
  { name: "Scale", projects: PROJECTS_PER_TIER.scale },
];

/** The workspace's Impact projects (docs/impact.md, "The dashboard"); a workspace without a paid plan sees what Impact is. */
export default async function ImpactHomePage() {
  await requireImpact();
  const session = await requireSession();
  const { orgId } = await requireOrg();
  const [locale, allowance, projects] = await Promise.all([resolveAppLocale(session.user.id), impactAllowance(orgId), listManageCards(orgId)]);
  return <ImpactHome projects={projects} limit={allowance.limit} used={allowance.used} plans={PLANS} copy={IMPACT_COPY[locale]} own={MANAGE_COPY[locale]} locale={locale} />;
}
