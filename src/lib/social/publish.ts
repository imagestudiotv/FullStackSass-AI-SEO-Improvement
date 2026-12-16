import "server-only";

import { and, eq, gt, lt } from "drizzle-orm";

import { refundSpend, spendCredits } from "@/lib/credits/spend";
import { db } from "@/lib/db";
import { socialAccounts, socialSuggestions, socialTeams, websites } from "@/lib/db/schema";
import { isFreePlanWebsite, takeFreePlanPost } from "@/lib/plans/free-plan-server";

import { autoPostAllowed, socialAccess } from "./accounts";
import { createPost, findPostByReference, getPost, isBundleConfigured, uploadFromUrl, type BundlePost } from "./bundle";
import { pinAltText } from "./capabilities";
import { deliver, type Delivery } from "./deliver";
import { readSocialFormatSwitches } from "./format-switches";
import { PLATFORMS, type SocialPlatform } from "./platforms";
import { countsAsRefusal, mayBeLive, pausesAccount, refusalKind, type RefusalDetail } from "./refusal";
import { notePublished, noteRefusal } from "./streak";
import { freshenArticleLinks } from "@/lib/publishing/live-address";

async function withLiveLinks<T extends { id: string; websiteId: string; body: string; link: string | null }>(row: T, now: Date): Promise<T> {
  try {
    const fresh = await freshenArticleLinks(row.websiteId, { body: row.body, link: row.link });
    if (!fresh.changed) return row;
    await db.update(socialSuggestions).set({ body: fresh.body, link: fresh.link, updatedAt: now }).where(eq(socialSuggestions.id, row.id));
    return { ...row, body: fresh.body, link: fresh.link };
  } catch {
    return row;
  }
}

/**
 * Publishing the customer's own posts through bundle.social (client,
 * 2026-10-27: "RepGet posts the customer's own posts automatically").
 *
 * A scheduled post is published at its time unless the customer skipped or
 * edited it into a one-click post first: the status is checked under a row
 * lock, so publishing, "Post now" and a retry publish it once. Its credit
 * (1, Admin -> Credits "social_post") is charged as it is handed to
 * bundle.social, keyed by the suggestion, and given back if the platform
 * refuses it. A Free website's post costs no credit: it takes one of the
 * month's FREE_PLAN.socialPostsPerMonth instead, and a refused post is not
 * counted.
 *
 * A REFUSAL OF THE ACCOUNT PAUSES ITS AUTOMATIC POSTING (the anti-ban rule):
 * a platform that refused it - spam filter, expired login, suspended account -
 * would refuse the next post too, and every further try makes a ban more
 * likely. A refusal of the post itself (a duplicate, a picture it does not
 * take) fails that post only (2026-12-16, refusal.ts). The reason stays in social_accounts for administrators; the
 * customer sees only that the post is ready to post by hand, as are the
 * account's other waiting posts. What starts it again, and when: pause.ts.
 */

export type PublishOutcome = "posting" | "posted" | "skipped" | "failed" | "no_credits" | "free_posts_used";

const spendKey = (id: string) => `social:${id}`;

/** A Free website's post refused because the month's are used: the stored error, shown in the reader's language. */
export const FREE_POSTS_USED = "free_posts_used";

/** A post its network was cut off from before it answered: it may be live. The stored error, shown in the reader's language. */
export const UNCONFIRMED = "unconfirmed";

function shortReason(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, 300);
}

async function pause(websiteId: string, platform: string, reason: string, now: Date) {
  await db
    .update(socialAccounts)
    .set({ pausedAt: now, pausedReason: shortReason(reason), updatedAt: now })
    .where(and(eq(socialAccounts.websiteId, websiteId), eq(socialAccounts.platform, platform)));
  // Its other waiting posts are the customer's to post: the page must not promise a time RepGet will not keep.
  await db
    .update(socialSuggestions)
    .set({ status: "new", scheduledFor: null, updatedAt: now })
    .where(and(eq(socialSuggestions.websiteId, websiteId), eq(socialSuggestions.platform, platform), eq(socialSuggestions.status, "scheduled")));
}

async function fail(id: string, reason: string, now: Date) {
  await refundSpend(spendKey(id));
  await db
    .update(socialSuggestions)
    .set({ status: "failed", error: shortReason(reason), updatedAt: now })
    .where(eq(socialSuggestions.id, id));
}

/** A refusal by the platform: the account is paused when it is about the account (refusal.ts), or is the third in a row nobody can read (streak.ts). */
async function refused(id: string, websiteId: string, platform: string, reason: string, detail: RefusalDetail, now: Date) {
  if (pausesAccount(refusalKind(reason, detail))) await pause(websiteId, platform, reason, now);
  await fail(id, reason, now);
  if (countsAsRefusal(reason, detail)) await noteRefusal(websiteId, platform, reason, now);
}

/**
 * Hands a scheduled post to bundle.social. "posting" means it was handed over
 * (or may have been) and checkPublished follows it; anything else is final.
 * A post an earlier run left in "posting" is followed too, and never sent
 * again: checkPublished looks it up by its reference key.
 */
export async function publishSuggestion(id: string, now: Date = new Date()): Promise<PublishOutcome> {
  const [peek] = await db.select({ websiteId: socialSuggestions.websiteId }).from(socialSuggestions).where(eq(socialSuggestions.id, id));
  if (!peek) return "skipped";
  // Asked before the lock: the entitlement reads go through the shared connection.
  const access = await socialAccess(peek.websiteId);

  const claimed = await db.transaction(async (tx) => {
    const [row] = await tx.select().from(socialSuggestions).where(eq(socialSuggestions.id, id)).for("update");
    if (row?.status === "posting") return { outcome: "posting" as const };
    if (!row || row.status !== "scheduled" || row.kind !== "post") return { outcome: "skipped" as const };

    const platform = row.platform as SocialPlatform;
    const [account] = await tx
      .select()
      .from(socialAccounts)
      .where(and(eq(socialAccounts.websiteId, row.websiteId), eq(socialAccounts.platform, platform)));
    const [team] = await tx.select().from(socialTeams).where(eq(socialTeams.websiteId, row.websiteId));
    // Not publishable any more: it waits for the customer's one click instead.
    if (
      access.manualOnly ||
      !isBundleConfigured() ||
      !account?.bundleAccountId ||
      !account.autoPost ||
      // A LinkedIn post scheduled while SOCIAL_LINKEDIN_AUTOPOST was on, once it is off (accounts.ts).
      !autoPostAllowed(platform) ||
      account.pausedAt ||
      !team ||
      !access.platforms.includes(platform)
    ) {
      await tx.update(socialSuggestions).set({ status: "new", scheduledFor: null, updatedAt: now }).where(eq(socialSuggestions.id, id));
      return { outcome: "skipped" as const };
    }

    // The Free plan's posts are a monthly limit, not credits (lib/plans/free-plan-server.ts takeFreePlanPost).
    const free = await isFreePlanWebsite(row.websiteId, tx);
    if (free) {
      if (!(await takeFreePlanPost(tx, row.websiteId, now))) {
        await tx
          .update(socialSuggestions)
          .set({ status: "failed", error: FREE_POSTS_USED, updatedAt: now })
          .where(eq(socialSuggestions.id, id));
        return { outcome: "free_posts_used" as const };
      }
    } else {
      const [site] = await tx.select({ organizationId: websites.organizationId }).from(websites).where(eq(websites.id, row.websiteId));
      const spent = await spendCredits(tx, { organizationId: site.organizationId, action: "social_post", key: spendKey(id), websiteId: row.websiteId }, now);
      if (!spent.ok) {
        await tx
          .update(socialSuggestions)
          .set({ status: "failed", error: "not_enough_credits", updatedAt: now })
          .where(eq(socialSuggestions.id, id));
        return { outcome: "no_credits" as const };
      }
    }
    await tx
      .update(socialSuggestions)
      .set({ status: "posting", creditSpendKey: free ? null : spendKey(id), updatedAt: now })
      .where(eq(socialSuggestions.id, id));
    return { outcome: "claimed" as const, row, account, teamId: team.teamId };
  });
  if (claimed.outcome !== "claimed") return claimed.outcome;

  const { account, teamId } = claimed;
  /*
    A suggestion written before its article moved on the site still carries
    the old address (the waiting Bluesky suggestion of 2026-11-29): brought
    up to date here, before it goes out, and saved so the page shows what was
    posted (lib/publishing/live-address.ts). Never stops the post.
  */
  const row = await withLiveLinks(claimed.row, now);
  const platform = row.platform as SocialPlatform;
  const type = PLATFORMS[platform].bundleType!;
  if (platform === "pinterest" && (!account.target || !row.imageUrl)) {
    await fail(id, !account.target ? "Choose a Pinterest board first" : "This Pin has no picture", now);
    return "failed";
  }
  if (platform === "linkedin" && !account.target) {
    // bundle.social asks which profile or page after LinkedIn's login; without one LinkedIn refuses the post.
    await fail(id, "Choose your LinkedIn profile or page first", now);
    return "failed";
  }
  let delivery: Delivery;
  try {
    const data: Record<string, unknown> =
      platform === "reddit"
        ? { sr: `u/${account.username}`, text: row.title ?? row.body.slice(0, 120), description: row.body }
        : platform === "pinterest"
          ? {
              boardName: account.target,
              text: row.title ?? undefined,
              description: row.body,
              // The AI-written alt text with the Admin switch pinterest_alt_text (2026-12-12); the Pin's title before.
              altText: (await readSocialFormatSwitches()).pinterestAlt ? pinAltText(row.altText, row.title) ?? undefined : (row.title ?? undefined),
              uploadIds: row.imageUrl ? [await uploadFromUrl(teamId, row.imageUrl)] : [],
              ...(row.link ? { link: row.link } : {}),
            }
          : platform === "linkedin"
            ? // Public, to the profile or page chosen when connecting; the article's picture is added below when it has one.
              { text: row.body, privacy: "PUBLIC" }
            : { text: row.body };
    const send = (payload: Record<string, unknown>) =>
      deliver(id, () => createPost({ teamId, type, data: payload, title: row.title ?? row.body.slice(0, 80), referenceKey: id, now }));
    delivery = platform === "linkedin" && row.imageUrl ? await withPicture(teamId, row.imageUrl, data, send) : await send(data);
  } catch (error) {
    // Before it was handed over (its picture, the database): nothing the platform said.
    await fail(id, error instanceof Error ? error.message : String(error), now);
    return "failed";
  }
  if (delivery.kind === "refused") {
    const { error } = delivery;
    await refused(id, row.websiteId, platform, error.message, { status: error.status, type: error.type }, now);
    return "failed";
  }
  if (delivery.kind === "unknown") {
    // It may exist: checkPublished looks for it by its reference key. Never sent again, never called failed before that.
    console.warn("[social] no answer about a post; it is looked up at the next check", { id, reason: delivery.reason });
    return "posting";
  }
  // The platform has it: a fault from here on is never the post's failure. The next check finds it by its key.
  try {
    await db.update(socialSuggestions).set({ bundlePostId: delivery.post.id, updatedAt: now }).where(eq(socialSuggestions.id, id));
    return await settle(id, row.websiteId, platform, delivery.post, now);
  } catch (error) {
    console.error("[social] an accepted post was not saved; it is looked up at the next check", { id, error });
    return "posting";
  }
}

/**
 * A LinkedIn post with its article's picture (2026-12-02: "LinkedIn posts
 * with pictures"). RepGet does not call LinkedIn itself: every LinkedIn post
 * goes through bundle.social, so the picture does too - uploaded to
 * bundle.social from its address (/upload/from-url) and attached by its
 * upload id, exactly as the LinkedIn videos are (lib/video/publish.ts);
 * bundle.social does LinkedIn's own image upload for the post.
 *
 * Text only - as before - when the picture cannot be uploaded, or when the
 * post with it is refused (a 400 or 422: nothing was created, so the second
 * try cannot make two posts). Any other failure is the post's own, as before.
 */
export async function withPicture(
  teamId: string,
  imageUrl: string,
  data: Record<string, unknown>,
  send: (data: Record<string, unknown>) => Promise<Delivery>,
  upload: (teamId: string, url: string) => Promise<string> = uploadFromUrl,
): Promise<Delivery> {
  const uploadId = /^https:\/\//i.test(imageUrl) ? await upload(teamId, imageUrl).catch(() => null) : null;
  if (uploadId) {
    const delivery = await send({ ...data, uploadIds: [uploadId] });
    if (delivery.kind !== "refused" || (delivery.error.status !== 400 && delivery.error.status !== 422)) return delivery;
  }
  return send(data);
}

/** Follows a post bundle.social accepted: posted, refused, or still on its way. */
export async function checkPublished(id: string, now: Date = new Date()): Promise<PublishOutcome> {
  const [row] = await db.select().from(socialSuggestions).where(eq(socialSuggestions.id, id));
  if (!row || row.status !== "posting") return row?.status === "posted" ? "posted" : "skipped";
  const platform = row.platform as SocialPlatform;
  if (row.bundlePostId) return settle(id, row.websiteId, platform, await getPost(row.bundlePostId), now);
  // Handed over without an answer (deliver.ts): looked up by its reference key. Not there, it was never made.
  const found = await findPostByReference(id);
  if (!found?.id) {
    await fail(id, "The post did not reach the platform", now);
    return "failed";
  }
  await db.update(socialSuggestions).set({ bundlePostId: found.id, updatedAt: now }).where(eq(socialSuggestions.id, id));
  return settle(id, row.websiteId, platform, found, now);
}

async function settle(id: string, websiteId: string, platform: SocialPlatform, post: BundlePost, now: Date): Promise<PublishOutcome> {
  const type = PLATFORMS[platform].bundleType!;
  if (post.status === "POSTED") {
    await db
      .update(socialSuggestions)
      .set({ status: "posted", postedAt: now, postedUrl: post.externalData?.[type]?.permalink ?? null, error: null, updatedAt: now })
      .where(eq(socialSuggestions.id, id));
    await notePublished(websiteId, platform);
    return "posted";
  }
  if (post.status === "ERROR" || post.status === "DELETED") {
    const detail = post.errorsVerbose?.[type];
    const reason = post.errors?.[type] ?? detail?.errorMessage ?? post.error ?? "The platform did not publish this post";
    if (mayBeLive(detail?.code, `${reason} ${detail?.userFacingMessage ?? ""}`)) {
      console.warn("[social] a publish was cut off; it may be live", { id, reason: shortReason(reason) });
      await fail(id, UNCONFIRMED, now);
      return "failed";
    }
    await refused(id, websiteId, platform, reason, { code: detail?.code, userFacing: detail?.userFacingMessage }, now);
    return "failed";
  }
  return "posting";
}

const LATE_MS = 60 * 60 * 1000;
const LATE_DAYS = 7;

/**
 * Posts still on their way an hour after their job last looked (it follows one
 * for a few minutes only): the daily job asks once more, so none says
 * "publishing" for ever. Not the ones of more than a week ago.
 */
export async function latePosts(now: Date = new Date()): Promise<string[]> {
  const rows = await db
    .select({ id: socialSuggestions.id })
    .from(socialSuggestions)
    .where(
      and(
        eq(socialSuggestions.status, "posting"),
        lt(socialSuggestions.updatedAt, new Date(now.getTime() - LATE_MS)),
        gt(socialSuggestions.updatedAt, new Date(now.getTime() - LATE_DAYS * 24 * 60 * 60 * 1000)),
      ),
    )
    .limit(100);
  return rows.map((row) => row.id);
}

/**
 * A job that died after charging and before handing the post over: back to
 * the customer, credit returned. One that bundle.social has after all (the
 * job died waiting for the answer) is settled instead; when that cannot be
 * asked, the customer is told that it may be live.
 */
export async function abandonPublishing(id: string, now: Date = new Date()): Promise<void> {
  const [row] = await db.select().from(socialSuggestions).where(eq(socialSuggestions.id, id));
  if (row?.status !== "posting" || row.bundlePostId) return;
  try {
    const found = await findPostByReference(id);
    if (!found?.id) return await fail(id, "Publishing did not finish", now);
    await db.update(socialSuggestions).set({ bundlePostId: found.id, updatedAt: now }).where(eq(socialSuggestions.id, id));
    await settle(id, row.websiteId, row.platform as SocialPlatform, found, now);
  } catch (error) {
    console.warn("[social] an abandoned post could not be looked up", { id, error: error instanceof Error ? error.message : String(error) });
    await fail(id, UNCONFIRMED, now);
  }
}
