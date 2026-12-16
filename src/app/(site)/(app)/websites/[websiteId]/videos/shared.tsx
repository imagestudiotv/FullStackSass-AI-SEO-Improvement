"use client";

import { X } from "lucide-react";
import { toast } from "sonner";

import { BrandIcon } from "@/components/brand-icons";
import type { Locale } from "@/lib/i18n/config";
import type { SocialFormatsCopy } from "@/lib/i18n/dec12-s5";
import { SOCIAL_READY_COPY, type SocialReadyCopy } from "@/lib/i18n/dec16-social";
import { format } from "@/lib/i18n/format";
import type { VideosCopy } from "@/lib/i18n/videos";
import { prepareVideoUpload, type VideoError, type VideoResult } from "@/lib/video/actions";
import {
  isVideoPlatform,
  VIDEO_PLATFORM_SPECS,
  type CreativeDirection,
  type DestinationState,
  type FactClaim,
  type IdeaCategory,
  type IdeaOverrides,
  type NativeAudioSelection,
  type ProductionChoices,
  type ReelProps,
  type VideoPlatform,
} from "@/lib/video/formats";
import type { DestinationCode } from "@/lib/video/destinations";
import type { MakeErrorCode } from "@/lib/video/make-errors";
import type { PublishError, VideoPublishingStatus } from "@/lib/video/publish-actions";

/** The Social Content page's shared pieces: the idea's view, the error words, the small parts every tab uses. */

export type T = VideosCopy;
export type Tab = "ideas" | "videos" | "posted" | "settings";

export type IdeaView = {
  id: string;
  /** What the deck remembers it by (logic.ts deckKey). */
  deckKey: string;
  /** Brought back to Today's ideas: it could not be made, and its credit was returned. */
  returned: boolean;
  format: string;
  style: string;
  title: string;
  caption: string;
  status: string;
  voice: string | null;
  musicTrack: string | null;
  captions: boolean;
  props: ReelProps;
  videoUrl: string | null;
  slideUrls: string[];
  /** A reel's cover still (made with it since 2026-11-18); null for older videos and carousels. */
  coverUrl: string | null;
  platforms: VideoPlatform[];
  scheduledFor: string | null;
  postedAt: string | null;
  postedUrls: Record<string, string>;
  stats: Record<string, { views: number; likes: number; comments: number; shares: number }>;
  statsAt: string | null;
  views: number;
  /** A note that asks the customer for something (review_required, slides_no_tiktok...); never a platform's refusal (lib/video/customer-view.ts). */
  error: string | null;
  /** A YouTube Short's saved tags; null when none were saved yet (lib/video/youtube-tags.ts). */
  youtubeTags: string | null;
  /* Viral social content (2026-11-12). */
  category: IdeaCategory;
  direction: CreativeDirection;
  /** Viral: why it could perform well (never a promise), and its technique tags. */
  why: string | null;
  techniques: string[];
  /** The idea's own choices, or the ones derived from its voice/music/captions for older ideas. */
  production: ProductionChoices;
  overrides: IdeaOverrides;
  reviewStatus: string;
  reviewReasons: string[];
  claims: FactClaim[];
  /** Whether the review still holds back automatic posting (it never blocks a manual make or publish). */
  reviewBlocks: boolean;
  destinations: Record<string, DestinationState>;
  nativeAudio: NativeAudioSelection | null;
  /* Social formats (2026-12-12; lib/social/capabilities.ts). */
  /** A Pin's alt text as written by the AI or edited; null = none yet (the title is used). */
  altText?: string | null;
  /** Where a Pin leads: the article's stored address, else the website (the pin builder's "url"). */
  pinLink?: string | null;
  /** A carousel's slideshow Short (YouTube), once made. */
  slideshowUrl?: string | null;
};

export type VideoAccountView = {
  platform: string;
  username: string;
  connected: boolean;
  /** Automatic posting rests there for now. */
  paused: boolean;
  /** Paused after the platform refused a post: the customer may resume it. */
  resumable: boolean;
  /** Paused after three refusals in a row nobody could read: the customer is asked to check the account (lib/social/streak.ts). */
  check?: boolean;
  /** Pinterest's board (social_accounts.target, chosen on Opportunities); null for the others. */
  board: string | null;
};
export type MediaView = { id: string; url: string; kind: "image" | "video"; name: string | null };
export type TrackView = { id: string; title: string; mood: string };
/** What every action on this page answers: VideoResult (actions.ts) and PublishResult (publish-actions.ts) both fit. */
export type ActionResult<D = unknown> = { ok: true; data: D } | { ok: false; error: string; available?: number; price?: number; retryAt?: string; field?: string };
/** Opens the publishing window for a video (publish-popup.tsx): from Approve (the idea as the deck had it), Saved Videos or Posted. */
export type OpenPublish = (idea: IdeaView) => void;
export type Run = (action: () => Promise<ActionResult>, success?: string, after?: () => void) => void;

export const platformName = (platform: string) => (isVideoPlatform(platform) ? VIDEO_PLATFORM_SPECS[platform].name : platform);
/** Where Pinterest's board is chosen: Opportunities, the social page. */
export const opportunitiesHref = (websiteId: string) => `/websites/${websiteId}/social`;
/** The dropdowns here sit beside h-9 buttons. */
export const selectClass = "data-[size=default]:h-9";

/** The error words: the original codes, the ones the viral content work added (t.viral.errors) and the review flow's (t.flow.errors, which word extra_used_up for paid batches). */
const errorWords = (t: T): Record<string, string | undefined> => ({ ...t.viral.errors, ...t.errors, ...t.flow.errors });

/*
  Every code the server can answer, or leave on a destination, has words in
  the five languages: a new code without copy fails the type check here.
  The codes only the parts of 2026-12-12 answer (alt text, board, slideshow)
  have theirs in lib/i18n/dec12-s5.ts, shown by those parts
  (social-formats.tsx formatsErrorText).
*/
type ErrorCopyKey =
  | keyof T["errors"]
  | keyof T["viral"]["errors"]
  | keyof T["flow"]["errors"]
  | keyof SocialFormatsCopy["alt"]["problems"]
  | keyof SocialFormatsCopy["errors"]
  | keyof SocialReadyCopy["notes"];
type MissingErrorCopy = Exclude<VideoError | PublishError | DestinationCode | MakeErrorCode, ErrorCopyKey>;
export const ERROR_COPY_COMPLETE: [MissingErrorCopy] extends [never] ? true : MissingErrorCopy = true;

/** An action's error in the reader's language; a code this copy does not know yet reads as the generic one. */
export function errorText(t: T, result: { ok: false; error: string; available?: number; retryAt?: string }, price: string): string {
  if (result.error === "not_enough_credits") return format(t.errors.not_enough_credits, { price, available: String(result.available ?? 0) });
  // Asked again too soon: how long to wait, from the server's retryAt (called on an answer, never while rendering).
  if (result.error === "too_soon" && result.retryAt) {
    const seconds = Math.max(1, Math.ceil((new Date(result.retryAt).getTime() - Date.now()) / 1000));
    if (Number.isFinite(seconds)) return format(t.viral.newIdeas.tooSoonIn, { seconds: String(seconds) });
  }
  return errorWords(t)[result.error] ?? t.errors.generic;
}

/** A video's note in the reader's language; null for anything that is not one of our own codes - a raw refusal is never shown. */
export function noteText(t: T, code: string | null, locale: Locale): string | null {
  if (!code) return null;
  return (SOCIAL_READY_COPY[locale].notes as Record<string, string | undefined>)[code] ?? errorWords(t)[code] ?? null;
}

/** The notes of 2026-12-16, shown on the video wherever it is listed: its slides had nowhere to go, or it may be online already. */
export const isPostingNote = (code: string | null): boolean => code !== null && code in SOCIAL_READY_COPY.en.notes;

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

export function EmptyState({ icon, title, body, children }: { icon: React.ReactNode; title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-4 py-16 text-center">
      <div className="text-muted-foreground">{icon}</div>
      <p className="font-medium">{title}</p>
      <p className="max-w-md text-sm text-muted-foreground">{body}</p>
      {children ? <div className="mt-2 flex flex-wrap justify-center gap-2">{children}</div> : null}
    </div>
  );
}

export function MediaThumb({ url, kind, onRemove, removeLabel }: { url: string; kind: string; onRemove?: () => void; removeLabel?: string }) {
  return (
    <div className="relative size-16 overflow-hidden rounded-lg border bg-muted">
      {kind === "video" ? (
        <video src={url} muted playsInline preload="metadata" className="size-full object-cover" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="size-full object-cover" />
      )}
      {onRemove ? (
        <button type="button" aria-label={removeLabel} onClick={onRemove} className="absolute top-0.5 right-0.5 rounded-full bg-black/60 p-0.5 text-white">
          <X className="size-3" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

export function PlatformDots({ platforms }: { platforms: VideoPlatform[] }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {platforms.map((platform) => (
        <li key={platform} title={platformName(platform)} className="flex size-7 items-center justify-center rounded-full border bg-muted/40 text-muted-foreground">
          <BrandIcon name={platform} className="size-3.5" />
          <span className="sr-only">{platformName(platform)}</span>
        </li>
      ))}
    </ul>
  );
}

const DESTINATION_TONE: Record<string, string> = {
  posted: "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-100",
};

/** Where a video is, platform by platform: posted, or on its way (a refusal is never listed: lib/video/customer-view.ts). */
export function DestinationChips({ destinations, postedUrls, t }: { destinations: Record<string, DestinationState>; postedUrls?: Record<string, string>; t: T }) {
  const entries = Object.entries(destinations).filter(([platform]) => isVideoPlatform(platform));
  if (entries.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label={t.viral.destinations.label}>
      {entries.map(([platform, state]) => {
        const url = state.url ?? postedUrls?.[platform] ?? null;
        const words = t.viral.destinations.status[state.status as keyof T["viral"]["destinations"]["status"]] ?? state.status;
        return (
          <li
            key={platform}
            className={`flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 text-xs ${DESTINATION_TONE[state.status] ?? "bg-muted/40 text-muted-foreground"}`}
          >
            <BrandIcon name={platform as VideoPlatform} className="size-3 shrink-0" />
            <span className="font-medium">{platformName(platform)}</span>
            <span>· {words}</span>
            {url && state.status === "posted" ? (
              <a href={url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                {t.open}
              </a>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export async function upload(websiteId: string, file: File): Promise<VideoResult<{ url: string; kind: "image" | "video" }>> {
  const prepared = await prepareVideoUpload(websiteId, { type: file.type, size: file.size });
  if (!prepared.ok) return prepared;
  const response = await fetch(prepared.data.signedUrl, { method: "PUT", headers: { "content-type": file.type }, body: file });
  if (!response.ok) return { ok: false, error: "bad_file" };
  return { ok: true, data: { url: prepared.data.publicUrl, kind: prepared.data.kind } };
}

/** Runs an action whose success message needs its result. */
export function startWith<D>(run: Run, action: () => Promise<ActionResult<D>>, success: (data: D) => string, after?: () => void) {
  let message = "";
  run(
    async () => {
      const result = await action();
      if (result.ok) message = success(result.data);
      return result;
    },
    undefined,
    () => {
      if (message) toast.success(message);
      after?.();
    },
  );
}

/** Why X is closed: not set up for videos - or, for now, RepGet's own spending limit, which is not the customer's to read about. */
export function xWords(t: T, publishing: VideoPublishingStatus): string {
  return publishing.x.reason === "limit_reached" ? t.flow.library.auto.unavailable : t.viral.x.needsSetup;
}
