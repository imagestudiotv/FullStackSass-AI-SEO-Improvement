import { and, desc, eq, gte, inArray, not, sql } from "drizzle-orm";
import type { Metadata } from "next";

import { queueJob } from "@/inngest/send";
import { requireWebsitePlan } from "@/lib/billing/require-plan";
import { FreePlanNotice } from "@/components/free-plan/free-plan-notice";
import { isFreePlanWebsite } from "@/lib/plans/free-plan-server";
import { creditOverviewForRequest } from "@/lib/credits/overview-request";
import { readCreditSettings } from "@/lib/credits/prices";
import { db } from "@/lib/db";
import { articles, socialAccounts, videoIdeaBatches, videoIdeas, videoMedia } from "@/lib/db/schema";
import { getAppMessages } from "@/lib/i18n/app-locale";
import { format, plural } from "@/lib/i18n/format";
import { VIDEOS_COPY } from "@/lib/i18n/videos";
import { isBundleConfigured } from "@/lib/social/bundle";
import { SWITCHES_OFF } from "@/lib/social/capabilities";
import { pauseKind } from "@/lib/social/pause";
import { asksToCheck } from "@/lib/social/streak";
import { requireWebsitePage } from "@/lib/tenant";
import {
  CAPTION_STYLES,
  COMPLETE_AFTER,
  DURATION_RANGES,
  isCreativeDirection,
  isIdeaCategory,
  isVideoFormat,
  isVideoPlatform,
  MAX_REEL_SECONDS,
  MUSIC_DIRECTIONS,
  NARRATION_STYLES,
  silentTiming,
  type DestinationState,
  type FactClaim,
  type IdeaOverrides,
  type MediaItem,
  type ProductionChoices,
  type ReelProps,
  type ShotPlan,
  type VideoScript,
  type VideoStyle,
} from "@/lib/video/formats";
import { customerDestinations, customerNote, customerStatus, isReturned } from "@/lib/video/customer-view";
import { totalViews } from "@/lib/video/followup";
import { moveMadeClipsOffPendingIdeas } from "@/lib/video/ideas";
import { returnedSql, savedVideosWhere, todaysIdeasWhere } from "@/lib/video/lists";
import { productionChoicesOf } from "@/lib/video/cost";
import { aiClipKind, clipSoundOf, musicPlays, musicVolume } from "@/lib/video/clip-sound";
import { MUSIC_TRACKS, ideaTrack, musicUrl } from "@/lib/video/music";
import { brandLook, readVideoSettings, videoAccess, type VideoSettings } from "@/lib/video/settings";
import { trialFreeVideos } from "@/lib/video/trial-free";
import type { ProductionReelProps } from "@/remotion/props";

import { DAILY_MAX_ATTEMPTS, ideaAllowance } from "@/lib/video/batches";
import { readNativeAudio } from "@/lib/video/native-audio";
import { videoPublishingStatus } from "@/lib/video/publish-actions";
import { reviewBlocksAutoPublish } from "@/lib/video/review";
import { previewClips, previewSceneProps } from "@/lib/video/preview-media";
import { videoProfile } from "@/lib/video/strategy/profile";
import { readTags, YOUTUBE_TAGS_KEY } from "@/lib/video/youtube-tags";
import { cleanClipText } from "@/remotion/clip-text";

import { POSTED_STATUSES } from "./logic";
import { VideosPanel, type IdeaView, type VideoAccountView } from "./videos-panel";

export const dynamic = "force-dynamic";
/**
 * The page's server actions included: making a carousel's slideshow Short
 * (publish-actions.ts makeVideoSlideshow) follows its render for up to
 * render.ts SLIDES_SHORT_BUDGET_MS (4 minutes), set here explicitly above it.
 */
export const maxDuration = 300;

export async function generateMetadata({ params }: PageProps<"/websites/[websiteId]/videos">): Promise<Metadata> {
  const { websiteId } = await params;
  const { userId } = await requireWebsitePage(websiteId);
  const { locale } = await getAppMessages(userId);
  return { title: VIDEOS_COPY[locale].title };
}

/** How often the page looks again while a video is being made or published. */
const REFRESH_SECONDS = 10;

/**
 * Videos (client, 2026-10-29; docs/videos.md): today's ideas, one at a time,
 * the saved videos made from them (not published yet), what is scheduled or
 * posted, and the settings, under a strip of
 * three numbers (ideas ready, made today, credits available). Only reads - and
 * asks for today's ideas when the website has none yet, so the first visit
 * is not an empty page.
 */
export default async function WebsiteVideosPage({ params, searchParams }: PageProps<"/websites/[websiteId]/videos">) {
  const { websiteId } = await params;
  const ctx = await requireWebsitePage(websiteId);
  const { site, userId, access } = ctx;
  await requireWebsitePlan(ctx);

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  // An idea written before its clip went into a video (an older batch, another tab) gets the next clip in the
  // website's order before it is shown (client, 2026-11-26: "same clips from saved and new suggestion").
  await moveMadeClipsOffPendingIdeas(site.id, now).catch((error) => console.error("[video] clips not moved off made ones", { websiteId: site.id, error }));
  const [level, settings, ideas, made, posted, approvedToday, media, accounts, credits, wallet, { t, locale }, query, allowance, profile, publishingStatus] = await Promise.all([
    videoAccess(site.id),
    readVideoSettings(site.id),
    db
      .select()
      .from(videoIdeas)
      .where(todaysIdeasWhere(site.id, now))
      .orderBy(videoIdeas.createdAt),
    // Saved Videos (client, 2026-11-21): approved, not scheduled or published yet.
    db
      .select()
      .from(videoIdeas)
      .where(savedVideosWhere(site.id, now))
      .orderBy(desc(videoIdeas.approvedAt))
      .limit(40),
    // Posted: what is scheduled or on its way (any age), then what is out, newest first.
    db
      .select()
      .from(videoIdeas)
      .where(
        and(
          eq(videoIdeas.websiteId, site.id),
          inArray(videoIdeas.status, [...POSTED_STATUSES]),
        ),
      )
      .orderBy(sql`case when ${videoIdeas.status} = 'posted' then 1 else 0 end`, desc(sql`coalesce(${videoIdeas.postedAt}, ${videoIdeas.scheduledFor}, ${videoIdeas.updatedAt})`))
      .limit(40),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(videoIdeas)
      // A make that failed made nothing (its idea is back in the deck).
      .where(and(eq(videoIdeas.websiteId, site.id), gte(videoIdeas.approvedAt, new Date(`${today}T00:00:00Z`)), not(returnedSql))),
    db.select().from(videoMedia).where(eq(videoMedia.websiteId, site.id)).orderBy(desc(videoMedia.createdAt)),
    db.select().from(socialAccounts).where(eq(socialAccounts.websiteId, site.id)),
    readCreditSettings(),
    // The balance the sidebar shows (the same cached read), for the owner only: credits belong to the
    // paying workspace, and a guest would be shown money that is not theirs (dashboard/page.tsx).
    access === "owner" ? creditOverviewForRequest(ctx.ownerOrgId).catch(() => null) : null,
    getAppMessages(userId),
    searchParams,
    ideaAllowance(site.id, now),
    videoProfile(site.id),
    videoPublishingStatus(site.id),
  ]);

  // The first visit of the day: today's ideas are written now (the job tops them up to twenty).
  const [{ n: todayCount }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(videoIdeas)
    .where(and(eq(videoIdeas.websiteId, site.id), eq(videoIdeas.day, today)));
  // A day whose batch used all its writing attempts with nothing written: say so, instead of
  // "Writing..." for the rest of the day (every job would answer "busy"; New ideas still work).
  const [daily] = await db
    .select({ attempts: videoIdeaBatches.attempts, status: videoIdeaBatches.status })
    .from(videoIdeaBatches)
    .where(and(eq(videoIdeaBatches.websiteId, site.id), eq(videoIdeaBatches.day, today), eq(videoIdeaBatches.slot, 0)));
  const ideasFailed = Number(todayCount) === 0 && !!daily && daily.status !== "writing" && daily.attempts >= DAILY_MAX_ATTEMPTS;
  const writing = Number(todayCount) === 0 && !ideasFailed && level !== "none" && site.status === "ready";
  if (writing && access !== "viewer") await queueJob({ name: "video/ideas.requested", data: { websiteId: site.id } }).catch(() => false);

  // Without the status, nothing optional is offered (X, Instagram's own audio).
  const publishing = publishingStatus.ok
    ? publishingStatus.data
    : {
        x: { available: false, reason: "disabled" as const },
        instagramAudio: { available: false as const, reason: "not_configured" as const },
        linkedin: { connected: false, target: null },
        formats: SWITCHES_OFF,
      };
  // Where each made video's Pin leads, for the pin builder (2026-12-12): its article's stored address, else the website.
  const pinArticleIds = [...new Set([...made, ...posted].flatMap((row) => (row.articleId ? [row.articleId] : [])))];
  const pinLinks = new Map(
    pinArticleIds.length > 0
      ? (
          await db
            .select({ id: articles.id, url: articles.publishedUrl })
            .from(articles)
            .where(and(eq(articles.websiteId, site.id), inArray(articles.id, pinArticleIds)))
        ).flatMap((row) => (row.url ? [[row.id, row.url] as const] : []))
      : [],
  );
  // The audience fields as the form edits them (the business profile and Brand Voice, shared).
  const profileForm = {
    targetAudience: profile?.targetAudience ?? "",
    language: profile?.language ?? "",
    country: profile?.country ?? "",
    tone: profile?.tone ?? "",
    avoid: profile?.avoid ?? "",
    priorityTopics: profile?.priorityTopics ?? "",
    tonePreset: profile?.tonePreset ?? settings.tonePreset,
  };
  const brand = brandLook(site, settings.logoUrl);
  // The clip each idea's preview plays before it is made (client, 2026-11-21): its POV clip or the hook clip picked for it.
  const clips = await previewClips(ideas.map((row) => row.plan as ShotPlan | null));
  const previewClipOf = new Map(ideas.map((row, i) => [row.id, clips[i]]));
  const view = (row: (typeof ideas)[number]): IdeaView => {
    const script = row.script as VideoScript;
    const timing = row.timing as { words: ReelProps["words"]; sceneStartsMs: number[] } | null;
    const voiced = Boolean(row.voiceUrl && timing);
    const plan = row.plan as ShotPlan | null;
    // The music it is (or will be) made with, so the preview is heard as the video will be (client, 2026-11-23).
    const direction = plan && Array.isArray(plan.scenes) && isCreativeDirection(row.direction) ? row.direction : "animated";
    const track = ideaTrack({
      id: row.id,
      style: row.style,
      musicTrack: row.musicTrack,
      direction,
      hasProduction: Boolean(row.production),
      music: productionChoicesOf(row).music,
      planMood: plan?.musicMood ?? null,
      websiteMusic: settings.music,
    });
    // Its AI clip's own sound, heard as the video will have it (lib/video/clip-sound.ts; client, 2026-12-03).
    const clipSound = clipSoundOf(row, settings.clipSound);
    const withMusic = track && musicPlays(aiClipKind(plan), clipSound) ? track : null;
    const props: ProductionReelProps = {
      style: row.style as VideoStyle,
      brand,
      script,
      voiceUrl: voiced ? row.voiceUrl : null,
      words: voiced ? timing!.words : [],
      sceneStartsMs: voiced ? timing!.sceneStartsMs : silentTiming(script).sceneStartsMs,
      voiceMs: voiced ? Math.min(row.durationMs ?? 0, MAX_REEL_SECONDS * 1000) : 0,
      music: withMusic ? { url: musicUrl(withMusic, ""), volume: musicVolume(voiced, clipSound) } : null,
      clipSound,
      media: (row.media as MediaItem[]) ?? [],
      captions: row.captions,
      // The idea's own production (direction, shots, audio, captions), so the preview shows what will be made;
      // before it is made, footage and voice are not chosen yet: the templates say it is a concept.
      direction: isCreativeDirection(row.direction) ? row.direction : "animated",
      plan: (row.plan as ShotPlan | null) ?? null,
      production: (row.production as ProductionChoices | null) ?? null,
      format: isVideoFormat(row.format) ? row.format : "reel",
      concept: !voiced,
      language: row.language,
      ...previewSceneProps(voiced, plan, script, productionChoicesOf(row), row.format, previewClipOf.get(row.id)),
    };
    return {
      id: row.id,
      // An idea a failed make brought back is another card of the deck: the one approved here stays handled.
      deckKey: isReturned(row) ? `${row.id}@${row.updatedAt.getTime()}` : row.id,
      returned: isReturned(row),
      format: row.format,
      style: row.style,
      title: row.title,
      caption: row.caption,
      // What failed is the team's to know: the customer sees the idea back, or the video ready (customer-view.ts).
      status: customerStatus(row),
      voice: row.voice,
      musicTrack: row.musicTrack,
      captions: row.captions,
      props,
      videoUrl: row.filesDeletedAt ? null : row.videoUrl,
      slideUrls: row.filesDeletedAt ? [] : (row.slideUrls ?? []),
      coverUrl: row.filesDeletedAt ? null : row.coverUrl,
      platforms: (row.platforms ?? []).filter(isVideoPlatform),
      scheduledFor: row.scheduledFor?.toISOString() ?? null,
      postedAt: row.postedAt?.toISOString() ?? null,
      postedUrls: row.postedUrls ?? {},
      stats: row.stats ?? {},
      statsAt: row.statsAt?.toISOString() ?? null,
      views: totalViews(row.stats),
      error: customerNote(row.error),
      category: isIdeaCategory(row.category) ? row.category : "educational",
      direction: isCreativeDirection(row.direction) ? row.direction : "animated",
      why: row.why,
      techniques: row.techniques ?? [],
      production: productionOf(row, settings),
      overrides: Object.fromEntries(Object.entries(row.overrides ?? {}).filter(([key]) => key !== YOUTUBE_TAGS_KEY)) as IdeaOverrides,
      youtubeTags: readTags(row.overrides),
      reviewStatus: row.reviewStatus,
      reviewReasons: row.reviewReasons ?? [],
      claims: (row.claims ?? []) as FactClaim[],
      reviewBlocks: reviewBlocksAutoPublish(row),
      destinations: customerDestinations(row.destinations) as Record<string, DestinationState>,
      nativeAudio: readNativeAudio(row.nativeAudio),
      altText: row.altText ?? null,
      pinLink: (row.articleId ? pinLinks.get(row.articleId) : null) ?? site.url ?? null,
      slideshowUrl: row.filesDeletedAt ? null : (row.slideshowUrl ?? null),
    };
  };

  const accountViews: VideoAccountView[] = accounts
    .filter((account) => isVideoPlatform(account.platform))
    .map((account) => ({
      platform: account.platform,
      username: account.username,
      connected: Boolean(account.bundleAccountId),
      // Never the reason. Only a platform's refusal is the customer's to resume; RepGet's own provider limits end by themselves (lib/social/pause.ts).
      paused: account.pausedAt !== null,
      resumable: account.pausedAt !== null && pauseKind(account.pausedReason) === "platform",
      check: account.pausedAt !== null && asksToCheck(account.pausedReason),
      // Pinterest's board, shared with the social Pins (chosen on Opportunities).
      board: account.target?.trim() || null,
    }));

  const price = credits.prices.video_post;
  // The free trial's free videos (lib/video/trial-free.ts): the button says what approveVideoIdea will charge.
  const trialFree = price > 0 ? await trialFreeVideos(site.id).catch(() => null) : null;
  const priceLabel =
    trialFree && trialFree.left > 0
      ? format(VIDEOS_COPY[locale].flow.deck.trialFree, { left: String(trialFree.left), total: String(trialFree.total) })
      : price > 0
        ? plural(t.app.credits.creditsCount, price)
        : t.app.social.free;
  const ideasPrice = credits.prices.video_ideas;
  const tab = typeof query.tab === "string" && ["ideas", "videos", "posted", "settings"].includes(query.tab) ? query.tab : "ideas";
  const notice = typeof query.social === "string" ? query.social : null;
  const noticePlatform = typeof query.platform === "string" ? query.platform : null;

  /*
    The Free plan: AI video production needs an upgrade (videoAccess says
    "none"); said plainly above the panel rather than leaving it empty.
  */
  const free = level === "none" && access === "owner" && (await isFreePlanWebsite(site.id));
  if (free) {
    return <FreePlanNotice locale={locale} reason="lockedVideos" websiteId={site.id} source="videos" className="mt-2" />;
  }

  return (
    <VideosPanel
      websiteId={site.id}
      canEdit={access !== "viewer"}
      level={level}
      bundle={isBundleConfigured()}
      initialTab={tab as "ideas" | "videos" | "posted" | "settings"}
      ideas={ideas.map(view)}
      made={made.map(view)}
      posted={posted.map(view)}
      writing={writing}
      ideasFailed={ideasFailed}
      approvedToday={Number(approvedToday[0]?.n ?? 0)}
      goal={COMPLETE_AFTER}
      allowance={{
        dailyWritten: allowance.dailyWritten,
        extraUsed: allowance.extraUsed,
        extraLeft: allowance.extraLeft,
        busy: allowance.busy,
        tooSoon: Boolean(allowance.nextAllowedAt && allowance.nextAllowedAt.getTime() > now.getTime()),
      }}
      priceLabel={priceLabel}
      ideasPrice={ideasPrice}
      ideasPriceLabel={ideasPrice > 0 ? plural(t.app.credits.creditsCount, ideasPrice) : t.app.social.free}
      credits={wallet ? { available: wallet.available, label: plural(t.app.credits.creditsCount, wallet.available) } : null}
      settings={settings}
      profile={profileForm}
      publishing={publishing}
      brand={brand}
      media={media.map((item) => ({ id: item.id, url: item.url, kind: item.kind === "video" ? "video" : "image", name: item.name }))}
      accounts={accountViews}
      tracks={MUSIC_TRACKS.map((track) => ({ id: track.id, title: track.title, mood: track.mood }))}
      notice={notice === "connected" || notice === "not_connected" || notice === "connect_failed" ? { kind: notice, platform: noticePlatform } : null}
      refreshSeconds={REFRESH_SECONDS}
      locale={locale}
      t={VIDEOS_COPY[locale]}
    />
  );
}

const pick = <V extends string>(list: readonly V[], value: unknown, fallback: V): V =>
  typeof value === "string" && (list as readonly string[]).includes(value) ? (value as V) : fallback;

/**
 * An idea's production choices: its own (written with it since 2026-11-12),
 * or for an older idea the ones its voice, music and captions already meant.
 */
function productionOf(
  row: { production: unknown; voice: string | null; musicTrack: string | null },
  settings: VideoSettings,
): ProductionChoices {
  const saved = (row.production ?? {}) as Partial<ProductionChoices>;
  const textStyle = cleanClipText(saved.textStyle);
  return {
    audio: saved.audio === "voiceover" || saved.audio === "text_music" ? saved.audio : row.voice ? "voiceover" : "text_music",
    narration: pick(NARRATION_STYLES, saved.narration, settings.narration),
    captionStyle: pick(CAPTION_STYLES, saved.captionStyle, settings.captionStyle),
    music: pick(MUSIC_DIRECTIONS, saved.music, row.musicTrack === "none" ? "none" : "auto"),
    duration: pick(DURATION_RANGES, saved.duration, settings.duration),
    showHook: typeof saved.showHook === "boolean" ? saved.showHook : true,
    includeCta: typeof saved.includeCta === "boolean" ? saved.includeCta : true,
    ctaText: typeof saved.ctaText === "string" && saved.ctaText.trim() ? saved.ctaText : null,
    ...(textStyle ? { textStyle } : {}),
  };
}
