import { and, desc, eq, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";

import { requireSession } from "@/lib/auth-guard";
import { DESCRIPTION_MAX, MESSAGES_PER_DAY, NAME_MAX, PAID_STATUSES } from "@/lib/club/config";
import { proState } from "@/lib/club/pro";
import { ensureClubProfileForWebsite, shortDescription } from "@/lib/club/profiles";
import { db } from "@/lib/db";
import { clubProfileContacts, clubProfiles, plans, subscriptions, websites } from "@/lib/db/schema";
import { getAppMessages } from "@/lib/i18n/app-locale";
import { networkFunnelCopy } from "@/lib/i18n/network-funnel";
import { getOnboardingState } from "@/lib/onboarding/steps";
import { requireOrg } from "@/lib/tenant";
import { previewWebsite, type WebsitePreview } from "@/lib/websites/preview";

import { ReviewForm } from "./review-form";

export const metadata = { title: "Review your profile" };

export const dynamic = "force-dynamic";

/** How long the review waits for a fresh look at the homepage before showing what it has. */
const PREVIEW_WAIT_MS = 6000;

/**
 * The Network funnel's last step (client's design, 2026-12-08,
 * repget-funnel-business-pro-preview.html): "Review your profile" for this
 * workspace's website. Shown after choosing Free; after a paid checkout the
 * dashboard's "Your Network profile" card leads here.
 *
 * The profile exists already, or is made now (the same function the
 * analysis uses: lib/club/profiles.ts ensureClubProfileForWebsite) and is
 * public from the start - the client wants no approval wait. What the
 * analysis has not filled yet (picture, cover, description) is read from the
 * homepage, as the website step's preview does.
 */
export default async function NetworkProfileReviewPage({ searchParams }: PageProps<"/onboarding/profile">) {
  const session = await requireSession();
  const { locale } = await getAppMessages(session.user.id);
  const { orgId } = await requireOrg();
  const params = await searchParams;
  const siteParam = typeof params.site === "string" ? params.site : undefined;
  const state = await getOnboardingState(orgId, siteParam);
  if (!state.websiteId) redirect("/onboarding/website?source=network");
  const websiteId = state.websiteId;

  const [site] = await db
    .select({ url: websites.url, domain: websites.domain, description: websites.description, industry: websites.industry, status: websites.status })
    .from(websites)
    .where(and(eq(websites.id, websiteId), eq(websites.organizationId, orgId)))
    .limit(1);
  if (!site) redirect("/dashboard");

  const ensured = await ensureClubProfileForWebsite(websiteId, "onboarding").catch((error) => {
    console.error("[network-review] profile not created", error);
    return null;
  });
  // A website the Network does not list (a test name, no real domain): nothing to review.
  if (!ensured) redirect(`/dashboard?site=${encodeURIComponent(websiteId)}`);

  const [profile] = await db
    .select({
      id: clubProfiles.id,
      businessName: clubProfiles.businessName,
      handle: clubProfiles.handle,
      websiteUrl: clubProfiles.websiteUrl,
      category: clubProfiles.category,
      description: clubProfiles.description,
      logoUrl: clubProfiles.logoUrl,
      coverUrl: clubProfiles.coverUrl,
      email: clubProfileContacts.email,
    })
    .from(clubProfiles)
    .leftJoin(clubProfileContacts, eq(clubProfileContacts.profileId, clubProfiles.id))
    .where(eq(clubProfiles.id, ensured.id))
    .limit(1);
  if (!profile) redirect(`/dashboard?site=${encodeURIComponent(websiteId)}`);

  const [business, [paidPlan]] = await Promise.all([
    proState(profile.id).then((state) => state.pro),
    db
      .select({ name: plans.name })
      .from(subscriptions)
      .innerJoin(plans, eq(plans.id, subscriptions.planId))
      .where(and(eq(subscriptions.websiteId, websiteId), inArray(subscriptions.status, [...PAID_STATUSES])))
      .orderBy(desc(subscriptions.createdAt))
      .limit(1),
  ]);

  // What the analysis has not stored yet, from a fresh look at the homepage (bounded: never holds the page).
  let preview: WebsitePreview | null = null;
  if (!profile.logoUrl || !profile.coverUrl || !profile.description) {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), PREVIEW_WAIT_MS));
    const result = await Promise.race([previewWebsite(site.url).catch(() => null), timeout]);
    preview = result && result.ok ? result.data : null;
  }

  const logoUrl = profile.logoUrl ?? preview?.faviconUrl ?? null;
  const copy = networkFunnelCopy(locale);

  return (
    <ReviewForm
      copy={copy.review}
      profileId={profile.id}
      initial={{
        businessName: profile.businessName,
        handle: profile.handle,
        websiteUrl: profile.websiteUrl ?? site.url,
        category: profile.category ?? site.industry ?? "",
        description: profile.description ?? shortDescription(site.description) ?? shortDescription(preview?.description) ?? "",
        email: profile.email ?? "",
      }}
      logoUrl={logoUrl}
      coverUrl={profile.coverUrl ? null : (preview?.coverUrl ?? null)}
      logoFromSite={!profile.logoUrl || !profile.logoUrl.includes(`/network/${profile.id}/`)}
      retrieved={site.status === "ready" || site.status === "researching"}
      business={business}
      planName={paidPlan?.name ?? "Free"}
      messages={business ? MESSAGES_PER_DAY.paid : MESSAGES_PER_DAY.free}
      backHref={`/onboarding/plan?site=${encodeURIComponent(websiteId)}&source=network`}
      maxDescription={DESCRIPTION_MAX}
      maxName={NAME_MAX}
    />
  );
}
