"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";

import { fitWithin, galleryLayout, isVideoItem, photoSizes, POST_IMAGE_MAX_WIDTH, POST_IMAGE_THUMB_EDGE, singleRatio, type PostImage } from "@/lib/club/post-rules";
import { firstPicture } from "@/lib/club/post-video";
import type { Dec12NetworkCopy } from "@/lib/i18n/dec12-s3";
import type { Dec22NetworkCopy } from "@/lib/i18n/dec22-network";
import { format } from "@/lib/i18n/format";
import { smallCopy } from "@/lib/images/small-copy";

import "./network-dec22.css";

/**
 * A post's photos in the feed and on its page (Daniel, 12 and 16 Dec 2026:
 * "the photo is cropped"): one photo whole at its own proportions (its
 * width and height reserve its place, so the page does not jump; a tall one
 * stops at SINGLE_MAX_HEIGHT), two side by side, three as one large and two
 * small, four or more as a 2 x 2 grid with "+N" on the last tile. srcset
 * offers the 640 px thumbnail, the 1080 px copy of photos uploaded since
 * 16 Dec 2026 and the 1600 px photo. A click opens the lightbox: the photo
 * whole, "3 / 7", arrows, the arrow keys, a swipe on phones, Escape to
 * close, the alt text read out.
 *
 * Photos and videos in the same post (Daniel, 22 Dec 2026): a video's tile
 * shows its still (or, without one, its first picture, drawn by the
 * browser) with a play mark; the lightbox plays it with its controls. A
 * swipe or an arrow key on the playing video works its controls, not the
 * lightbox.
 */

/** The words of a video in the gallery; English until a caller passes its language's. */
type MediaWords = Pick<Dec22NetworkCopy["media"], "play" | "videoN">;
const MEDIA_EN: MediaWords = { play: "Play video {n} of {total}", videoN: "Video {n}" };

export function photoSources(image: PostImage): { src: string; srcSet?: string } {
  // A video's still is one JPEG.
  if (isVideoItem(image)) return { src: image.thumbUrl ?? image.url };
  if (!image.thumbUrl) return { src: image.url };
  const { width, height } = image;
  const widthAt = (edge: number) => (width && height ? fitWithin(width, height, edge).width : edge);
  const middle = smallCopy(image.url);
  const files = [`${image.thumbUrl} ${widthAt(POST_IMAGE_THUMB_EDGE)}w`, ...(middle ? [`${middle.url} ${widthAt(middle.edge)}w`] : []), `${image.url} ${widthAt(POST_IMAGE_MAX_WIDTH)}w`];
  return { src: image.thumbUrl, srcSet: files.join(", ") };
}

export function PostGallery({ images, copy, fallbackAlt, media = MEDIA_EN }: { images: PostImage[]; copy: Dec12NetworkCopy["gallery"]; fallbackAlt: string; media?: MediaWords }) {
  const [open, setOpen] = useState<number | null>(null);
  const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const firstImg = useRef<HTMLImageElement | null>(null);
  const layout = galleryLayout(images.length);
  const first = images[0];
  const unknownSize = Boolean(first && (!first.width || !first.height));

  // A photo from before the sizes were stored: its shape once it has loaded (it may load before hydration).
  useEffect(() => {
    const img = firstImg.current;
    if (!unknownSize || !img || !img.complete || !img.naturalWidth) return;
    const timer = window.setTimeout(() => setMeasured({ width: img.naturalWidth, height: img.naturalHeight }), 0);
    return () => window.clearTimeout(timer);
  }, [unknownSize]);

  if (layout.kind === "none") return null;
  const kind = layout.kind;
  const total = images.length;
  const ratio = singleRatio(first.width ?? measured?.width, first.height ?? measured?.height);
  const alt = (image: PostImage, index: number) => image.alt || (isVideoItem(image) ? format(media.videoN, { n: index + 1 }) : total > 1 ? format(copy.photo, { n: index + 1 }) : fallbackAlt);
  const show = (index: number) => (event: ReactMouseEvent<HTMLButtonElement>) => {
    opener.current = event.currentTarget;
    setOpen(index);
  };

  // The button's name carries the photo's alt text (the image inside a named button is not read out).
  const tiles = images.slice(0, layout.shown).map((image, index) => {
    const more = layout.more > 0 && index === layout.shown - 1;
    const single = kind === "single";
    const width = single ? (image.width ?? measured?.width ?? undefined) : undefined;
    const height = single ? (image.height ?? measured?.height ?? undefined) : undefined;
    return (
      <button
        key={`${image.url}-${index}`}
        type="button"
        className={isVideoItem(image) ? "rgn-gallery-tile n22-video-tile" : "rgn-gallery-tile"}
        aria-label={[format(isVideoItem(image) ? media.play : copy.open, { n: index + 1, total }) + (image.alt ? `: ${image.alt}` : ""), more ? format(copy.more, { n: layout.more }) : ""].filter(Boolean).join(" · ")}
        onClick={show(index)}
      >
        {isVideoItem(image) && !image.thumbUrl ? (
          // No still (a browser that could not make one): the video's first picture, nothing more is loaded until it plays.
          <video
            src={firstPicture(image.url)}
            muted
            playsInline
            preload="metadata"
            tabIndex={-1}
            aria-hidden="true"
            width={width}
            height={height}
            onLoadedMetadata={
              index === 0 && unknownSize
                ? (event) => {
                    const video = event.currentTarget;
                    if (video.videoWidth) setMeasured({ width: video.videoWidth, height: video.videoHeight });
                  }
                : undefined
            }
          />
        ) : (
        // Our stored WebP photos (the thumbnail, with the larger ones in srcset), or a video's still.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={index === 0 ? firstImg : undefined}
          {...photoSources(image)}
          sizes={photoSizes(kind, index, ratio)}
          width={width}
          height={height}
          alt={alt(image, index)}
          loading="lazy"
          decoding="async"
          onLoad={
            index === 0 && unknownSize
              ? (event) => {
                  const img = event.currentTarget;
                  if (img.naturalWidth) setMeasured({ width: img.naturalWidth, height: img.naturalHeight });
                }
              : undefined
          }
        />
        )}
        {isVideoItem(image) && !more ? (
          <span className="n22-play" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
              <path d="M8 5.5v13l11-6.5z" />
            </svg>
          </span>
        ) : null}
        {more ? (
          <span className="rgn-gallery-more" aria-hidden="true">
            +{layout.more}
          </span>
        ) : null}
      </button>
    );
  });

  return (
    <>
      <div
        className={`post-visual rgn-gallery rgn-gallery-${kind}`}
        role={total > 1 ? "group" : undefined}
        aria-label={total > 1 ? `${copy.label} (${total})` : undefined}
        style={kind === "single" ? { aspectRatio: String(ratio) } : undefined}
      >
        {tiles}
      </div>
      {open !== null ? (
        <Lightbox
          images={images}
          start={open}
          copy={copy}
          alt={alt}
          onClose={() => {
            setOpen(null);
            opener.current?.focus();
          }}
        />
      ) : null}
    </>
  );
}

function Lightbox({ images, start, copy, alt, onClose }: { images: PostImage[]; start: number; copy: Dec12NetworkCopy["gallery"]; alt: (image: PostImage, index: number) => string; onClose: () => void }) {
  const [index, setIndex] = useState(start);
  const total = images.length;
  const closeButton = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const go = useCallback((step: number) => setIndex((current) => (current + step + total) % total), [total]);

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus();
    // The arrow keys on a focused video move it on, not to the next item.
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      } else if (event.key === "ArrowRight" && total > 1 && !(document.activeElement instanceof HTMLVideoElement)) go(1);
      else if (event.key === "ArrowLeft" && total > 1 && !(document.activeElement instanceof HTMLVideoElement)) go(-1);
      else if (event.key === "Tab" && dialog.current) {
        // Focus stays in the dialog.
        const items = Array.from(dialog.current.querySelectorAll<HTMLElement>("button"));
        if (items.length === 0) return;
        const firstItem = items[0];
        const lastItem = items[items.length - 1];
        if (event.shiftKey && document.activeElement === firstItem) {
          event.preventDefault();
          lastItem.focus();
        } else if (!event.shiftKey && document.activeElement === lastItem) {
          event.preventDefault();
          firstItem.focus();
        }
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", key);
    };
  }, [go, onClose, total]);

  const image = images[index];
  const down = (event: ReactPointerEvent) => {
    swipe.current = { x: event.clientX, y: event.clientY };
  };
  const up = (event: ReactPointerEvent) => {
    const from = swipe.current;
    swipe.current = null;
    // A drag on a video works its controls (the time bar), never a swipe.
    if (!from || total < 2 || event.target instanceof HTMLVideoElement) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) go(dx < 0 ? 1 : -1);
  };

  return createPortal(
    <div
      ref={dialog}
      className="rgn-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={`${copy.label}: ${format(copy.counter, { n: index + 1, total })}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="rgn-lightbox-top">
        <span className="rgn-lightbox-count" aria-live="polite">
          {format(copy.counter, { n: index + 1, total })}
        </span>
        <button ref={closeButton} type="button" className="rgn-lightbox-close" aria-label={copy.close} onClick={onClose}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
      <figure className="rgn-lightbox-stage" onPointerDown={down} onPointerUp={up} onPointerCancel={() => (swipe.current = null)}>
        {isVideoItem(image) ? (
          <video key={image.url} src={image.url} poster={image.thumbUrl ?? undefined} controls playsInline autoPlay preload="metadata" aria-label={alt(image, index)} width={image.width ?? undefined} height={image.height ?? undefined} />
        ) : (
          // The stored 1600 px photo, whole.
          // eslint-disable-next-line @next/next/no-img-element
          <img key={image.url} src={image.url} alt={alt(image, index)} width={image.width ?? undefined} height={image.height ?? undefined} draggable={false} />
        )}
        {image.alt ? <figcaption>{image.alt}</figcaption> : null}
      </figure>
      {total > 1 ? (
        <>
          <button type="button" className="rgn-lightbox-nav prev" aria-label={copy.previous} onClick={() => go(-1)}>
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m15 5-7 7 7 7" />
            </svg>
          </button>
          <button type="button" className="rgn-lightbox-nav next" aria-label={copy.next} onClick={() => go(1)}>
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m9 5 7 7-7 7" />
            </svg>
          </button>
        </>
      ) : null}
    </div>,
    document.body,
  );
}
