"use client";

import { useState } from "react";

import { walkthroughEmbedUrl } from "@/lib/marketing/walkthrough";

import styles from "./sections/video.module.css";

/**
 * The walkthrough's cover (client, 2026-12-08, step-34 design: "the video
 * rests identic as now, we just change the image preview"): RepGet's own
 * dashboard illustration, served from /public in two widths, with a round
 * play button. Only after a press does the privacy-enhanced player
 * (youtube-nocookie) take its place, started with `autoplay=1` - the video
 * the visitor asked for, with sound.
 *
 * Nothing of YouTube's is in the server's HTML. If the picture ever fails,
 * the frame's own warm tint shows behind the play button.
 */
const VIDEO_COVER = {
  src: "/images/home/video-cover-2026-12.webp",
  small: "/images/home/video-cover-2026-12-800.webp",
  width: 1600,
  height: 900,
} as const;

export function DemoPlayer({ playLabel, frameTitle, lang }: { playLabel: string; frameTitle: string; lang: string }) {
  const [playing, setPlaying] = useState(false);
  const [cover, setCover] = useState(true);

  return (
    <div className={styles["rgx-video-slot"]} id="rgx-video-slot">
      {playing ? (
        <iframe
          className={styles["rgx-video-iframe"]}
          title={frameTitle}
          src={walkthroughEmbedUrl(lang)}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          // The play button it replaces had focus: keep keyboard users in the player.
          ref={(frame) => frame?.focus()}
        />
      ) : (
        <button className={styles["rgx-video-cover"]} id="rgx-video-play" type="button" aria-label={playLabel} onClick={() => setPlaying(true)}>
          {cover ? (
            // Already sized: two widths of our own; next/image would add a server round trip for nothing.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={VIDEO_COVER.src}
              srcSet={`${VIDEO_COVER.small} 800w, ${VIDEO_COVER.src} 1600w`}
              // A phone's frame is about 90% of the screen.
              sizes="(max-width: 480px) 84vw, (max-width: 1000px) 90vw, 1000px"
              width={VIDEO_COVER.width}
              height={VIDEO_COVER.height}
              alt=""
              loading="lazy"
              decoding="async"
              onError={() => setCover(false)}
            />
          ) : null}
          <span className={styles["rgx-video-play"]} aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="M8 5.5a1.3 1.3 0 0 1 1.98-1.1l10.2 6.5a1.3 1.3 0 0 1 0 2.2l-10.2 6.5A1.3 1.3 0 0 1 8 18.5v-13Z" />
            </svg>
          </span>
        </button>
      )}
    </div>
  );
}
