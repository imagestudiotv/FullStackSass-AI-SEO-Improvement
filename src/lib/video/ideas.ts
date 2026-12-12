import "server-only";

import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { and, desc, eq, gte, inArray, isNotNull, ne, notInArray, or, sql } from "drizzle-orm";

import { anthropic, isAiConfigured, MODELS } from "@/lib/ai/client";
import { customerTitleSql, publicRevisionSql, publicFieldSql } from "@/lib/articles/review";
import { mainLanguageCode } from "@/lib/articles/translation-languages";
import { db } from "@/lib/db";
import { articles, brandVoice, videoIdeaBatches, videoIdeas, videoMedia, websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { PRICING, track } from "@/lib/usage";
import { normalizeLanguage } from "@/lib/websites/languages";

import { claimBatch, dailyBatch, dailyWritten, refundEmptyBatch, releaseBatch, utcDay, type BatchRow } from "./batches";
import {
  DAILY_BATCH_SIZE,
  EXTRA_BATCH_SIZE,
  isCreativeDirection,
  isIdeaCategory,
  isHookTechnique,
  isVideoFormat,
  PRODUCTION_BUDGET_USD,
  VIDEO_STYLES,
  VIRAL_TECHNIQUES,
  VOICES,
  type AudioMode,
  type EditorialImage,
  type BatchKind,
  type CostItem,
  type CostLedger,
  type CreativeDirection,
  type IdeaCategory,
  type IdeaOverrides,
  type MediaItem,
  type ProductionChoices,
  type ResolvedAudio,
  type ShotPlan,
  type VideoFormat,
  type VideoScript,
  type VideoStyle,
  type ViralTechnique,
} from "./formats";
import { assertsTrend, assessReview, checkClaims, isClaimHashtag, withoutClaimsOfTrendOrPromise } from "./review";
import { readVideoSettings, videoAccess, type VideoSettings } from "./settings";
import { batchCategories, durationFor, formatAt, type CategoryCounts } from "./strategy/allocation";
import { checkEditorialPreview } from "./preview-quality";
import { allowedDirections, assignDirections, buildPlan, enforceRecipes, isEditorialSlot, settleDirections, stableHash, type Slot } from "./strategy/creative";
import { addUses, MAX_IDEA_PICTURES, pictureKey, pictureUseKeys, picturesForIdea, plainScript, plainText, pointTitleMax, timesUsed, type SitePicture } from "./editorial-images";
import { collectSitePictures, type PictureSource } from "./editorial-pictures";
import { collectFreshPictures, type FreshPictureSource, type FreshRequest } from "./fresh-pictures";
import { withScenePicks, type FootagePicker } from "./footage/scene-picks-io";
import { lengthPlan, maxPointsFor, MIN_POINTS, TEMPLATE_MAX_POINTS } from "./strategy/duration";
import { canHook, hookQuery, hookTypeFor, withOneHook, withoutHooks } from "./strategy/hooks";
import { LEARNING_DAYS, learnFrom, NO_LEARNING, type Learning } from "./strategy/learning";
import { hookPick, hookPickKey, movesOffMadeClips, pickPovClip, POV_LENGTH, povClipsOffered, povLook, povScript, povSlots } from "./strategy/pov";
import { AI_POV_LIBRARY, type AiPovClip } from "./footage/ai-library";
import type { ClipUse, SiteClips } from "./footage/hooks";
import { hasFilesSql, todaysIdeasWhere } from "./lists";
import { cleanAltText } from "@/lib/social/capabilities";
import { ideaSchema, maxTokensFor, systemPrompt, userContent, type IdeaInput, type SlotBrief, type WrittenIdea } from "./strategy/prompt";

/**
 * A website's video ideas (client, 2026-10-29: "20 swipes like the reference
 * website"; 2026-11-12: a viral mix, genuinely different productions, free
 * extra batches). One model call writes a batch, from the website's live
 * articles (public content only: publicRevisionSql) and its profile and
 * Brand Voice. An idea is a script, a shot plan and production choices; it
 * is previewed in the browser, and only an approved one is made into a video
 * (lib/video/make.ts) for its credit.
 *
 *  - suggestVideoIdeas: the day's batch, topped up to DAILY_BATCH_SIZE (the
 *    morning job, a retry and the page opening never add more);
 *  - writeExtraBatch: one of the day's free extra batches, reserved first
 *    (lib/video/batches.ts);
 *  - rewriteIdea: one idea written again with its own overrides.
 *
 * What the batch is (categories, directions, formats, audio, length) is
 * planned before the model runs (lib/video/strategy); its answer is then
 * held to the variety, honesty and safety rules (lib/video/review.ts).
 */

export type { IdeaInput } from "./strategy/prompt";
export type SuggestVideoResult = { created: number; reason?: string };

const servicesOf = (site: { services: unknown }): string[] =>
  Array.isArray(site.services) ? site.services.filter((service): service is string => typeof service === "string" && service.trim() !== "") : [];

const listOf = (value: unknown, max: number): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim() !== "").slice(0, max) : [];

const clip = (text: string, max: number) => text.replace(/\s+/g, " ").trim().slice(0, max);

/** A script as the templates can show it: the right number of points, each text within its space. */
export function cleanScript(idea: Pick<WrittenIdea, "hook" | "points" | "proof" | "cta">, maxPoints = TEMPLATE_MAX_POINTS, titleMax = 48): VideoScript | null {
  const points = idea.points
    .filter((point) => point.title.trim())
    .slice(0, maxPoints)
    .map((point) => ({
      title: clip(point.title, titleMax),
      detail: clip(point.detail, 180),
      stat:
        point.stat && Number.isFinite(point.stat.value) && point.stat.value >= 0 && point.stat.value < 1e9
          ? { value: point.stat.value, suffix: clip(point.stat.suffix, 6), label: clip(point.stat.label, 40) }
          : null,
    }));
  const hook = clip(idea.hook, 80);
  if (points.length < MIN_POINTS || !hook) return null;
  return { hook, points, proof: clip(idea.proof, 160), cta: clip(idea.cta, 80) };
}

/** The caption with its hashtags, within every platform's limit (TikTok and Instagram: 2,200). Claim hashtags (#trending) are left out. */
export function captionText(caption: string, hashtags: string[]): string {
  const tags = [...new Set(hashtags.map((tag) => tag.replace(/[^\p{L}\p{N}_]/gu, "")).filter((tag) => tag && !isClaimHashtag(tag)))]
    .slice(0, 5)
    .map((tag) => `#${tag}`);
  return [clip(caption, 1500), tags.join(" ")].filter(Boolean).join("\n\n");
}

/** The original templates' styles: mostly the website's own, every fourth another one, so the others are seen too. */
export function styleFor(index: number, chosen: VideoStyle): VideoStyle {
  if (index % 4 !== 3) return chosen;
  const others = VIDEO_STYLES.filter((style) => style !== chosen);
  return others[Math.floor(index / 4) % others.length];
}

/** The format of the day's idea at `index` with every format allowed (formatAt with the settings' formats). */
export function formatFor(index: number): VideoFormat {
  return formatAt(index, ["reel", "carousel"]);
}

export type IdeaDeps = {
  write: typeof writeIdeas;
  /** The AI POV clips (client, 2026-11-21); tests inject their own. */
  povLibrary: readonly AiPovClip[];
  /** The website's own pictures for its editorial ideas (client, 2026-11-26; editorial-pictures.ts); tests inject their own. */
  pictures: PictureSource;
  /** A cover of its own for an editorial idea when every picture of the website is in use (fresh-pictures.ts); tests inject their own. */
  freshPictures: FreshPictureSource;
  /** The scenes' stock footage, chosen with the idea (client, 2026-12-03; footage/scene-picks.ts); tests inject their own. */
  footage: FootagePicker;
};

/* ---------------------------------------------------------------- material */

type Site = typeof websites.$inferSelect;

type Material = {
  settings: VideoSettings;
  /** The settings' audio with the legacy "no voice" read as Text + Music. */
  audioMode: AudioMode;
  live: { id: string; title: string; keyword: string | null; summary: string | null; imageUrl: string | null }[];
  ownMedia: MediaItem[];
  recentTitles: string[];
  recentRecipes: string[];
  recentDirections: Partial<Record<CreativeDirection, number>>;
  learning: Learning;
  profile: Record<string, unknown>;
  services: string[];
  /** The content language's English name, as the prompt reads it ("Romanian"). */
  languageName: string;
  /** The idea rows' language code ("ro"). */
  languageCode: string;
  /** The website's own pictures (copies of ours), articles' first: with MIN_EDITORIAL_PICTURES its non-viral ideas are editorial. */
  pictures: SitePicture[];
  /** How many of its ideas used each picture (readPictureUse): the least-used go first (client, 2026-12-03). */
  pictureUse: Map<string, number>;
};

async function readLearning(websiteId: string, now: Date): Promise<Learning> {
  const rows = await db
    .select({ direction: videoIdeas.direction, category: videoIdeas.category, techniques: videoIdeas.techniques, stats: videoIdeas.stats })
    .from(videoIdeas)
    .where(
      and(
        eq(videoIdeas.websiteId, websiteId),
        eq(videoIdeas.status, "posted"),
        isNotNull(videoIdeas.stats),
        gte(videoIdeas.postedAt, new Date(now.getTime() - LEARNING_DAYS * 86_400_000)),
      ),
    )
    .limit(200);
  return rows.length > 0 ? learnFrom(rows) : NO_LEARNING;
}

async function loadMaterial(site: Site, now: Date, pictureSource: PictureSource): Promise<Material> {
  const websiteId = site.id;
  const since = new Date(now.getTime() - 7 * 86_400_000);
  const [settings, live, own, recent, recipes, [voice], learning, pictureUse] = await Promise.all([
    readVideoSettings(websiteId),
    db
      .select({ id: articles.id, title: customerTitleSql, keyword: articles.targetKeyword, summary: publicFieldSql(articles.metaDescription, "metaDescription"), imageUrl: publicFieldSql(articles.imageUrl, "imageUrl") })
      .from(articles)
      .where(and(eq(articles.websiteId, websiteId), isNotNull(articles.publishedUrl), isNotNull(articles.firstLiveAt), sql`${publicRevisionSql}`))
      .orderBy(desc(articles.firstLiveAt))
      .limit(15),
    db.select().from(videoMedia).where(eq(videoMedia.websiteId, websiteId)).orderBy(desc(videoMedia.createdAt)).limit(12),
    db.select({ title: videoIdeas.title }).from(videoIdeas).where(eq(videoIdeas.websiteId, websiteId)).orderBy(desc(videoIdeas.createdAt)).limit(120),
    db
      .select({ recipe: sql<string | null>`${videoIdeas.plan}->>'recipe'`, direction: videoIdeas.direction })
      .from(videoIdeas)
      .where(and(eq(videoIdeas.websiteId, websiteId), gte(videoIdeas.createdAt, since)))
      .limit(400),
    db
      .select({ tone: brandVoice.tone, avoid: brandVoice.avoid, usps: brandVoice.usps, facts: brandVoice.facts })
      .from(brandVoice)
      .where(eq(brandVoice.websiteId, websiteId)),
    readLearning(websiteId, now),
    readPictureUse(websiteId, now),
  ]);
  // Never a failed batch for want of pictures: none = the usual directions.
  // Its industry, services and newest article keywords: the stock top-up's searches when it has few pictures of its own.
  const topics = [site.industry, ...servicesOf(site).slice(0, 2), ...live.slice(0, 3).map((article) => article.keyword)];
  const pictures = await pictureSource(site, topics).catch(() => [] as SitePicture[]);
  const recentDirections: Partial<Record<CreativeDirection, number>> = {};
  for (const row of recipes) if (isCreativeDirection(row.direction)) recentDirections[row.direction] = (recentDirections[row.direction] ?? 0) + 1;
  const services = servicesOf(site);
  const languageName = normalizeLanguage(site.language) ?? (site.language?.trim() || "English");
  return {
    settings,
    // A website that turned the voice off (before audio modes) keeps its videos without narration.
    audioMode: settings.voice === null ? "text_music" : settings.audioMode,
    live,
    ownMedia: own.map((item) => ({ url: item.url, kind: item.kind === "video" ? "video" : "image" })),
    recentTitles: recent.map((row) => row.title),
    recentRecipes: recipes.flatMap((row) => (row.recipe ? [row.recipe] : [])),
    recentDirections,
    learning,
    services,
    languageName,
    languageCode: mainLanguageCode(site.language),
    pictures,
    pictureUse,
    profile: {
      brandName: site.brandName,
      domain: site.domain,
      description: site.description,
      industry: site.industry,
      services,
      targetAudience: site.targetAudience,
      country: site.country,
      tone: voice?.tone ?? null,
      avoid: voice?.avoid ?? null,
      // Facts and selling points a person confirmed (Brand Voice): the only specifics about the business besides the articles.
      facts: listOf(voice?.facts, 12),
      sellingPoints: listOf(voice?.usps, 8),
      priorityTopics: settings.priorityTopics,
      tonePreset: settings.tonePreset,
    },
  };
}

/* ---------------------------------------------------------------- planning */

/** `pov`: a POV clip video slot (strategy/pov.ts; client, 2026-11-21). */
type PlannedSlot = Slot & { slot: number; index: number; techniques: ViralTechnique[]; pov: boolean };

/**
 * The chosen techniques, in turn, for the viral slots (trend-inspired only
 * while that switch is on; visual hooks only where a clip can open the video,
 * one at a time).
 */
function techniquesFor(settings: VideoSettings, viralIndex: number, weights: Learning["techniqueWeights"], format: VideoFormat): ViralTechnique[] {
  const chosen = settings.techniques.filter(
    (technique) => (technique !== "trend_inspired" || settings.trendInspired) && (!isHookTechnique(technique) || canHook(format, null)),
  );
  const pool = chosen.length > 0 ? chosen : (["curiosity_hooks", "myth_busting"] as ViralTechnique[]);
  // Learning puts the better techniques first in the turn; every chosen one still comes round.
  const ordered = [...pool].sort((a, b) => (weights[b] ?? 1) - (weights[a] ?? 1) || VIRAL_TECHNIQUES.indexOf(a) - VIRAL_TECHNIQUES.indexOf(b));
  const first = ordered[viralIndex % ordered.length];
  const second = ordered.length > 2 ? ordered[(viralIndex + 1 + Math.floor(viralIndex / ordered.length)) % ordered.length] : null;
  return withOneHook(second && second !== first ? [first, second] : [first]);
}

/**
 * The batch's slots: category, format and techniques; half of the viral reels
 * and Stories are POV clip videos (client, 2026-11-21: "POV clip: 5, others:
 * 5"), which never open on a visual hook.
 */
function planSlots(categories: IdeaCategory[], formatOffset: number, material: Material, povLibrary: readonly AiPovClip[]): PlannedSlot[] {
  let viral = 0;
  const formats = categories.map((_, index) => formatAt(formatOffset + index, material.settings.formats));
  const pov = povSlots(
    categories.map((category, index) => ({ category, format: formats[index] })),
    povLibrary,
  );
  return categories.map((category, index) => {
    const format = formats[index];
    const techniques = category === "viral" ? techniquesFor(material.settings, viral++, material.learning.techniqueWeights, format) : [];
    return {
      slot: index + 1,
      index: formatOffset + index,
      category,
      format,
      techniques: pov[index] ? withoutHooks(techniques) : techniques,
      pov: pov[index],
      editorial: !pov[index] && isEditorialSlot(category, material.pictures.length, format),
    };
  });
}

/** The batch's directions: assigned for the ideas, meme for the POV clip videos, which count apart (they have no alternatives). */
function planDirections(slots: PlannedSlot[], material: Material, seed: number): CreativeDirection[] {
  const assigned = assignDirections(
    slots.filter((slot) => !slot.pov),
    material.audioMode,
    { seed, weights: material.learning.directionWeights, recent: material.recentDirections },
  );
  let next = 0;
  return slots.map((slot) => (slot.pov ? "meme" : assigned[next++]));
}

/** The audio of an idea: fixed by the settings or the direction, or the writer's choice under Auto. Carousels have none. */
function resolveAudio(direction: CreativeDirection, format: VideoFormat, mode: AudioMode, written: ResolvedAudio | null): ResolvedAudio {
  if (format === "carousel") return "text_music";
  // Editorial: the words on the pictures and music, unless the customer asked for a voice (no voice cost by default).
  if (direction === "editorial") return mode === "voiceover" ? "voiceover" : "text_music";
  if (direction === "text_music") return "text_music";
  if (direction === "voiceover") return "voiceover";
  if (mode !== "auto") return mode;
  return written ?? "voiceover";
}

function briefs(slots: PlannedSlot[], directions: CreativeDirection[], material: Material): SlotBrief[] {
  return slots.map((slot, k) => {
    const direction = directions[k];
    if (slot.pov) {
      // A POV clip video: one line over the clip, music and no voice, no other direction.
      return { slot: slot.slot, category: slot.category, direction: "meme", alternatives: [], format: slot.format, audio: "text_music", techniques: slot.techniques, length: POV_LENGTH, pov: true };
    }
    const fixed: ResolvedAudio | "choose" =
      direction === "editorial"
        ? resolveAudio(direction, slot.format, material.audioMode, null)
        : slot.format === "carousel" || direction === "text_music" ? "text_music" : direction === "voiceover" ? "voiceover" : material.audioMode === "auto" ? "choose" : material.audioMode;
    return {
      slot: slot.slot,
      category: slot.category,
      direction,
      // A hook slot never switches to the animated templates: they have no clip to open on.
      alternatives: allowedDirections(slot.category, slot.format, material.audioMode, slot.editorial)
        .filter((other) => other !== direction && (other !== "animated" || !slot.techniques.some(isHookTechnique)))
        .slice(0, 2),
      format: slot.format,
      audio: fixed,
      techniques: slot.techniques,
      length: lengthPlan(durationFor(slot.format, material.settings.duration), fixed === "choose" ? "voiceover" : fixed, slot.format, direction),
      pov: false,
    };
  });
}

/**
 * The POV clips the writer picks from, when the batch has a POV slot (client,
 * 2026-11-21): only the website's next ones in its clip order (client,
 * 2026-11-26: "We don't want same client to having same clips").
 */
const povClipsFor = (slots: PlannedSlot[], library: readonly AiPovClip[], clips: SiteClips) =>
  povClipsOffered(slots.filter((slot) => slot.pov).length, library, clips.pov);

function writerStrategy(settings: VideoSettings): IdeaInput["strategy"] {
  return {
    goal: settings.goal,
    tonePreset: settings.tonePreset,
    humor: settings.humor,
    allowControversial: settings.allowControversial,
    strongLanguage: settings.strongLanguage,
    trendInspired: settings.trendInspired,
    priorityTopics: settings.priorityTopics,
    includeCta: settings.includeCta,
    defaultCta: settings.defaultCta,
    narration: settings.narration,
  };
}

/* --------------------------------------------------------------- composing */

type Usage = { inputTokens: number; outputTokens: number; model: string };

/** What a writer call cost: measured from its tokens and the price table, or estimated at the generation model's price when the model is not in it. */
export function usageCost(usage: Usage): { usd: number; basis: "measured" | "estimated" } {
  const known = PRICING.llm[usage.model as keyof typeof PRICING.llm];
  const price = known ?? PRICING.llm["claude-sonnet-5"];
  const usd = (usage.inputTokens / 1000) * price.inputPer1k + (usage.outputTokens / 1000) * price.outputPer1k;
  return { usd, basis: known ? "measured" : "estimated" };
}

export function planningLedger(cost: { usd: number; basis: "measured" | "estimated" }, ideas: number, now: Date, earlier?: CostLedger | null): CostLedger {
  const item: CostItem = { kind: "planning", provider: "anthropic", usd: Number((cost.usd / Math.max(1, ideas)).toFixed(6)), basis: cost.basis, attempt: 0, at: now.toISOString() };
  return {
    budgetUsd: earlier?.budgetUsd ?? PRODUCTION_BUDGET_USD,
    reservedUsd: earlier?.reservedUsd ?? 0,
    items: [...(earlier?.items ?? []), item],
  };
}

type Composed = {
  slot: PlannedSlot;
  written: WrittenIdea;
  script: VideoScript;
  title: string;
  direction: CreativeDirection;
  /** An editorial idea's own cover when the website's pictures were all in use (addFreshPictures). */
  fresh?: SitePicture;
};

/** The writer's ideas matched to their slots and checked; an idea that claims a trend, repeats or does not fit is left out. */
function acceptIdeas(ideas: WrittenIdea[], slots: PlannedSlot[], planned: CreativeDirection[], material: Material, seenTitles: Set<string>): Composed[] {
  const bySlot = new Map<number, WrittenIdea>();
  ideas.forEach((idea, order) => {
    const key = Number.isInteger(idea.slot) && slots.some((slot) => slot.slot === idea.slot) ? idea.slot : slots[order]?.slot;
    if (key !== undefined && !bySlot.has(key)) bySlot.set(key, idea);
  });
  const hooks = new Set<string>();
  const accepted: { slot: PlannedSlot; written: WrittenIdea; k: number }[] = [];
  slots.forEach((slot, k) => {
    const written = bySlot.get(slot.slot);
    if (written) accepted.push({ slot, written, k });
  });
  // A POV clip video stays a meme; the other ideas' directions are settled among themselves.
  const regular = accepted.filter(({ slot }) => !slot.pov);
  const settledRegular = settleDirections(
    regular.map(({ slot }) => slot),
    regular.map(({ k }) => planned[k]),
    regular.map(({ written }) => (isCreativeDirection(written.direction) ? written.direction : null)),
    material.audioMode,
  );
  let next = 0;
  const settled = accepted.map(({ slot }): CreativeDirection => (slot.pov ? "meme" : settledRegular[next++]));
  return accepted.flatMap(({ slot, written }, j) => {
    const checked = checkIdea(written, slot, settled[j], seenTitles, hooks);
    return checked ? [checked] : [];
  });
}

/**
 * One written idea held to its slot: a script that fits, a new title and hook,
 * no trend claim in what is shown big. A POV clip video's script is its POV
 * line and closing line only: no points, no proof (client, 2026-11-21).
 */
function checkIdea(written: WrittenIdea, slot: PlannedSlot, direction: CreativeDirection, seenTitles: Set<string>, hooks: Set<string>): Composed | null {
  const raw = slot.pov ? povScript(written) : cleanScript(written, maxPointsFor(direction, slot.format), pointTitleMax(direction));
  // The *highlight* marks are an editorial video's alone (editorial-images.ts); a title never has them.
  const script = raw && direction !== "editorial" ? plainScript(raw) : raw;
  const title = clip(plainText(written.title ?? ""), 90);
  if (!script || !title || seenTitles.has(title.toLowerCase())) return null;
  // Left out rather than rewritten into something odd.
  if ([title, script.hook, ...script.points.map((point) => point.title)].some(assertsTrend)) return null;
  const hookKey = script.hook.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  if (hooks.has(hookKey)) return null;
  hooks.add(hookKey);
  seenTitles.add(title.toLowerCase());
  return { slot, written, script, title, direction };
}

/** The slot's techniques the idea says it used (all of them when it names none); none for a non-viral idea. */
function usedTechniques(slot: PlannedSlot, written: WrittenIdea): ViralTechnique[] {
  if (slot.category !== "viral") return [];
  const used = (Array.isArray(written.techniques) ? written.techniques : []).filter((technique) => slot.techniques.includes(technique));
  return used.length > 0 ? used : slot.techniques;
}

type RowContext = {
  websiteId: string;
  day: string;
  batchId: string | null;
  now: Date;
  material: Material;
  seed: number;
  ledger: (count: number) => CostLedger;
  /** The AI POV clips (client, 2026-11-21). */
  povLibrary: readonly AiPovClip[];
  /** The clips the website already used, read once per batch (readSiteClips; client, 2026-11-26). */
  clips: SiteClips;
};

function composeRows(composed: Composed[], context: RowContext): (typeof videoIdeas.$inferInsert)[] {
  const { material } = context;
  const { settings } = material;
  const pictures = material.live.flatMap((article) => (article.imageUrl ? [article.imageUrl] : []));
  // One POV clip per POV clip video, none twice in a batch, in the website's clip order; a POV idea without a clip is left out.
  const usedPov = new Set<string>();
  // The pictures' uses, this batch's ideas counted as they take theirs: no two ideas open on the same picture (client, 2026-12-03).
  const pictureUse = new Map(material.pictureUse);
  const parts = composed.flatMap((item) => {
    const { slot, written, script } = item;
    const povClip = slot.pov ? pickPovClip(written.povClip ?? null, script.hook, usedPov, context.povLibrary, context.clips.pov) : null;
    if (slot.pov && !povClip) return [];
    if (povClip) usedPov.add(povClip);
    const direction: CreativeDirection = povClip ? "meme" : item.direction;
    const article = written.article && written.article >= 1 ? material.live[written.article - 1] : undefined;
    const techniques = usedTechniques(slot, written);
    // A visual hook opens on a stock clip: the writer's search words when safe, else a safe one of its type.
    const hookType = povClip ? null : hookTypeFor(techniques, slot.format, direction);
    const hook = hookType ? { type: hookType, query: hookQuery(hookType, written.visualHook?.clip, stableHash(item.title)) } : null;
    // A POV clip video has music and no voice.
    const audio: ResolvedAudio = povClip
      ? "text_music"
      : resolveAudio(direction, slot.format, material.audioMode, written.audio === "text_music" || written.audio === "voiceover" ? written.audio : null);
    const production: ProductionChoices = {
      audio,
      narration: settings.narration,
      captionStyle: settings.captionStyle,
      music: settings.musicDirection,
      duration: durationFor(slot.format, settings.duration),
      showHook: settings.showHook,
      // A Viral idea has no closing line (client, 2026-11-23: "delete also the Closing line part completely");
      // a video ending on its clip never can (formats.ts endsOnClip), the others' switch is in the editor.
      includeCta: settings.includeCta && slot.category !== "viral",
      ctaText: settings.includeCta && slot.category !== "viral" ? settings.defaultCta : null,
    };
    // A POV clip video's one scene is its clip, with the POV line on top.
    const shows = povClip ? context.povLibrary.find((clip) => clip.id === povClip)?.shows ?? item.title : null;
    const scenes = shows !== null ? [{ query: shows, kind: "video" as const, overlay: script.hook, reaction: null }] : Array.isArray(written.scenes) ? written.scenes : [];
    // An editorial idea's pictures: its article's first, then the website's others (client, 2026-11-26).
    const picked = direction === "editorial" ? editorialPictures(item, material, article, pictureUse) : null;
    // Laid out as the video will be before it is shown: pictures that would look bad moved or left out (client, 2026-12-02).
    const checked = picked ? checkEditorialPreview({ script, production, format: slot.format, images: picked }) : null;
    if (checked && checked.issues.length > 0) console.info("[video] the preview check changed an idea", { title: item.title, issues: checked.issues });
    const images = checked ? checked.images : null;
    if (images) addUses(pictureUse, images);
    const shownScript = checked ? checked.script : script;
    const planFor = (variant?: { pacing: number; transitions: number; mood: number }): ShotPlan => {
      const plan = buildPlan({
        direction,
        format: slot.format,
        script: shownScript,
        scenes,
        captionStyle: production.captionStyle,
        music: production.music,
        ownMedia: material.ownMedia.length > 0,
        articlePicture: Boolean(article?.imageUrl),
        variant,
        fallbackQuery: item.title,
        hook,
        images,
      });
      // Its own recipe, so the variety rules never count it as one of the memes.
      return povClip ? { ...plan, recipe: `${plan.recipe}|pov` } : plan;
    };
    return { item: { ...item, direction, script: shownScript }, article, audio, production, planFor, techniques, povClip, hookType: hook?.type ?? null, hookQuery: hook?.query ?? "", images };
  });
  const plans = enforceRecipes(parts, (part) => part.planFor(), (part, variant) => part.planFor(variant), material.recentRecipes, context.seed);
  const ledger = context.ledger(parts.length);
  // Hook clips are chosen now, so the idea's preview plays the clip the video is made with (client, 2026-11-21).
  const usedHooks = new Set<string>();

  return parts.map((part, j) => {
    const { item, article, audio, production, techniques, povClip } = part;
    const { slot, written, script, direction } = item;
    const plan: ShotPlan = { ...plans[j] };
    if (povClip) plan.povClip = { id: povClip, ...povLook(stableHash(item.title)) };
    if (part.hookType) {
      const pick = hookPick(part.hookType, part.hookQuery, stableHash(item.title), usedHooks, undefined, undefined, context.clips.hooks);
      if (pick) usedHooks.add(hookPickKey(pick));
      plan.hookClip = { type: part.hookType, pick };
    }
    const index = slot.index;
    const caption = captionText(plainText(withoutClaimsOfTrendOrPromise(written.caption) ?? ""), Array.isArray(written.hashtags) ? written.hashtags : []);
    const claims = checkClaims((Array.isArray(written.claims) ? written.claims : []).map((claim) => ({ ...claim, text: plainText(claim.text) })), {
      articles: material.live.map((article) => [article.title, article.keyword, article.summary].filter(Boolean).join(" ")),
      profile: JSON.stringify(material.profile),
    });
    const review = assessReview(
      { content: { script, caption, plan, production }, claims, controversial: Boolean(written.controversial), sensitive: Boolean(written.sensitive), techniques },
      settings,
    );
    // Its article's picture first, then the customer's own, then the website's others.
    const media: MediaItem[] = [
      ...(article?.imageUrl ? [{ url: article.imageUrl, kind: "image" as const }] : []),
      ...material.ownMedia.slice(index % Math.max(1, material.ownMedia.length)).concat(material.ownMedia).slice(0, 3),
      ...pictures.filter((url) => url !== article?.imageUrl).slice(index % 5, (index % 5) + 3).map((url) => ({ url, kind: "image" as const })),
    ].slice(0, 5);
    // An editorial idea shows its own pictures (the copies in plan.images), nothing else.
    const ideaMedia: MediaItem[] = part.images ? part.images.map((image) => ({ url: image.url, kind: "image" as const })) : media;
    return {
      websiteId: context.websiteId,
      day: context.day,
      batchId: context.batchId,
      format: slot.format,
      // The original templates' style for animated videos; the others keep the website's style for their brand look.
      style: direction === "animated" ? styleFor(index, settings.style) : settings.style,
      language: material.languageCode,
      title: item.title,
      script,
      caption,
      // A Pin's alt text, written with the caption (2026-12-12): sent only with the Admin switch pinterest_alt_text.
      altText: typeof written.altText === "string" ? cleanAltText(plainText(written.altText)) || null : null,
      articleId: article?.id ?? null,
      media: ideaMedia,
      // The legacy columns follow the production choice: no narration, no voice.
      voice: audio === "voiceover" ? (settings.voice ?? VOICES[0]) : null,
      captions: settings.captions,
      musicTrack: production.music === "none" ? "none" : null,
      category: slot.category,
      direction,
      why: slot.category === "viral" ? (withoutClaimsOfTrendOrPromise(written.why ? plainText(written.why) : null)?.slice(0, 240) ?? null) : null,
      techniques,
      plan,
      production,
      claims,
      reviewStatus: review.reviewStatus,
      reviewReasons: review.reviewReasons,
      cost: ledger,
      createdAt: context.now,
      updatedAt: context.now,
    };
  });
}

/** One batch: plan, write (no transaction open), compose. */
async function writeBatchIdeas(
  site: Site,
  material: Material,
  categories: IdeaCategory[],
  formatOffset: number,
  seed: number,
  deps: IdeaDeps,
  meta: { kind: BatchKind; batchId: string | null; day: string; now: Date },
): Promise<(typeof videoIdeas.$inferInsert)[]> {
  const { write, povLibrary } = deps;
  const base = planSlots(categories, formatOffset, material, povLibrary);
  const planned = planDirections(base, material, seed);
  // A slot planned as the animated templates keeps its other techniques: no clip to open on.
  const slots = base.map((slot, k) =>
    canHook(slot.format, planned[k]) ? slot : { ...slot, techniques: slot.category === "viral" ? withoutHooks(slot.techniques) : slot.techniques },
  );
  // The clips the website already used, once for the batch (client, 2026-11-26).
  const clips = await readSiteClips(site.id);
  const { ideas, usage } = await write({
    count: slots.length,
    language: material.languageName,
    profile: material.profile,
    articles: material.live.map((article) => ({ title: article.title, keyword: article.keyword, summary: article.summary })),
    avoidTitles: material.recentTitles,
    slots: briefs(slots, planned, material),
    strategy: writerStrategy(material.settings),
    learning: material.learning.summary,
    povClips: povClipsFor(slots, povLibrary, clips),
  });
  const cost = usageCost(usage);
  await track(site.organizationId, {
    kind: "llm",
    websiteId: site.id,
    provider: "anthropic",
    model: usage.model,
    quantity: usage.inputTokens + usage.outputTokens,
    costUsd: cost.basis === "measured" ? cost.usd : undefined,
    metadata: { purpose: "video_ideas", ideas: slots.length, batchId: meta.batchId, kind: meta.kind },
  });
  const seen = new Set(material.recentTitles.map((title) => title.toLowerCase()));
  const composed = await addFreshPictures(site, acceptIdeas(ideas, slots, planned, material, seen), material, deps.freshPictures);
  return composeRows(composed, {
    websiteId: site.id,
    day: meta.day,
    batchId: meta.batchId,
    now: meta.now,
    material,
    seed,
    ledger: (count) => planningLedger(cost, count, meta.now),
    povLibrary,
    clips,
  });
}

/** The writer and the POV clips, the real ones unless a test gives its own. */
const depsOf = (deps: Partial<IdeaDeps>): IdeaDeps => ({
  write: deps.write ?? writeIdeas,
  povLibrary: deps.povLibrary ?? AI_POV_LIBRARY,
  pictures: deps.pictures ?? collectSitePictures,
  freshPictures: deps.freshPictures ?? collectFreshPictures,
  footage: deps.footage ?? withScenePicks,
});

async function readySite(websiteId: string): Promise<{ site: Site } | { reason: string }> {
  const [site] = await db.select().from(websites).where(eq(websites.id, websiteId));
  if (!site || site.status !== "ready") return { reason: "website not ready" };
  if ((await videoAccess(websiteId)) === "none") return { reason: "no plan" };
  if (!isAiConfigured()) return { reason: "AI is not configured" };
  return { site };
}

/**
 * Stores a batch's ideas and closes it, in one short transaction. Nothing is
 * stored when the batch is no longer this job's (it expired meanwhile).
 */
async function storeBatch(batch: BatchRow, rows: (typeof videoIdeas.$inferInsert)[], created: number, now: Date): Promise<number> {
  try {
    return await db.transaction(async (tx) => {
      const [closed] = await tx
        .update(videoIdeaBatches)
        .set({ status: created > 0 ? "done" : "failed", created, error: created > 0 ? null : "no usable ideas", finishedAt: now, updatedAt: now })
        .where(and(eq(videoIdeaBatches.id, batch.id), eq(videoIdeaBatches.status, "writing")))
        .returning({ id: videoIdeaBatches.id });
      if (!closed) throw new Error("batch no longer writing");
      if (rows.length > 0) await tx.insert(videoIdeas).values(rows);
      return rows.length;
    });
  } catch (error) {
    if (error instanceof Error && error.message === "batch no longer writing") return 0;
    throw error;
  }
}

export type JobOptions = {
  /** This run is the job's retry (it may take a batch a crashed try left writing). */
  retry?: boolean;
  /** This run is the job's last attempt: a failure fails the batch. */
  final?: boolean;
};

/** The day's ideas, topped up to DAILY_BATCH_SIZE; extra batches never count towards them. */
export async function suggestVideoIdeas(
  websiteId: string,
  now: Date = new Date(),
  deps: Partial<IdeaDeps> = {},
  options: JobOptions = {},
): Promise<SuggestVideoResult> {
  const resolved = depsOf(deps);
  const ready = await readySite(websiteId);
  if ("reason" in ready) return { created: 0, reason: ready.reason };
  const { site } = ready;

  const day = utcDay(now);
  const written = await dailyWritten(websiteId, day);
  const wanted = DAILY_BATCH_SIZE - written;
  if (wanted <= 0) return { created: 0, reason: "the day has its ideas" };
  const batch = await dailyBatch(websiteId, now);
  const claimed = await claimBatch(batch.id, now, options);
  if (!claimed) return { created: 0, reason: "busy" };

  try {
    const material = await loadMaterial(site, now, resolved.pictures);
    const existing = await db
      .select({ category: videoIdeas.category, n: sql<number>`count(*)::int` })
      .from(videoIdeas)
      .leftJoin(videoIdeaBatches, eq(videoIdeas.batchId, videoIdeaBatches.id))
      .where(and(eq(videoIdeas.websiteId, websiteId), eq(videoIdeas.day, day), sql`(${videoIdeas.batchId} is null or ${videoIdeaBatches.slot} = 0)`))
      .groupBy(videoIdeas.category);
    const counts: Partial<CategoryCounts> = {};
    for (const row of existing) if (isIdeaCategory(row.category)) counts[row.category] = Number(row.n);
    const categories = batchCategories({
      kind: "daily",
      viralMix: material.settings.viralMix,
      goal: material.settings.goal,
      services: material.services.length,
      existing: written > 0 ? counts : undefined,
      wanted,
    });
    const seed = stableHash(`${websiteId}:${day}:0:${written}`);
    const fresh = (await writeBatchIdeas(site, material, categories, written, seed, resolved, { kind: "daily", batchId: batch.id, day, now })).slice(0, wanted);
    // Each scene's footage chosen now, so the preview shows it (client, 2026-12-03).
    const rows = await resolved.footage(fresh, websiteId);
    const stored = await storeBatch(claimed, rows, written + rows.length, now);
    return { created: stored };
  } catch (error) {
    await releaseBatch(batch.id, error instanceof Error ? error.message : "failed", options.final ?? true, now);
    throw error;
  }
}

/** One of the day's extra batches, reserved by requestVideoIdeas (lib/video/batches.ts). */
export async function writeExtraBatch(
  batchId: string,
  now: Date = new Date(),
  deps: Partial<IdeaDeps> = {},
  options: JobOptions = {},
): Promise<SuggestVideoResult> {
  const resolved = depsOf(deps);
  const [batch] = await db.select().from(videoIdeaBatches).where(eq(videoIdeaBatches.id, batchId));
  if (!batch || batch.slot === 0) return { created: 0, reason: "not an extra batch" };
  const ready = await readySite(batch.websiteId);
  if ("reason" in ready) {
    await db
      .update(videoIdeaBatches)
      .set({ status: "failed", error: ready.reason, finishedAt: now, updatedAt: now })
      .where(and(eq(videoIdeaBatches.id, batchId), eq(videoIdeaBatches.status, "reserved")));
    // Paid for and never written: the credits come back.
    await refundEmptyBatch(batchId, now);
    return { created: 0, reason: ready.reason };
  }
  const claimed = await claimBatch(batchId, now, options);
  if (!claimed) return { created: 0, reason: "not to be written" };
  const kind = (["mixed", "viral", "website"] as const).find((k) => k === claimed.kind) ?? "mixed";
  try {
    const material = await loadMaterial(ready.site, now, resolved.pictures);
    const categories = batchCategories({ kind, viralMix: material.settings.viralMix, goal: material.settings.goal, services: material.services.length });
    const offset = DAILY_BATCH_SIZE + (claimed.slot - 1) * EXTRA_BATCH_SIZE;
    const seed = stableHash(`${claimed.websiteId}:${claimed.day}:${claimed.slot}:${claimed.attempts}`);
    const rows = await resolved.footage(
      (await writeBatchIdeas(ready.site, material, categories, offset, seed, resolved, { kind, batchId, day: claimed.day, now })).slice(0, claimed.size),
      claimed.websiteId,
    );
    // Nothing usable: the job tries again while it has an attempt left.
    if (rows.length === 0 && !(options.final ?? true)) throw new Error("no usable ideas");
    const stored = await storeBatch(claimed, rows, rows.length, now);
    // No usable idea on the last attempt: the batch failed, and what it cost comes back.
    if (stored === 0) await refundEmptyBatch(batchId, now);
    return { created: stored };
  } catch (error) {
    await releaseBatch(batchId, error instanceof Error ? error.message : "failed", options.final ?? true, now);
    throw error;
  }
}

/**
 * Writes one idea again (its own overrides of audience, tone and words to
 * avoid; same category, format and production), for the rewrite action -
 * which counts the day's free rewrites first.
 */
export async function rewriteIdea(websiteId: string, ideaId: string, now: Date = new Date(), deps: Partial<IdeaDeps> = {}): Promise<{ ok: boolean; reason?: string }> {
  const { write, povLibrary, pictures, footage } = depsOf(deps);
  const ready = await readySite(websiteId);
  if ("reason" in ready) return { ok: false, reason: ready.reason };
  const [row] = await db.select().from(videoIdeas).where(and(eq(videoIdeas.id, ideaId), eq(videoIdeas.websiteId, websiteId)));
  if (!row || !["new", "failed"].includes(row.status)) return { ok: false, reason: "already_handled" };
  const loaded = await loadMaterial(ready.site, now, pictures);
  const category: IdeaCategory = isIdeaCategory(row.category) ? row.category : "educational";
  const format: VideoFormat = isVideoFormat(row.format) ? row.format : "reel";
  const direction: CreativeDirection = isCreativeDirection(row.direction) ? row.direction : "animated";
  const production = (row.production as ProductionChoices | null) ?? null;
  const audio: ResolvedAudio = production?.audio ?? (row.voice ? "voiceover" : "text_music");
  const techniques = (row.techniques ?? []).filter((t): t is ViralTechnique => (VIRAL_TECHNIQUES as readonly string[]).includes(t));
  const overrides = (row.overrides ?? {}) as IdeaOverrides;
  const chosen = category === "viral" && techniques.length === 0 ? techniquesFor(loaded.settings, 0, {}, format) : techniques;
  // A POV clip video is rewritten as one (client, 2026-11-21), while there are clips to pick from.
  const povClip = (row.plan as ShotPlan | null)?.povClip ?? null;
  const pov = Boolean(povClip) && povLibrary.length > 0;
  const fitted = pov || !canHook(format, direction) ? (category === "viral" ? withoutHooks(chosen) : chosen) : withOneHook(chosen);
  // An editorial idea stays one; with no pictures to collect now it keeps the ones it had.
  const editorial = !pov && direction === "editorial";
  const kept = ((row.plan as ShotPlan | null)?.images ?? []).map((image) => ({ ...image, articleId: row.articleId }));
  const material: Material = editorial && loaded.pictures.length === 0 ? { ...loaded, pictures: kept } : loaded;
  const slot: PlannedSlot = { slot: 1, index: 0, category, format, techniques: fitted, pov, editorial };
  const brief: SlotBrief = pov
    ? { slot: 1, category, direction: "meme", alternatives: [], format, audio: "text_music", techniques: slot.techniques, length: POV_LENGTH, pov: true }
    : {
        slot: 1,
        category,
        direction,
        alternatives: [],
        format,
        audio: format === "carousel" ? "text_music" : audio,
        techniques: slot.techniques,
        length: lengthPlan(production?.duration ?? durationFor(format, material.settings.duration), audio, format, direction),
        pov: false,
      };
  // The clips the website used, this idea's own left out: it may keep its clip while no other idea of the website has it (client, 2026-11-26).
  const clips = await readSiteClips(websiteId, ideaId);
  const { ideas, usage } = await write({
    count: 1,
    language: material.languageName,
    profile: material.profile,
    articles: material.live.map((article) => ({ title: article.title, keyword: article.keyword, summary: article.summary })),
    avoidTitles: material.recentTitles.filter((title) => title !== row.title),
    slots: [brief],
    strategy: writerStrategy({ ...material.settings, tonePreset: overrides.tonePreset ?? material.settings.tonePreset }),
    learning: [],
    rewrite: { title: row.title, hook: (row.script as VideoScript).hook, overrides },
    povClips: povClipsFor([slot], povLibrary, clips),
  });
  const cost = usageCost(usage);
  await track(ready.site.organizationId, {
    kind: "llm",
    websiteId,
    provider: "anthropic",
    model: usage.model,
    quantity: usage.inputTokens + usage.outputTokens,
    costUsd: cost.basis === "measured" ? cost.usd : undefined,
    metadata: { purpose: "video_rewrite", ideaId },
  });
  // The idea's own production stays: only its words, shots and claims are new.
  const materialForIdea: Material = { ...material, audioMode: audio === "text_music" ? "text_music" : "voiceover" };
  // A rewritten POV clip video keeps its clip unless the writer picked another.
  const written = ideas[0] && pov ? { ...ideas[0], povClip: ideas[0].povClip ?? povClip?.id ?? null } : ideas[0];
  const checked = written ? checkIdea(written, slot, pov ? "meme" : direction, new Set(), new Set()) : null;
  if (!checked) return { ok: false, reason: "bad_script" };
  const composed = [checked];
  const others = material.recentRecipes.filter((recipe) => recipe !== (row.plan as ShotPlan | null)?.recipe);
  const [composedRow] = composeRows(composed, {
    websiteId,
    day: row.day,
    batchId: row.batchId,
    now,
    material: { ...materialForIdea, recentRecipes: others },
    seed: stableHash(`${ideaId}:${now.toISOString()}`),
    ledger: () => planningLedger(cost, 1, now, row.cost as CostLedger | null),
    povLibrary,
    clips,
  });
  if (!composedRow) return { ok: false, reason: "bad_script" };
  // Its scenes' footage chosen again for the new shots, the other ideas' kept off.
  const [next] = await footage([composedRow], websiteId, ideaId);
  const [updated] = await db
    .update(videoIdeas)
    .set({
      title: next.title,
      script: next.script,
      caption: next.caption,
      altText: next.altText ?? null,
      articleId: next.articleId,
      plan: next.plan,
      claims: next.claims,
      why: next.why,
      techniques: next.techniques,
      reviewStatus: next.reviewStatus,
      reviewReasons: next.reviewReasons,
      reviewedHash: null,
      reviewedBy: null,
      reviewedAt: null,
      cost: next.cost,
      // Its earlier voice no longer matches the words.
      voiceUrl: null,
      timing: null,
      durationMs: null,
      updatedAt: now,
    })
    .where(and(eq(videoIdeas.id, ideaId), inArray(videoIdeas.status, ["new", "failed"])))
    .returning({ id: videoIdeas.id });
  return updated ? { ok: true } : { ok: false, reason: "already_handled" };
}

/* ------------------------------------------------- a website's clip order */

/**
 * An idea that made a video, or is being made into one: it holds its clip for
 * good. A deleted video counts by its files or its posting (deleteVideo keeps
 * those columns); an approval undone or deleted before its make never does.
 */
const madeSql = sql`(${videoIdeas.status} in ('approved', 'making', 'ready', 'draft', 'scheduled', 'posting', 'posted') or ${videoIdeas.postedAt} is not null or ${hasFilesSql})`;

/**
 * The clips a website has used (client, 2026-11-26: "We don't want same
 * client to having same clips"), with the last time it did and whether it
 * made a video with one, in one query on video_ideas. Every idea whose plan
 * holds a clip counts - written, waiting, made, scheduled or posted - except
 * one skipped or deleted that was never made: that clip is free again. An
 * idea left out (`exceptIdeaId`) is the one being rewritten.
 */
/**
 * An editorial idea's pictures (client, 2026-11-26: its article's first, then
 * the website's others), the ones its website's ideas used least first
 * (client, 2026-12-03) - and its own fresh cover, when it got one, before them.
 */
function editorialPictures(
  item: Composed,
  material: Pick<Material, "pictures">,
  article: { id: string; keyword: string | null } | undefined,
  used: ReadonlyMap<string, number>,
): EditorialImage[] {
  const picked = picturesForIdea(material.pictures, article?.id ?? null, item.slot.index, undefined, `${item.title} ${article?.keyword ?? ""}`, used);
  if (!item.fresh) return picked;
  const fresh = item.fresh;
  // The plan's pictures never carry the pool's articleId (picturesForIdea).
  const cover: EditorialImage = { url: fresh.url, alt: fresh.alt, source: fresh.source, pageUrl: fresh.pageUrl, width: fresh.width, height: fresh.height, ...(fresh.graphic ? { graphic: true } : {}), ...(fresh.credit ? { credit: fresh.credit } : {}) };
  return [cover, ...picked.filter((picture) => pictureKey(picture.url) !== pictureKey(fresh.url))].slice(0, MAX_IDEA_PICTURES);
}

/** The article an idea is about (its writer's number, 1-based), as composeRows reads it. */
const articleOf = (written: WrittenIdea, material: Pick<Material, "live">) => (written.article && written.article >= 1 ? material.live[written.article - 1] : undefined);

/**
 * The batch's editorial ideas whose cover would be a picture another idea of
 * the website already has - every picture of its pool is in use - each get a
 * picture of their own (fresh-pictures.ts: a stock photo searched for it,
 * else one RepGet makes). The batch is walked in composeRows' order with the
 * same counting, so the ones asked for are the ones that need it. Never fails
 * the batch: without fresh pictures the ideas keep the least-used ones.
 */
async function addFreshPictures(site: Site, composed: Composed[], material: Material, source: FreshPictureSource): Promise<Composed[]> {
  if (material.pictures.length === 0) return composed;
  const used = new Map(material.pictureUse);
  const requests: FreshRequest[] = [];
  for (const item of composed) {
    if (item.direction !== "editorial" || item.slot.pov) continue;
    const article = articleOf(item.written, material);
    const picked = editorialPictures(item, material, article, used);
    const cover = picked[0];
    if (!cover || timesUsed(cover, used) > 0) requests.push({ key: String(item.slot.slot), title: item.title, keyword: article?.keyword ?? null });
    addUses(used, picked);
  }
  if (requests.length === 0) return composed;
  const found = await source(site, requests, used).catch((error: unknown) => {
    console.error("[video] no fresh pictures for the batch", { websiteId: site.id, error: error instanceof Error ? error.message : error });
    return new Map<string, SitePicture>();
  });
  return composed.map((item) => {
    const fresh = found.get(String(item.slot.slot));
    return fresh ? { ...item, fresh } : item;
  });
}

/** How long a picture counts as used by an idea. */
const PICTURE_USE_DAYS = 180;

/**
 * How many of a website's ideas used each picture (plan.images), by
 * pictureUseKeys: every idea of the last PICTURE_USE_DAYS but the ones skipped
 * or deleted - a picture only a discarded idea had is free again.
 */
export async function readPictureUse(websiteId: string, now: Date = new Date(), executor: Executor = db): Promise<Map<string, number>> {
  const since = new Date(now.getTime() - PICTURE_USE_DAYS * 86_400_000);
  const result = await executor.execute(sql`
    select e->>'url' as url, e->'credit'->>'provider' as provider, e->'credit'->>'providerId' as "providerId", count(*)::int as n
    from ${videoIdeas} i
    cross join lateral jsonb_array_elements(case when jsonb_typeof(i.plan->'images') = 'array' then i.plan->'images' else '[]'::jsonb end) as e
    where i.website_id = ${websiteId}
      and i.status not in ('skipped', 'deleted')
      and i.created_at >= ${since.toISOString()}::timestamp
      and e->>'url' is not null
    group by 1, 2, 3`);
  const rows = (Array.isArray(result) ? result : (result as { rows: unknown[] }).rows) as { url: string; provider: string | null; providerId: string | null; n: number }[];
  const use = new Map<string, number>();
  for (const row of rows) {
    const credit = row.provider && row.providerId ? { provider: row.provider, providerId: row.providerId } : null;
    for (const key of pictureUseKeys({ url: row.url, credit })) use.set(key, (use.get(key) ?? 0) + Number(row.n));
  }
  return use;
}

export async function readSiteClips(websiteId: string, exceptIdeaId?: string, executor: Executor = db): Promise<SiteClips> {
  const povId = sql<string | null>`${videoIdeas.plan}->'povClip'->>'id'`;
  const hookProvider = sql<string | null>`${videoIdeas.plan}->'hookClip'->'pick'->>'provider'`;
  const hookId = sql<string | null>`${videoIdeas.plan}->'hookClip'->'pick'->>'id'`;
  const rows = await executor
    .select({
      povId,
      hookProvider,
      hookId,
      lastUsedAt: sql<number>`(extract(epoch from max(greatest(${videoIdeas.createdAt}, ${videoIdeas.approvedAt}))) * 1000)::float8`,
      made: sql<boolean>`bool_or(${madeSql})`,
    })
    .from(videoIdeas)
    .where(
      and(
        eq(videoIdeas.websiteId, websiteId),
        exceptIdeaId ? ne(videoIdeas.id, exceptIdeaId) : undefined,
        or(sql`${povId} is not null`, sql`${hookId} is not null`),
        or(notInArray(videoIdeas.status, ["skipped", "deleted"]), madeSql),
      ),
    )
    .groupBy(sql`1`, sql`2`, sql`3`);
  const pov = new Map<string, ClipUse>();
  const hooks = new Map<string, ClipUse>();
  const add = (map: Map<string, ClipUse>, key: string, use: ClipUse) => {
    const known = map.get(key);
    map.set(key, known ? { lastUsedAt: Math.max(known.lastUsedAt, use.lastUsedAt), made: known.made || use.made } : use);
  };
  for (const row of rows) {
    const use: ClipUse = { lastUsedAt: Number(row.lastUsedAt) || 0, made: Boolean(row.made) };
    if (row.povId) add(pov, row.povId, use);
    if (row.hookProvider && row.hookId) add(hooks, `${row.hookProvider}:${row.hookId}`, use);
  }
  return { pov, hooks };
}

/**
 * After an idea is approved (made): the website's other ideas still on Today's
 * ideas that hold a clip it has now made a video with get the next clip in
 * its order (strategy/pov.ts movesOffMadeClips), so the dashboard never offers
 * a clip already in one of its videos (client, 2026-11-26: "is recreating the
 * same clips ... but I have it already saved and publish a very similar
 * video"). Only what Today's ideas shows (lists.ts todaysIdeasWhere): older
 * ideas are no longer offered. A stored copy of the old clip (a failed make
 * keeps its assets) is dropped, so a retry loads the new one. How many moved.
 */
export async function moveMadeClipsOffPendingIdeas(websiteId: string, now: Date = new Date()): Promise<number> {
  return db.transaction(async (tx) => {
    const pending = await tx
      .select({ id: videoIdeas.id, title: videoIdeas.title, script: videoIdeas.script, plan: videoIdeas.plan, assets: videoIdeas.assets })
      .from(videoIdeas)
      .where(and(todaysIdeasWhere(websiteId, now), or(sql`${videoIdeas.plan}->'povClip'->>'id' is not null`, sql`${videoIdeas.plan}->'hookClip'->'pick'->>'id' is not null`)))
      .orderBy(videoIdeas.createdAt, videoIdeas.id)
      // An idea another request holds is being approved or rewritten itself.
      .for("update", { skipLocked: true });
    if (pending.length === 0) return 0;
    const moves = movesOffMadeClips(
      pending.map((row) => ({ id: row.id, line: (row.script as VideoScript | null)?.hook ?? row.title, seed: stableHash(row.title), plan: row.plan as ShotPlan })),
      await readSiteClips(websiteId, undefined, tx),
      now.getTime(),
    );
    for (const move of moves) {
      const row = pending.find((entry) => entry.id === move.id)!;
      const assets = (row.assets ?? []).filter((asset) => !(asset.provider === move.from.provider && asset.providerId === move.from.id));
      // updatedAt stays: it decides how long a failed make stays on Today's ideas (lists.ts).
      await tx.update(videoIdeas).set({ plan: move.plan, assets, updatedAt: sql`${videoIdeas.updatedAt}` }).where(eq(videoIdeas.id, move.id));
    }
    return moves.length;
  });
}

/** Slots one model call writes. A day's twenty in one answer ran past its output limit and past the SDK's ten-minute non-streaming cap. */
export const WRITE_CHUNK = 5;

/** Splits a batch into calls of WRITE_CHUNK slots, keeping each slot's number (acceptIdeas matches ideas to slots by it). */
export function writeChunks(input: IdeaInput): IdeaInput[] {
  if (input.rewrite || input.slots.length <= WRITE_CHUNK) return [input];
  const chunks: IdeaInput[] = [];
  for (let i = 0; i < input.slots.length; i += WRITE_CHUNK) {
    const slots = input.slots.slice(i, i + WRITE_CHUNK);
    chunks.push({ ...input, count: slots.length, slots });
  }
  return chunks;
}

/**
 * Writes a batch's ideas: the chunks in parallel, each answer streamed (the SDK
 * refuses a long answer that is not), so a day's batch takes about as long as
 * five ideas. A chunk that fails costs only its own ideas; the batch fails
 * only when every chunk did (the first error is thrown).
 */
export async function writeIdeas(input: IdeaInput): Promise<{ ideas: WrittenIdea[]; usage: Usage }> {
  const settled = await Promise.allSettled(writeChunks(input).map(writeChunk));
  const parts = settled.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
  const failures = settled.flatMap((result) => (result.status === "rejected" ? [result.reason] : []));
  if (!parts.length) throw failures[0];
  for (const failure of failures) console.error("Video ideas: a chunk failed;", failure instanceof Error ? failure.message : failure);
  return {
    ideas: parts.flatMap((part) => part.ideas),
    usage: {
      inputTokens: parts.reduce((sum, part) => sum + part.usage.inputTokens, 0),
      outputTokens: parts.reduce((sum, part) => sum + part.usage.outputTokens, 0),
      model: MODELS.GENERATION,
    },
  };
}

/** The ideas schema as JSON Schema, without the SDK's own parse step (it hides the answer when it throws). */
const IDEAS_FORMAT = { type: "json_schema" as const, schema: zodOutputFormat(ideaSchema).schema };

async function writeChunk(input: IdeaInput): Promise<{ ideas: WrittenIdea[]; usage: Usage }> {
  const response = await anthropic.messages
    .stream(
      {
        model: MODELS.GENERATION,
        max_tokens: maxTokensFor(input.count),
        // The model thinks by default (adaptive) and its thinking counts against max_tokens:
        // without an effort a chunk of five thought through most of 14,500 tokens (local run 2026-11-14).
        output_config: { effort: "medium", format: IDEAS_FORMAT },
        system: systemPrompt(input),
        messages: [{ role: "user", content: userContent(input) }],
      },
      { maxRetries: 0 },
    )
    .finalMessage();
  // The stop reason is kept: "max_tokens" and "refusal" need different fixes.
  if (response.stop_reason !== "end_turn") throw new Error(`Video ideas did not finish (${response.stop_reason})`);
  const text = response.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("");
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    const at = Number(/position (\d+)/.exec(String(error))?.[1] ?? -1);
    throw new Error(`Video ideas: the answer is not valid JSON (${String(error).slice(0, 120)}; ${text.length} chars; near: ${JSON.stringify(text.slice(Math.max(0, at - 60), at + 60))})`);
  }
  return {
    ideas: ideaSchema.parse(json).ideas,
    usage: { inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens, model: MODELS.GENERATION },
  };
}
