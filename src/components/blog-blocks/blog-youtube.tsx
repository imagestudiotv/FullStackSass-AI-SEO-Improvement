"use client";

import { Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { youTubeEmbedUrl, youTubePoster, type YouTubeVideo } from "@/lib/blog/youtube";
import { cn } from "@/lib/utils";

/**
 * A YouTube video in a blog post (lib/blog/youtube.ts), loaded only when the
 * reader asks for it: YouTube's thumbnail and a play button until then - no
 * iframe, no YouTube script, no cookie - then the youtube-nocookie player,
 * started by the press. As the homepage walkthrough (walkthrough-player.tsx).
 *
 * A 16:9 frame at the text's width, so poster and player take the same space
 * and nothing below moves. A real <button>: Enter and Space press it, and
 * focus moves into the player once it is there. The frame is black in both
 * themes (a video's own colour), with the theme's border.
 */
export function BlogYouTube({
  video,
  playLabel,
  frameTitle,
  lang,
  className,
}: {
  video: YouTubeVideo;
  /** The button's accessible name: the poster says nothing on its own. */
  playLabel: string;
  /** The iframe's title. */
  frameTitle: string;
  /** Player interface language. */
  lang: string;
  /** Another page's frame: its margins, border and radius (the Image Studio case study). */
  className?: string;
}) {
  const [active, setActive] = useState(false);
  const [poster, setPoster] = useState(true);
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (active) frame.current?.focus();
  }, [active]);

  return (
    <figure
      className={cn("not-prose relative my-8 aspect-video w-full overflow-hidden rounded-xl border border-border bg-black", className)}
      data-youtube={video.id}
    >
      {active ? (
        <iframe
          ref={frame}
          src={youTubeEmbedUrl(video, lang)}
          title={frameTitle}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          // YouTube refuses to play (error 153) when it cannot tell which site embeds it.
          referrerPolicy="strict-origin-when-cross-origin"
          className="absolute inset-0 size-full border-0"
        />
      ) : (
        <button
          type="button"
          onClick={() => setActive(true)}
          aria-label={playLabel}
          className="group absolute inset-0 size-full cursor-pointer focus-visible:outline-none"
        >
          {poster ? (
            // A plain <img>: YouTube already serves its thumbnail in the right size; lazy, its space reserved by the frame.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={youTubePoster(video.id)}
              alt=""
              width={480}
              height={360}
              loading="lazy"
              decoding="async"
              onError={() => setPoster(false)}
              className="absolute inset-0 size-full object-cover"
            />
          ) : null}
          <span aria-hidden="true" className="absolute inset-0 bg-black/15 transition-colors group-hover:bg-black/25" />
          <span
            aria-hidden="true"
            className="absolute top-1/2 left-1/2 flex size-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_10px_30px_-6px_rgba(0,0,0,0.45)] ring-8 ring-white/30 motion-safe:transition-transform group-hover:scale-105 group-focus-visible:ring-white sm:size-18"
          >
            <Play className="ml-1 size-6 fill-current sm:size-7" />
          </span>
          {/* Visible focus on the whole frame. */}
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-xl ring-primary ring-inset group-focus-visible:ring-4" />
        </button>
      )}
    </figure>
  );
}
