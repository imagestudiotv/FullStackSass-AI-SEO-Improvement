import { randomUUID } from "node:crypto";

import { and, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";

import { deliveredSql, liveOnSiteSql, ownerPublishedSql, plannedDayHasCome, releaseCheckFor, reviewHash, sendableRevision, type ReviewFields } from "@/lib/articles/review";
import { translationState } from "@/lib/articles/translation-source";
import { db } from "@/lib/db";
import { linksTo } from "@/lib/articles/link-guard";
import { articles, backlinkRequests, calendarItems, placements, publicationDispatches, websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { FREEZE_LOCK, isControlEnabled } from "@/lib/publishing/controls";
import { ownershipMarker } from "@/lib/publishing/ownership";
import { readPictureCopies, type PictureCopies } from "@/lib/publishing/picture-copies";
import type { RemoteBaseline } from "@/lib/publishing/provider";
import { automaticStatus, FIRST_ARTICLE_STATUS, isFirstArticle } from "@/lib/publishing/policy";

/**
 * THE DISPATCH BOUNDARY: the last check before an article revision leaves
 * RepGet for a customer's site, on every path and every attempt.
 *
 * WHY A CLAIM AND NOT ANOTHER SELECT. The publish job used to check the
 * review gate while PREPARING (a persisted step), upload the image, and then
 * send the prepared copy - so an approval withdrawn, or an edit saved, during
 * the image upload or before a retry still went out. Checking again just
 * before sending narrows that window but does not close it: an edit can land
 * between the check and the request. So the check and the "this revision is
 * now going out" record are one transaction that holds the article's row
 * lock, and every edit path takes the same lock and refuses while a dispatch
 * is in flight (lockForEdit). Whichever commits first wins, and the other
 * sees it:
 *
 *   edit first  - the claim sees the new revision, which no longer matches
 *                 what was prepared (or approved), and holds;
 *   claim first - the revision is IN FLIGHT and the edit is refused with a
 *                 clear message until the outcome is recorded.
 *
 * IN FLIGHT means: the request may reach the site at any moment and cannot
 * be recalled. It ends when the outcome is recorded (sent / failed /
 * uncertain), or after IN_FLIGHT_TIMEOUT_MS if the process died or the
 * plugin never reported. A LEASE RUNNING OUT IS NOT COMPLETION: the outcome
 * is unknown, and the row says so -
 *   - a direct create becomes "uncertain": nothing is created for the
 *     article again until the post is FOUND by this dispatch's own marker
 *     (lib/publishing/ownership.ts) or a person decides, audited;
 *   - a plugin hand-over becomes "expired": the plugin may still report it,
 *     and that report settles exactly this row (lib/publishing/acknowledge.ts).
 *     A 1.6.0+ plugin echoes the dispatch id, so a newer revision may be
 *     handed out meanwhile. An older plugin does not, so for it at most ONE
 *     revision is outstanding per article: the same revision is re-offered
 *     under the same dispatch, a different one waits for the report (or an
 *     operator's audited release).
 *
 * WHAT IS CHECKED, AT EVERY ATTEMPT (retries included):
 *   - the publication freeze (lib/publishing/controls.ts), under a shared
 *     advisory lock that enabling the freeze takes exclusively - so once
 *     enabling returns, no claim that read "not frozen" is still open;
 *   - the article still exists and has content;
 *   - the review gate: approved, and exactly the approved revision;
 *   - the exact revision the caller prepared (expectedRevision);
 *   - under the two-step flow, which revision may go out at all, and its hash
 *     (sendableRevision): what the claim returns is what is sent, never a
 *     working copy waiting for the team;
 *   - the schedule rules for WHY it is being sent (trigger): an automatic
 *     release needs auto-publish still on and its planned day come; the
 *     first-article exception only while it is still the first article; a
 *     Publish press is the customer's own decision and has no date rule;
 *   - the STATUS it goes out as, from the settings NOW (publish_as,
 *     auto_publish, the first-article rule), not from when it was queued -
 *     only a Publish press carries its own.
 *
 * WHAT IS RECORDED BEFORE ANYTHING IS SENT: the dispatch's identity (its
 * id, the article, the website, the direct integration or the plugin
 * protocol) and a request snapshot (title, slug, status, revision, the
 * ownership marker). Reconciling an old dispatch reads these - never the
 * article's current, editable fields.
 */

export type DispatchChannel = "direct" | "plugin";

/**
 * Why a revision is being sent. Carried on the publish event so the rules at
 * dispatch are the rules of the path that queued it.
 */
export type DispatchTrigger =
  | "manual"
  | "automatic"
  | "first_article"
  | "approval"
  | "connection"
  | "plugin"
  /**
   * An event queued by a build before triggers existed. Its reason is
   * unknown, so it gets the STRICT rule - the automatic one (or the
   * first-article rule while it is the first article) - never a Publish
   * press's. A customer whose press was queued by that build and is held
   * presses again.
   */
  | "legacy";

/**
 * direct - RepGet sent it to the CMS itself.
 * plugin_v2 - handed to a 1.6.0+ plugin, which echoes the dispatch id.
 * plugin_legacy - handed to an older plugin, which reports by article only.
 */
export type DispatchProtocol = "direct" | "plugin_v2" | "plugin_legacy";

/** A claim older than this with no recorded outcome is presumed dead. */
export const IN_FLIGHT_TIMEOUT_MS = 10 * 60 * 1000;

export type HoldReason =
  | "not_found"
  | "no_content"
  | "frozen"
  | "pending_review"
  | "changed_since_approval"
  | "revision_changed"
  | "not_due"
  | "auto_publish_off"
  | "in_flight"
  | "already_sent"
  | "uncertain_previous"
  | "awaiting_plugin"
  | "translation_needs_plugin"
  /** Its original was edited since it was translated (lib/articles/translation-source.ts). */
  | "translation_outdated"
  /** The page on the website is the owner's own work: sending this would copy it, or take it offline. */
  | "owner_published";

export type ClaimedArticle = {
  id: string;
  title: string;
  slug: string | null;
  metaDescription: string | null;
  bodyHtml: string;
  imageUrl: string | null;
  imageAlt: string | null;
  publishRequested: string | null;
  isFirst: boolean;
};

export type Claim =
  | {
      ok: true;
      dispatchId: string;
      revisionHash: string;
      /** The CMS status this dispatch goes out as, decided at the claim. */
      status: "publish" | "draft";
      /** The ownership marker recorded for this dispatch; direct sends carry it. */
      marker: string;
      /** A legacy plugin's expired hand-over of this same revision, offered again under its own id. */
      reused: boolean;
      /**
       * A person's Publish press, under the two-step flow, on an article not live
       * on a plugin site: the plugin must look for the post it may already hold
       * and not overwrite it blindly. `delivered`: RepGet has a post on record, so
       * finding none means it was deleted there, and nothing is created.
       */
      existingDraft: { delivered: boolean } | null;
      /**
       * A person's press updating a post live on a plugin site. The plugin treats
       * it as a press: it refuses and says why, where a hand-over nobody pressed
       * reports the post as it stands (repget_press_step).
       */
      existingPost: { delivered: true } | null;
      /** The revision as locked and checked: exactly what may be sent. */
      article: ClaimedArticle;
    }
  | { ok: false; reason: HoldReason };

export class ArticleInFlightError extends Error {
  constructor() {
    super(
      "This article is being delivered to the website right now and cannot be changed until that finishes. Try again in a minute.",
    );
    this.name = "ArticleInFlightError";
  }
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

function staleBefore(now: Date): Date {
  return new Date(now.getTime() - IN_FLIGHT_TIMEOUT_MS);
}

/** Statuses of a plugin hand-over that was never acknowledged ("abandoned": rows before 0045). */
export const UNACKNOWLEDGED = ["expired", "abandoned"] as const;

/**
 * Test hook: runs inside the claim right after the freeze was read, while
 * the claim still holds its locks. The concurrency tests park a claim here to
 * prove that enabling the freeze waits for it. Never set outside tests.
 */
export const dispatchTestHooks: { afterFreezeCheck?: (articleId: string) => Promise<void> } = {};

/**
 * The in-flight dispatch for an article, if one is live. A stale one is
 * settled first - uncertain (direct) or expired (plugin) - so it no longer
 * blocks edits. Neither means it completed.
 */
async function liveInFlight(tx: Executor, articleId: string, now: Date) {
  const [row] = await tx
    .select()
    .from(publicationDispatches)
    .where(and(eq(publicationDispatches.articleId, articleId), eq(publicationDispatches.status, "in_flight")))
    .limit(1);
  if (!row) return null;
  if (row.claimedAt > staleBefore(now)) return row;
  await tx
    .update(publicationDispatches)
    .set(
      row.channel === "plugin"
        ? { status: "expired", error: "The plugin did not acknowledge this hand-over before its lease ran out" }
        : { status: "uncertain", error: "No outcome recorded before the in-flight timeout", completedAt: now },
    )
    .where(and(eq(publicationDispatches.id, row.id), eq(publicationDispatches.status, "in_flight")));
  return null;
}

/**
 * Every write to what an article delivers (text, title, slug, excerpt,
 * image, links, review state) calls this first, inside its transaction:
 * it takes the article's row lock - the one the dispatch claim takes - and
 * refuses while a revision is in flight.
 */
export async function lockForEdit(tx: Executor, articleId: string, now: Date = new Date()): Promise<void> {
  await tx.execute(sql`select id from articles where id = ${articleId} for update`);
  if (await liveInFlight(tx, articleId, now)) throw new ArticleInFlightError();
}

/**
 * A quick look, without a lock, for refusing EXPENSIVE work (a paid image)
 * up front. Not a guarantee - the write itself still goes through lockForEdit.
 */
export async function isInFlight(articleId: string, now: Date = new Date()): Promise<boolean> {
  const [row] = await db
    .select({ claimedAt: publicationDispatches.claimedAt })
    .from(publicationDispatches)
    .where(and(eq(publicationDispatches.articleId, articleId), eq(publicationDispatches.status, "in_flight")))
    .limit(1);
  return Boolean(row && row.claimedAt > staleBefore(now));
}

/**
 * Whether any of these websites has a live (not stale) delivery in flight, for
 * deleting them: their dispatches go with them, and a post landing after that
 * would have no record. Read under the websites' locks, so a claim either shows
 * here or finds no website (claimDispatch).
 */
export async function hasDeliveryInFlight(tx: Executor, websiteIds: string[], now: Date = new Date()): Promise<boolean> {
  if (websiteIds.length === 0) return false;
  const [row] = await tx
    .select({ id: publicationDispatches.id })
    .from(publicationDispatches)
    .where(
      and(
        inArray(publicationDispatches.websiteId, websiteIds),
        eq(publicationDispatches.status, "in_flight"),
        gt(publicationDispatches.claimedAt, staleBefore(now)),
      ),
    )
    .limit(1);
  return Boolean(row);
}

/** lockForEdit plus the edit, in one transaction. */
export async function editArticle<T>(articleId: string, edit: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await lockForEdit(tx, articleId);
    return edit(tx);
  });
}

type Locked = {
  id: string;
  title: string;
  slug: string | null;
  metaDescription: string | null;
  bodyHtml: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  reviewStatus: string | null;
  reviewApprovedHash: string | null;
  publishRequested: string | null;
  autoPublish: boolean;
  publishAs: string;
  scheduledFor: Date | null;
  isFirst: boolean;
};

/** The schedule rule for why this revision is being sent. */
export function scheduleAllows(trigger: DispatchTrigger, row: Locked, now: Date = new Date()): HoldReason | null {
  const automatic = (): HoldReason | null => {
    if (!row.autoPublish) return "auto_publish_off";
    if (!plannedDayHasCome(row.scheduledFor, now)) return "not_due";
    return null;
  };
  // The first-article exception: live at once - but a reviewed article
  // never before its planned day (lib/articles/review.ts, rule 3).
  const first = (): HoldReason | null =>
    row.reviewStatus !== null && !plannedDayHasCome(row.scheduledFor, now) ? "not_due" : null;

  switch (trigger) {
    case "manual":
      return null;
    case "automatic":
      return automatic();
    case "first_article":
    case "connection":
    case "approval":
    case "legacy":
      // No longer the first article (another went first): the ordinary rule.
      return row.isFirst ? first() : automatic();
    case "plugin":
      if (row.isFirst) return first();
      if (row.publishRequested === "publish" || row.publishRequested === "draft") return null;
      return automatic();
  }
}

/**
 * The CMS status for this send, from the settings as they are NOW. Only a
 * Publish press (the direct job's "manual", or the plugin's recorded press)
 * chooses its own; everything else follows the current "Publish as", and the
 * first article is always live (lib/publishing/policy.ts).
 */
export function effectiveStatus(
  trigger: DispatchTrigger,
  row: Pick<Locked, "autoPublish" | "publishAs" | "publishRequested" | "isFirst">,
  requested: "publish" | "draft" | undefined,
): "publish" | "draft" {
  switch (trigger) {
    case "manual":
      return requested ?? "publish";
    case "plugin":
      if (row.isFirst) return FIRST_ARTICLE_STATUS;
      if (row.publishRequested === "publish" || row.publishRequested === "draft") return row.publishRequested;
      return automaticStatus(row);
    case "automatic":
      return automaticStatus(row);
    case "first_article":
    case "connection":
    case "approval":
    case "legacy":
      return row.isFirst ? FIRST_ARTICLE_STATUS : automaticStatus(row);
  }
}

/**
 * Claims the right to send this article's CURRENT revision, or says why not.
 *
 * `expectedRevision`: the reviewHash the caller prepared. When the article
 * has changed since, the claim fails with revision_changed - the caller must
 * prepare again rather than send what it has.
 */
export async function claimDispatch(input: {
  articleId: string;
  websiteId: string;
  channel: DispatchChannel;
  trigger: DispatchTrigger;
  /** What a Publish press asked for. Ignored for every other trigger: see effectiveStatus. */
  requestedStatus?: "publish" | "draft";
  /** Defaults to "direct" for the direct channel, "plugin_legacy" for the plugin. */
  protocol?: DispatchProtocol;
  /** The direct integration this goes to, recorded so reconciliation asks the same site. */
  integrationId?: string | null;
  expectedRevision?: string | null;
  owner?: string | null;
  /** Direct creates only: refuse while an earlier create's outcome is unknown. */
  refuseAfterUncertain?: boolean;
  now?: Date;
}): Promise<Claim> {
  const now = input.now ?? new Date();
  const protocol: DispatchProtocol = input.protocol ?? (input.channel === "direct" ? "direct" : "plugin_legacy");
  return db.transaction(async (tx) => {
    /*
      Shared with every other claim, exclusive with enabling the freeze
      (lib/publishing/controls.ts): the freeze cannot be switched on while
      a claim that has read "not frozen" is still open, so once enabling it
      returns, nothing more can be admitted.
    */
    await tx.execute(sql`select pg_advisory_xact_lock_shared(${FREEZE_LOCK})`);
    /*
      The website before the article, the order a deletion takes them in
      (lib/websites/deletion.ts). The new dispatch's foreign key needs this key
      share anyway: taken there, with the article already locked, it is a
      deadlock with the website or workspace being deleted. Once this is held, a
      deletion waits for this claim and then sees what it recorded.
    */
    await tx.select({ id: websites.id }).from(websites).where(eq(websites.id, input.websiteId)).for("key share");
    const [row] = await tx
      .select({
        id: articles.id,
        title: articles.title,
        slug: articles.slug,
        metaDescription: articles.metaDescription,
        bodyHtml: articles.bodyHtml,
        imageUrl: articles.imageUrl,
        imageAlt: articles.imageAlt,
        reviewStatus: articles.reviewStatus,
        reviewApprovedHash: articles.reviewApprovedHash,
        researchReviewRequired: articles.researchReviewRequired,
        researchApprovedHash: articles.researchApprovedHash,
        approvedRevision: articles.approvedRevision,
        publishRequested: articles.publishRequested,
        publishedUrl: articles.publishedUrl,
        live: liveOnSiteSql,
        ownerPublished: ownerPublishedSql,
        delivered: deliveredSql,
        translationOf: articles.translationOf,
        autoPublish: websites.autoPublish,
        publishAs: websites.publishAs,
        scheduledFor: calendarItems.scheduledFor,
        isFirst: sql<boolean>`coalesce((${isFirstArticle}), false)`,
      })
      .from(articles)
      .innerJoin(websites, eq(websites.id, articles.websiteId))
      .leftJoin(calendarItems, eq(calendarItems.id, articles.calendarItemId))
      .where(and(eq(articles.id, input.articleId), eq(articles.websiteId, input.websiteId)))
      .for("update", { of: articles })
      .limit(1);
    if (!row) return { ok: false, reason: "not_found" } as const;

    if (await isControlEnabled("publication_freeze", tx)) return { ok: false, reason: "frozen" } as const;
    if (dispatchTestHooks.afterFreezeCheck) await dispatchTestHooks.afterFreezeCheck(row.id);
    if (!row.bodyHtml) return { ok: false, reason: "no_content" } as const;
    /*
      A translation (lib/articles/translations.ts) goes out only through the
      WordPress plugin, which files it under its language and links it to the
      original in WPML. Sent any other way it would be one more post in the
      site's main language - a second copy of the article there.
    */
    if (row.translationOf && input.channel !== "plugin") return { ok: false, reason: "translation_needs_plugin" } as const;

    /*
      Which revision goes out. With the two-step flow off, the row as it is.
      With it on, the approved working copy or the last approved revision, and
      only that: everything below, and what the caller sends, is this revision.
    */
    let revision: ReviewFields = row;
    const twoStep = await isControlEnabled("two_step_articles", tx);
    if (twoStep) {
      const sendable = sendableRevision(row);
      if (!sendable.ok) return { ok: false, reason: sendable.reason } as const;
      revision = sendable.revision;
      // A link the team has withdrawn since: its credits are released, so it may not go out with this revision.
      if (sendable.from === "stored" && (await carriesWithdrawnLink(tx, row.id, revision.bodyHtml))) {
        return { ok: false, reason: "pending_review" } as const;
      }
    } else {
      const gate = releaseCheckFor(row);
      if (!gate.ok) return { ok: false, reason: gate.reason === "not_found" ? "not_found" : gate.reason } as const;
    }
    if (!revision.bodyHtml) return { ok: false, reason: "no_content" } as const;

    const revisionHash = reviewHash(revision);
    if (input.expectedRevision && input.expectedRevision !== revisionHash) {
      return { ok: false, reason: "revision_changed" } as const;
    }

    const schedule = scheduleAllows(input.trigger, row, now);
    if (schedule) return { ok: false, reason: schedule } as const;

    if (await liveInFlight(tx, row.id, now)) return { ok: false, reason: "in_flight" } as const;

    /*
      Never sent, and its original says something else by now: a new translation
      takes its place, or the team gets it with the reason, on the next run of
      the translation job (replaceOutdatedTranslation, lib/articles/translations.ts).
    */
    if (row.translationOf && (await translationState(tx, { translationId: row.id, websiteId: input.websiteId }))?.outdated) {
      return { ok: false, reason: "translation_outdated" } as const;
    }

    const status = effectiveStatus(input.trigger, row, input.requestedStatus);
    const existingDraft =
      twoStep && input.channel === "plugin" && row.publishRequested === "publish" && status === "publish" && !row.live
        ? { delivered: Boolean(row.publishedUrl) }
        : null;
    const existingPost =
      twoStep && input.channel === "plugin" && row.publishRequested !== null && row.live ? ({ delivered: true } as const) : null;

    /*
      The same revision, with the same status, already reached the site: a
      second request for it (a Publish press repeated, a release that raced
      another path) sends nothing. A NEW revision of a published article is
      an update and goes out. A late report of an OLDER hand-over is history,
      not the current delivery. Nor is a post the site stored as something other
      than live "already there" for a person's press on it (existingDraft).
    */
    const [lastSent] = await tx
      .select({
        revisionHash: publicationDispatches.revisionHash,
        requestedStatus: publicationDispatches.requestedStatus,
        remoteStatus: publicationDispatches.remoteStatus,
      })
      .from(publicationDispatches)
      .where(and(eq(publicationDispatches.articleId, row.id), eq(publicationDispatches.status, "sent"), eq(publicationDispatches.late, false)))
      .orderBy(desc(publicationDispatches.claimedAt))
      .limit(1);
    if (lastSent && lastSent.revisionHash === revisionHash && lastSent.requestedStatus === status && !(existingDraft && lastSent.remoteStatus !== "publish")) {
      return { ok: false, reason: "already_sent" } as const;
    }
    /*
      This exact revision is already LIVE on the site, and nobody pressed for
      this send: an automatic path (the daily release, an approval, a plugin's
      due feed) has nothing to deliver. Without this a "CMS draft on the planned
      day" release that picked the article up while the customer's Publish now
      was on its way would send it again as a draft - turning the live post
      back into one (client ticket, 2026-12-04). A person's press still decides.
    */
    const pressed = input.trigger === "manual" || (input.trigger === "plugin" && (row.publishRequested === "publish" || row.publishRequested === "draft"));
    if (!pressed && lastSent && lastSent.revisionHash === revisionHash && (lastSent.remoteStatus ?? lastSent.requestedStatus) === "publish") {
      return { ok: false, reason: "already_sent" } as const;
    }

    if (input.refuseAfterUncertain) {
      const [last] = await tx
        .select({ status: publicationDispatches.status })
        .from(publicationDispatches)
        .where(and(eq(publicationDispatches.articleId, row.id), eq(publicationDispatches.channel, "direct")))
        .orderBy(desc(publicationDispatches.claimedAt))
        .limit(1);
      if (last?.status === "uncertain") return { ok: false, reason: "uncertain_previous" } as const;
    }

    /*
      The owner published this article on the website themselves
      (ownerPublishedSql). A copy RepGet never delivered has no post RepGet
      knows, so ANY send, a press included, would make a second one. A draft
      RepGet delivered is that post: a press updates it, but nothing automatic
      may send it as a draft again, which takes the live page offline.
    */
    if (row.ownerPublished && (!row.delivered || (!pressed && status === "draft"))) {
      return { ok: false, reason: "owner_published" } as const;
    }

    const article: ClaimedArticle = {
      id: row.id,
      title: revision.title,
      slug: revision.slug,
      metaDescription: revision.metaDescription,
      bodyHtml: revision.bodyHtml,
      imageUrl: revision.imageUrl,
      imageAlt: revision.imageAlt,
      publishRequested: row.publishRequested,
      isFirst: row.isFirst,
    };

    /*
      An older plugin reports by article id only, so its report cannot say
      WHICH hand-over it answers. One revision outstanding at a time: the
      same revision (and status) is offered again under the SAME dispatch, so
      whichever copy it reports settles the right row; a different revision
      waits until the outstanding one is reported or released.
    */
    if (protocol === "plugin_legacy") {
      const [outstanding] = await tx
        .select()
        .from(publicationDispatches)
        .where(
          and(
            eq(publicationDispatches.articleId, row.id),
            eq(publicationDispatches.channel, "plugin"),
            or(eq(publicationDispatches.protocol, "plugin_legacy"), isNull(publicationDispatches.protocol)),
            inArray(publicationDispatches.status, [...UNACKNOWLEDGED]),
          ),
        )
        .orderBy(desc(publicationDispatches.claimedAt))
        .limit(1);
      if (outstanding) {
        if (outstanding.revisionHash !== revisionHash || outstanding.requestedStatus !== status) {
          return { ok: false, reason: "awaiting_plugin" } as const;
        }
        await tx
          .update(publicationDispatches)
          .set({ status: "in_flight", claimedAt: now, owner: input.owner ?? null, error: null, completedAt: null })
          .where(eq(publicationDispatches.id, outstanding.id));
        return {
          ok: true,
          dispatchId: outstanding.id,
          revisionHash,
          status,
          marker: ownershipMarker({ articleId: row.id, websiteId: input.websiteId, dispatchId: outstanding.id }),
          reused: true,
          existingDraft,
          existingPost,
          article,
        } as const;
      }
    }

    // The identity, and what is about to be sent, recorded BEFORE sending.
    const dispatchId = randomUUID();
    const marker = ownershipMarker({ articleId: row.id, websiteId: input.websiteId, dispatchId });
    await tx.insert(publicationDispatches).values({
      id: dispatchId,
      articleId: row.id,
      websiteId: input.websiteId,
      channel: input.channel,
      trigger: input.trigger,
      revisionHash,
      requestedStatus: status,
      status: "in_flight",
      owner: input.owner ?? null,
      protocol,
      integrationId: input.integrationId ?? null,
      requestSnapshot: {
        title: revision.title,
        slug: revision.slug,
        status,
        revisionHash,
        marker,
        publishRequested: row.publishRequested,
      },
      claimedAt: now,
    });

    return { ok: true, dispatchId, revisionHash, status, marker, reused: false, existingDraft, existingPost, article } as const;
  });
}

function mergeSnapshot(fields: Record<string, unknown>) {
  return sql`coalesce(${publicationDispatches.requestSnapshot}, '{}'::jsonb) || ${JSON.stringify(fields)}::jsonb`;
}

/** Records the outcome. Only an in-flight row moves; a second call is a no-op. */
export async function settleDispatch(
  dispatchId: string,
  outcome:
    | { status: "sent"; remoteId?: string | null; remoteUrl?: string | null; remoteStatus?: string | null; baseline?: RemoteBaseline }
    /** mayHaveLanded: an update with no clear answer. A retry must not take its own write for somebody's edit. */
    | { status: "failed" | "uncertain"; error: string; mayHaveLanded?: boolean },
  executor: Executor = db,
): Promise<boolean> {
  const rows = await executor
    .update(publicationDispatches)
    .set(
      outcome.status === "sent"
        ? {
            status: "sent",
            remoteId: outcome.remoteId ?? null,
            remoteUrl: outcome.remoteUrl ?? null,
            remoteStatus: outcome.remoteStatus ?? null,
            completedAt: new Date(),
            // In the row that says it was sent: there is no moment with one and not the other.
            ...(outcome.baseline ? { requestSnapshot: mergeSnapshot({ remoteBaseline: outcome.baseline }) } : {}),
          }
        : {
            status: outcome.status,
            error: outcome.error.slice(0, 500),
            completedAt: new Date(),
            ...(outcome.mayHaveLanded ? { requestSnapshot: mergeSnapshot({ mayHaveLanded: true }) } : {}),
          },
    )
    .where(and(eq(publicationDispatches.id, dispatchId), eq(publicationDispatches.status, "in_flight")))
    .returning({ id: publicationDispatches.id });
  return rows.length > 0;
}

/**
 * A managed link the team withdrew that this text still carries. Withdrawing
 * unwraps it from the working copy and releases its credits, so a stored
 * revision from before that may not go out until the team approves a new one.
 */
export async function carriesWithdrawnLink(executor: Executor, articleId: string, bodyHtml: string | null): Promise<boolean> {
  const withdrawn = await executor
    .select({ url: backlinkRequests.targetUrl })
    .from(placements)
    .innerJoin(backlinkRequests, eq(backlinkRequests.id, placements.requestId))
    .where(and(eq(placements.articleId, articleId), eq(placements.status, "cancelled")));
  return withdrawn.some((row) => linksTo(bodyHtml ?? "", row.url));
}

/**
 * What the link check found in the revision that was sent, kept with the send.
 * Under the two-step flow a send changes nothing in approved text: a dead link
 * goes out as approved and stays on record here (lib/articles/internal-links.ts).
 */
export async function recordLinkFindings(dispatchId: string, findings: { outcome: string; href: string; reason: string }[], executor: Executor = db): Promise<void> {
  const defects = findings
    .filter((finding) => finding.outcome !== "kept" && finding.outcome !== "unverified")
    .map(({ outcome, href, reason }) => ({ wouldHave: outcome, href, reason }));
  if (defects.length === 0) return;
  await executor
    .update(publicationDispatches)
    .set({
      requestSnapshot: sql`coalesce(${publicationDispatches.requestSnapshot}, '{}'::jsonb) || ${JSON.stringify({ linkDefects: defects.slice(0, 50) })}::jsonb`,
    })
    .where(eq(publicationDispatches.id, dispatchId));
}

/**
 * Pictures a direct send put in the CMS's media library, kept with that send
 * (request_snapshot.pictures). The next send of the article over the same
 * connection points at them rather than uploading them again
 * (sentPictures). Best effort: the post is already out when this runs.
 */
export async function recordSentPictures(dispatchId: string, copies: PictureCopies, executor: Executor = db): Promise<void> {
  if (Object.keys(copies).length === 0) return;
  await executor
    .update(publicationDispatches)
    .set({
      requestSnapshot: sql`coalesce(${publicationDispatches.requestSnapshot}, '{}'::jsonb) || ${JSON.stringify({ pictures: copies })}::jsonb`,
    })
    .where(eq(publicationDispatches.id, dispatchId));
}

/** The pictures the latest completed direct send of this article over this connection uploaded. */
export async function sentPictures(articleId: string, integrationId: string, executor: Executor = db): Promise<PictureCopies> {
  const [last] = await executor
    .select({ pictures: sql<unknown>`${publicationDispatches.requestSnapshot} -> 'pictures'` })
    .from(publicationDispatches)
    .where(
      and(
        eq(publicationDispatches.articleId, articleId),
        eq(publicationDispatches.channel, "direct"),
        eq(publicationDispatches.status, "sent"),
        eq(publicationDispatches.integrationId, integrationId),
        sql`${publicationDispatches.requestSnapshot} -> 'pictures' is not null`,
      ),
    )
    .orderBy(desc(publicationDispatches.claimedAt))
    .limit(1);
  return readPictureCopies(last?.pictures);
}

/** The latest direct dispatch whose outcome is unknown, if that is the latest. */
export async function latestUncertain(articleId: string, executor: Executor = db) {
  const [last] = await executor
    .select()
    .from(publicationDispatches)
    .where(and(eq(publicationDispatches.articleId, articleId), eq(publicationDispatches.channel, "direct")))
    .orderBy(desc(publicationDispatches.claimedAt))
    .limit(1);
  return last?.status === "uncertain" ? last : null;
}

/**
 * Settles an uncertain direct send. `sent`: the post was FOUND by this
 * dispatch's own marker, or a person identified it. `failed`: ONLY a person
 * can say the post does not exist - an empty lookup is not proof. Every call
 * records who decided and why; only an uncertain row moves.
 */
export async function reconcileUncertain(
  dispatchId: string,
  outcome:
    | { status: "sent"; remoteId: string; remoteUrl: string; remoteStatus?: string | null }
    | { status: "failed"; error: string },
  audit: { by: string; note: string },
  executor: Executor = db,
): Promise<boolean> {
  const now = new Date();
  const who = { reconciledBy: audit.by.slice(0, 200), reconciledAt: now, reconcileNote: audit.note.slice(0, 500) };
  const rows = await executor
    .update(publicationDispatches)
    .set(
      outcome.status === "sent"
        ? { status: "sent", remoteId: outcome.remoteId, remoteUrl: outcome.remoteUrl, remoteStatus: outcome.remoteStatus ?? null, completedAt: now, ...who }
        : { status: "failed", error: outcome.error.slice(0, 500), completedAt: now, ...who },
    )
    .where(and(eq(publicationDispatches.id, dispatchId), eq(publicationDispatches.status, "uncertain")))
    .returning({ id: publicationDispatches.id });
  return rows.length > 0;
}

/** Records one ownership lookup for an uncertain send. It stays uncertain. */
export async function recordLookup(
  dispatchId: string,
  result: "none" | "ambiguous" | "unverifiable" | "error",
  executor: Executor = db,
): Promise<number> {
  const [row] = await executor
    .update(publicationDispatches)
    .set({ lookupAttempts: sql`${publicationDispatches.lookupAttempts} + 1`, lastLookupAt: new Date(), lookupResult: result })
    .where(eq(publicationDispatches.id, dispatchId))
    .returning({ attempts: publicationDispatches.lookupAttempts });
  return row?.attempts ?? 0;
}

/** True when a newer dispatch of the same article exists: a report for this one is late. */
export async function hasNewerDispatch(
  executor: Executor,
  dispatch: { id: string; articleId: string; claimedAt: Date },
): Promise<boolean> {
  const [newer] = await executor
    .select({ id: publicationDispatches.id })
    .from(publicationDispatches)
    .where(and(eq(publicationDispatches.articleId, dispatch.articleId), gt(publicationDispatches.claimedAt, dispatch.claimedAt)))
    .limit(1);
  return Boolean(newer);
}

/**
 * Articles with a live (not stale) in-flight dispatch are not offered again.
 * For the plugin feed's due query.
 */
export const notInFlightSql = sql`not exists (
  select 1 from publication_dispatches pd
  where pd.article_id = ${articles.id}
    and pd.status = 'in_flight'
    and pd.claimed_at > timezone('utc', now()) - make_interval(secs => ${IN_FLIGHT_TIMEOUT_MS / 1000})
)`;

/** Plain-language reason for a hold, for logs and the article page. */
/** Copied onto the website by its owner: no post of RepGet's to update. Translated by the article page (failure-copy.ts). */
export const OWN_PAGE_MESSAGE =
  "You published this article on your website yourself, so RepGet cannot update that page. Make further changes directly on your website.";

export const HOLD_MESSAGES: Record<HoldReason, string> = {
  not_found: "The article no longer exists.",
  no_content: "The article has no content.",
  frozen: "Publishing is paused by the RepGet team.",
  pending_review: "Held for the RepGet team's review.",
  changed_since_approval: "Changed since the RepGet team approved it - held for review again.",
  revision_changed: "The article changed while it was being prepared; it will be prepared again.",
  not_due: "Not due yet - it goes out on its planned day.",
  auto_publish_off: "Automatic publishing is off for this website.",
  in_flight: "Already being delivered.",
  already_sent: "This exact version is already on the website.",
  uncertain_previous:
    "An earlier attempt got no answer from the site, so the post may already exist. Check the site before publishing again.",
  awaiting_plugin:
    "The WordPress plugin has not reported the previous delivery yet. Updating the plugin to 1.6.0 or later removes this wait.",
  owner_published: OWN_PAGE_MESSAGE,
  translation_needs_plugin:
    "A translation is published by the RepGet plugin for WordPress (1.9.0 or later), which links it to the original article in WPML.",
  translation_outdated:
    "The original article was changed after this translation was made. RepGet translates it again, or the RepGet team checks it, before it goes out.",
};
