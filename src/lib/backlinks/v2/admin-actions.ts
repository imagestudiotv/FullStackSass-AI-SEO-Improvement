"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { queueJob } from "@/inngest/send";
import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { getReviewArticle } from "@/lib/admin/network";
import { siteScope } from "@/lib/articles/link-guard";
import { verifyUrl } from "@/lib/articles/link-verify";
import { DEFAULT_PLACEMENT_CREDITS, PlacementError, placeManagedLink } from "@/lib/backlinks/managed";
import { db } from "@/lib/db";
import { articles, placements, websites } from "@/lib/db/schema";
import { checkTargetUrl } from "@/lib/websites/ownership";
import type { ActionResult } from "@/lib/websites/actions";

import { PROFILES_EVENT } from "./events";
import { paragraphOfLink } from "./placement";
import { profileSummary, refreshProfile } from "./profiles";
import { dismissReplacement, markReplaced } from "./replacements";
import { BLOCK_TEXT } from "./rules";
import { matchingV2Enabled, MAX_HOST_MONTHLY_CAP, readMatchingV2Settings, writeMatchingV2Settings } from "./settings";

/**
 * Backlink matching v2: the administrators' actions. Each checks admin access
 * on the server (requireAdmin) and is written to the audit log; placing a
 * link goes through the existing place-link path (lib/backlinks/managed.ts
 * placeManagedLink - the same reservation, rules, link-in-the-draft and audit
 * row as the review page's own "Place link").
 */

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * One click on a ranked candidate: places the suggested link - the suggested
 * target page, anchor words and paragraph, recomputed now from the saved
 * article (an open edit is saved first by the page, "Save and place link").
 * `replacementPlacementId`: the removed link this one replaces, when the page
 * was opened from the replacement queue - only that one is marked replaced.
 */
export async function placeSuggestedLink(input: {
  articleId: string;
  expectedVersion: number;
  beneficiaryWebsiteId: string;
  replacementPlacementId?: string | null;
}): Promise<ActionResult<{ reviewVersion: number }>> {
  const admin = await requireAdmin();
  if (!UUID.test(input.articleId) || !UUID.test(input.beneficiaryWebsiteId)) return { ok: false, error: "Not found" };
  if (input.replacementPlacementId && !UUID.test(input.replacementPlacementId)) return { ok: false, error: "Not found" };
  if (!(await matchingV2Enabled())) return { ok: false, error: "Backlink matching v2 is switched off" };

  const review = await getReviewArticle(input.articleId);
  if (!review) return { ok: false, error: "Article not found" };
  if (!review.matching) return { ok: false, error: "Backlink matching v2 is switched off" };
  const pick = review.matching.ranked.find((candidate) => candidate.websiteId === input.beneficiaryWebsiteId);
  if (!pick) return { ok: false, error: "That website is not a partner candidate for this article" };
  if (pick.blocks.length > 0) return { ok: false, error: BLOCK_TEXT[pick.blocks[0]] };
  if (!pick.suggestion) return { ok: false, error: BLOCK_TEXT.no_anchor };
  const suggestion = pick.suggestion;

  // The page is checked now, over the SSRF-safe layer, as the review page's Place link does.
  const [site] = await db.select({ url: websites.url, domain: websites.domain }).from(websites).where(eq(websites.id, input.beneficiaryWebsiteId)).limit(1);
  if (!site) return { ok: false, error: "Website not found" };
  const checked = checkTargetUrl(suggestion.targetUrl, site.domain);
  if (!checked.ok) return { ok: false, error: `The page must be a valid address on ${site.domain}` };
  const verdict = await verifyUrl(checked.url, siteScope(site));
  if (verdict.status !== "ok") return { ok: false, error: `That page could not be confirmed: ${verdict.reason}` };
  const targetUrl = verdict.finalUrl ?? checked.url;

  let placed: { placementId: string; reviewVersion: number };
  try {
    placed = await placeManagedLink({
      articleId: input.articleId,
      expectedVersion: input.expectedVersion,
      beneficiaryWebsiteId: input.beneficiaryWebsiteId,
      targetUrl,
      anchor: suggestion.anchor,
      credits: DEFAULT_PLACEMENT_CREDITS,
      reason: `Backlink matching v2: score ${pick.score}/100${pick.why.length ? ` - ${pick.why.slice(0, 3).join("; ")}` : ""}`.slice(0, 500),
      actorEmail: admin.email,
    });
  } catch (error) {
    if (error instanceof PlacementError) return { ok: false, error: error.message };
    throw error;
  }

  // Where it landed and why, on the placement (the paragraph read back from the saved text).
  const [article] = await db.select({ bodyHtml: articles.bodyHtml }).from(articles).where(eq(articles.id, input.articleId)).limit(1);
  await db
    .update(placements)
    .set({
      paragraphIndex: article?.bodyHtml ? (paragraphOfLink(article.bodyHtml, targetUrl) ?? suggestion.paragraphIndex) : suggestion.paragraphIndex,
      anchorKind: suggestion.anchorKind,
      matchScore: pick.score / 100,
      matchBreakdown: { parts: pick.parts, why: pick.why, version: 1 },
    })
    .where(eq(placements.id, placed.placementId));
  if (input.replacementPlacementId) {
    await markReplaced({
      newPlacementId: placed.placementId,
      replacementPlacementId: input.replacementPlacementId,
      beneficiaryWebsiteId: input.beneficiaryWebsiteId,
    });
  }

  revalidatePath("/admin/network");
  revalidatePath(`/admin/network/${input.articleId}`);
  return { ok: true, data: { reviewVersion: placed.reviewVersion } };
}

/** The switch and the monthly cap per host, with a reason for the audit log. */
export async function saveMatchingV2Settings(input: { enabled: boolean; cap: number; reason: string }): Promise<ActionResult<null>> {
  const admin = await requireAdmin();
  const reason = input.reason.trim();
  if (reason.length < 3) return { ok: false, error: "Give a short reason - it is kept in the audit log" };
  const cap = Math.trunc(Number(input.cap));
  if (!Number.isFinite(cap) || cap < 1 || cap > MAX_HOST_MONTHLY_CAP) return { ok: false, error: `The cap must be between 1 and ${MAX_HOST_MONTHLY_CAP}` };
  const before = await readMatchingV2Settings();
  /*
    Not on before any profile exists: every ranked candidate would be blocked
    "no profile" (automatic matching copes - lib/backlinks/v2/exchange.ts -
    but the review page would offer nothing).
  */
  if (input.enabled && !before.enabled && (await profileSummary()).total === 0) {
    return { ok: false, error: "No site profiles yet - click Recompute profiles, wait for it to finish, then turn the switch on" };
  }
  await db.transaction(async (tx) => {
    await writeMatchingV2Settings({ enabled: Boolean(input.enabled), cap, reason, actor: admin.email }, tx);
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "network.matching_settings_changed",
        targetType: "platform_control",
        targetId: "backlink_matching_v2",
        summary: `Backlink matching v2 ${input.enabled ? "on" : "off"}, monthly cap ${cap} links per host: ${reason}`,
        detail: { before: { enabled: before.enabled, cap: before.cap }, after: { enabled: Boolean(input.enabled), cap }, reason },
      },
      tx,
    );
  });
  revalidatePath("/admin/network/operations");
  revalidatePath("/admin/network");
  return { ok: true, data: null };
}

/**
 * Recomputes site profiles: one website now (a few reads), or every Partner
 * Network website in the background job.
 */
export async function recomputeProfiles(input: { websiteId?: string } = {}): Promise<ActionResult<{ queued: boolean }>> {
  const admin = await requireAdmin();
  if (input.websiteId !== undefined) {
    if (!UUID.test(input.websiteId)) return { ok: false, error: "Website not found" };
    const profile = await refreshProfile(input.websiteId);
    if (!profile) return { ok: false, error: "Website not found" };
    await recordAdminAction({
      actorEmail: admin.email,
      action: "network.profiles_recomputed",
      targetType: "website",
      targetId: input.websiteId,
      summary: `Recomputed one backlink site profile (${profile.eligible ? "eligible" : `not eligible: ${profile.reasons.join(", ")}`})`,
    });
    revalidatePath("/admin/network", "layout");
    return { ok: true, data: { queued: false } };
  }
  // One run per ten minutes, however often it is asked for.
  // Through the job outbox like every job (inngest/send.ts): an Inngest outage, or a
  // preview without its key, delays the run instead of crashing the page (seen 14 Dec 2026).
  await queueJob({ id: `v2-profiles:${Math.floor(Date.now() / 600_000)}`, name: PROFILES_EVENT, data: {} });
  await recordAdminAction({
    actorEmail: admin.email,
    action: "network.profiles_recomputed",
    targetType: "platform_control",
    targetId: "backlink_matching_v2",
    summary: "Asked for every backlink site profile to be recomputed",
  });
  revalidatePath("/admin/network/operations");
  return { ok: true, data: { queued: true } };
}

/** Drops a queued replacement (the team decided no replacement is needed). */
export async function dismissReplacementAction(input: { placementId: string; reason: string }): Promise<ActionResult<null>> {
  const admin = await requireAdmin();
  const reason = input.reason.trim();
  if (reason.length < 3) return { ok: false, error: "Say why no replacement is needed." };
  if (!UUID.test(input.placementId)) return { ok: false, error: "Link not found." };
  if (!(await dismissReplacement(input.placementId))) return { ok: false, error: "That replacement is no longer open." };
  await recordAdminAction({
    actorEmail: admin.email,
    action: "network.replacement_dismissed",
    targetType: "placement",
    targetId: input.placementId,
    summary: `Dismissed a queued replacement link: ${reason}`,
    detail: { reason },
  });
  revalidatePath("/admin/network");
  return { ok: true, data: null };
}
