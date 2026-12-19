"use client";

import { useEffect, useRef, useState } from "react";

import type { Locale } from "@/lib/i18n/config";
import { DEC19_NETWORK_COPY } from "@/lib/i18n/dec19-network";

import { ComposerIcon } from "./composer-icon";
import { frameOf } from "./post-video-upload";

/**
 * The cover of the video in the post window (Daniel, 19 Dec 2026: "edit the
 * cover for video upload"): the slider moves the video to a moment, which
 * becomes the cover once it stops; or the author's own picture. It is kept
 * in the browser until the post is published or saved (compose-modal.tsx),
 * so trying ten moments uploads one picture. Without a choice the automatic
 * still stays (post-video-upload.ts captureStill).
 */

/** `url`: stored with the post already; else `blob` waits for Publish. `preview`: what to show. */
export type Cover = { from: "moment" | "picture"; url: string | null; blob: Blob | null; preview: string };

/** How long the slider must rest before its moment is taken. */
const REST_MS = 180;

function clock(seconds: number): string {
  const whole = Math.max(0, seconds);
  return `${Math.floor(whole / 60)}:${(whole % 60).toFixed(1).padStart(4, "0")}`;
}

export function VideoCover({
  id,
  locale,
  src,
  cover,
  onMoment,
  onPicture,
  onReset,
}: {
  id: string;
  locale: Locale;
  /** The chosen file (blob:) or the post's stored video. */
  src: string;
  cover: Cover | null;
  onMoment: (picture: Blob) => void;
  /** `shape`: the video's width / height; null while it is not known. */
  onPicture: (file: File, shape: number | null) => void;
  onReset: () => void;
}) {
  const copy = DEC19_NETWORK_COPY[locale].cover;
  const local = src.startsWith("blob:");
  const video = useRef<HTMLVideoElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const rest = useRef<number | undefined>(undefined);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [broken, setBroken] = useState(false);
  /** The slider was moved here: only that makes a cover, and the video itself shows it. */
  const [sliding, setSliding] = useState(false);

  useEffect(() => () => window.clearTimeout(rest.current), []);

  /** The automatic still's moment; an iPhone draws a picture only once the video is moved. */
  const toStart = (element: HTMLVideoElement) => {
    const start = Math.min(0.5, element.duration / 4);
    setTime(start);
    element.currentTime = start;
  };

  const measure = () => {
    const element = video.current;
    if (!element) return;
    if (Number.isFinite(element.duration)) {
      const first = duration === 0;
      setDuration(element.duration);
      if (!first) return;
      toStart(element);
    } else {
      // A recording without its length in the file: the browser learns it at the end.
      element.currentTime = 1e7;
    }
  };

  const take = () => {
    const element = video.current;
    if (!element || !sliding) return;
    window.clearTimeout(rest.current);
    rest.current = window.setTimeout(() => {
      void frameOf(element).then((picture) => {
        if (picture) onMoment(picture);
        else setBroken(true);
      });
    }, REST_MS);
  };

  const move = (seconds: number) => {
    setSliding(true);
    setTime(seconds);
    if (video.current) video.current.currentTime = seconds;
  };

  const reset = () => {
    window.clearTimeout(rest.current);
    setSliding(false);
    if (video.current && duration > 0) toStart(video.current);
    onReset();
  };

  const state = cover === null ? copy.automatic : cover.from === "picture" ? copy.chosenPicture : copy.chosenMoment;
  const showPicture = cover !== null && (cover.from === "picture" || !sliding);
  return (
    <div className="n17-field rgn-cover" role="group" aria-labelledby={`${id}-cover-title`} aria-describedby={`${id}-cover-hint`}>
      <span className="n17-field-label" id={`${id}-cover-title`}>
        {copy.title}
      </span>
      <div className="rgn-cover-stage">
        <video
          ref={video}
          // A stored video is on another site: without "anonymous" its picture is shown but may not be read. Its own
          // address, so a copy the browser kept from the feed (asked for without it) is not used.
          src={local ? src : `${src}?cover`}
          crossOrigin={local ? undefined : "anonymous"}
          muted
          playsInline
          preload={local ? "auto" : "metadata"}
          aria-hidden="true"
          tabIndex={-1}
          onLoadedMetadata={measure}
          onDurationChange={measure}
          onSeeked={take}
          onError={() => setBroken(true)}
        />
        {/* A picture chosen here, or the stored cover. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {showPicture ? <img src={cover.preview} alt={copy.alt} /> : null}
        <span className="rgn-cover-state" role="status">
          {state}
        </span>
      </div>
      {broken ? (
        <p className="n17-hint">{copy.noFrame}</p>
      ) : (
        <div className="rgn-cover-slider">
          <input type="range" min={0} max={duration || 1} step={0.1} value={Math.min(time, duration || 1)} disabled={duration === 0} aria-label={copy.moment} aria-valuetext={clock(time)} onChange={(event) => move(Number(event.target.value))} />
          <output>{clock(time)}</output>
        </div>
      )}
      <div className="rgn-cover-actions">
        <button type="button" className="btn sm" onClick={() => file.current?.click()}>
          <ComposerIcon name="photo" /> {copy.upload}
        </button>
        {cover ? (
          <button type="button" className="btn sm" onClick={reset}>
            {copy.reset}
          </button>
        ) : null}
      </div>
      <input
        ref={file}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          event.target.value = "";
          if (!chosen) return;
          window.clearTimeout(rest.current);
          setSliding(false);
          const element = video.current;
          onPicture(chosen, element?.videoWidth && element.videoHeight ? element.videoWidth / element.videoHeight : null);
        }}
      />
      <p className="n17-hint" id={`${id}-cover-hint`}>
        {copy.hint}
      </p>
    </div>
  );
}
