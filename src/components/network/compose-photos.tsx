"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";

import { isVideoItem, mediaProblem, NETWORK_POST_MAX_VIDEOS, type PostImage } from "@/lib/club/post-rules";
import { firstPicture, videoStill } from "@/lib/club/post-video";
import { format, plural } from "@/lib/i18n/format";
import type { Dec12NetworkCopy } from "@/lib/i18n/dec12-s3";

import { ComposerIcon } from "./composer-icon";
import { compressPhoto, uploadPostPhoto } from "./photo-compress";
import { uploadPostVideo } from "./post-video-upload";

/**
 * The composer's photos (Daniel, 12 Dec 2026: "more than one photo"): up to
 * the limit (10, or 1 while Admin -> Growth Club's switch is off), chosen
 * several at a time, dropped on the post window or pasted; each shrunk in the browser
 * (photo-compress.ts) and uploaded on its own with its progress, one after
 * another (a phone decoding ten 12 MB photos at once runs out of memory);
 * shown as tiles that can be dragged into a new order (or moved with the
 * arrow buttons, for the keyboard and for phones), removed, retried after a
 * failed upload, and given alt text. A visitor's photos stay previews: there
 * is no account to store them under yet.
 *
 * Photos and videos in the same post (Daniel, 22 Dec 2026): with several
 * items allowed, the tray also takes videos (MP4, MOV or WebM, up to 50 MB,
 * at most NETWORK_POST_MAX_VIDEOS), uploaded as the Video format uploads
 * its video (post-video-upload.ts, with its automatic still), in the same
 * order and on the same tiles. A chosen cover stays the Video format's.
 */

export type PhotoTile = {
  key: string;
  /** A blob: preview while it is local, then the stored thumbnail. */
  preview: string;
  file: File | null;
  status: "waiting" | "uploading" | "done" | "error";
  progress: number;
  image: PostImage | null;
  alt: string;
  /** A video (22 Dec 2026): its tile shows the video's still or first picture. */
  video?: boolean;
};

/** A video tile's picture: its still once stored, else the video itself (a blob: while local). */
export function videoTileSource(tile: Pick<PhotoTile, "preview" | "image">): { still: string | null; video: string } {
  return { still: tile.image?.thumbUrl ?? null, video: tile.image?.url ?? tile.preview };
}

/** The internal drag's type, so a tile dragged within the tray is not read as files dropped on it. */
const TILE_DRAG = "application/x-repget-photo";

let counter = 0;
const nextKey = () => `p${Date.now().toString(36)}${(counter++).toString(36)}`;

export function tilesFromImages(images: PostImage[]): PhotoTile[] {
  return images.map((image) =>
    isVideoItem(image)
      ? { key: nextKey(), preview: image.thumbUrl ?? firstPicture(image.url), file: null, status: "done", progress: 1, image, alt: image.alt ?? "", video: true }
      : { key: nextKey(), preview: image.thumbUrl ?? image.url, file: null, status: "done", progress: 1, image, alt: image.alt ?? "" },
  );
}

export type PhotoProblem = "tooMany" | "invalid" | "unreadable" | "upload" | "not_configured" | "tooManyVideos" | "videoInvalid";

/** "A post can have 1 photo." / "A post can have up to 10 photos." from the "one|many" (Romanian "one|few|other") template. */
export function tooManyPhotos(template: string, max: number): string {
  return plural(template, max, { max });
}

export function usePhotoDraft({
  initial,
  max,
  videos = false,
  uploadAs,
  onProblem,
}: {
  initial: PostImage[];
  max: number;
  /** Whether videos may join the photos (22 Dec 2026) while more than one item is allowed. */
  videos?: boolean;
  /** The acting profile's id; null for a visitor (previews only). */
  uploadAs: string | null;
  /** With "tooMany" come the limit the files were checked against (the switch's limit can arrive after the composer opens) and how many were left out. */
  onProblem: (problem: PhotoProblem, max?: number, left?: number) => void;
}) {
  const [tiles, setTiles] = useState<PhotoTile[]>(() => tilesFromImages(initial));
  const current = useRef(tiles);
  useEffect(() => {
    current.current = tiles;
  }, [tiles]);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const aborts = useRef(new Map<string, AbortController>());
  const owned = useRef(new Set<string>());

  // Previews made here are released when the composer closes.
  useEffect(() => {
    const urls = owned.current;
    const controllers = aborts.current;
    return () => {
      for (const url of urls) URL.revokeObjectURL(url);
      for (const controller of controllers.values()) controller.abort();
    };
  }, []);

  const patch = useCallback((key: string, change: Partial<PhotoTile>) => setTiles((list) => list.map((tile) => (tile.key === key ? { ...tile, ...change } : tile))), []);

  const upload = useCallback(
    (key: string, file: File) => {
      if (!uploadAs) {
        patch(key, { status: "done", progress: 1 });
        return;
      }
      queue.current = queue.current.then(async () => {
        if (!current.current.some((tile) => tile.key === key)) return;
        const controller = new AbortController();
        aborts.current.set(key, controller);
        patch(key, { status: "uploading", progress: 0 });
        if (/^video\//.test(file.type)) {
          try {
            const url = await uploadPostVideo(file, uploadAs);
            if (controller.signal.aborted) return;
            const still = videoStill(url);
            patch(key, { status: "done", progress: 1, image: { url, thumbUrl: still?.url ?? null, width: still?.width ?? null, height: still?.height ?? null, alt: null, kind: "video" } });
          } catch (error) {
            const code = error instanceof Error ? error.message : "generic";
            if (controller.signal.aborted) return;
            onProblem(code === "not_configured" ? "not_configured" : code === "video" || code === "video_size" ? "videoInvalid" : "upload");
            patch(key, { status: "error" });
          } finally {
            aborts.current.delete(key);
          }
          return;
        }
        try {
          const prepared = await compressPhoto(file);
          if (!prepared) {
            onProblem("unreadable");
            patch(key, { status: "error" });
            return;
          }
          const stored = await uploadPostPhoto(prepared.blob, uploadAs, (share) => patch(key, { progress: share }), controller.signal);
          patch(key, {
            status: "done",
            progress: 1,
            image: { url: stored.url, thumbUrl: stored.thumbUrl, width: stored.width || prepared.width || null, height: stored.height || prepared.height || null, alt: null },
          });
        } catch (error) {
          const code = error instanceof Error ? error.message : "generic";
          if (code === "aborted") return;
          onProblem(code === "not_configured" ? "not_configured" : code === "photo" ? "invalid" : "upload");
          patch(key, { status: "error" });
        } finally {
          aborts.current.delete(key);
        }
      });
    },
    [onProblem, patch, uploadAs],
  );

  /** Adds chosen or dropped files, up to `limit` items in all (the current limit when not given); videos only with several allowed, at most NETWORK_POST_MAX_VIDEOS. */
  const add = useCallback(
    (files: File[], limit: number = max) => {
      const room = Math.max(0, limit - current.current.length);
      const takesVideos = videos && limit > 1;
      const isVideo = (file: File) => takesVideos && /^video\//.test(file.type);
      const valid = files.filter((file) => (isVideo(file) ? !mediaProblem("video", file) : !mediaProblem("photo", file)));
      const badVideos = files.filter((file) => isVideo(file) && mediaProblem("video", file)).length;
      if (badVideos > 0) onProblem("videoInvalid");
      if (valid.length + badVideos < files.length) onProblem("invalid");
      // Videos past NETWORK_POST_MAX_VIDEOS are left out, the photos still taken.
      let videoRoom = Math.max(0, NETWORK_POST_MAX_VIDEOS - current.current.filter((tile) => tile.video).length);
      const fitting = valid.filter((file) => !isVideo(file) || videoRoom-- > 0);
      if (fitting.length < valid.length) onProblem("tooManyVideos", NETWORK_POST_MAX_VIDEOS, valid.length - fitting.length);
      if (fitting.length > room) onProblem("tooMany", limit, fitting.length - room);
      const taken = fitting.slice(0, room);
      if (taken.length === 0) return;
      const added: PhotoTile[] = taken.map((file) => {
        const preview = URL.createObjectURL(file);
        owned.current.add(preview);
        return { key: nextKey(), preview, file, status: "waiting", progress: 0, image: null, alt: "", ...(isVideo(file) ? { video: true } : {}) };
      });
      setTiles((list) => [...list, ...added]);
      current.current = [...current.current, ...added];
      for (const tile of added) upload(tile.key, tile.file as File);
    },
    [max, onProblem, upload, videos],
  );

  const remove = useCallback((key: string) => {
    aborts.current.get(key)?.abort();
    setTiles((list) => list.filter((tile) => tile.key !== key));
  }, []);

  const clear = useCallback(() => {
    for (const controller of aborts.current.values()) controller.abort();
    setTiles([]);
  }, []);

  const retry = useCallback(
    (key: string) => {
      const tile = current.current.find((item) => item.key === key);
      if (tile?.file) upload(key, tile.file);
    },
    [upload],
  );

  const move = useCallback((from: number, to: number) => {
    setTiles((list) => {
      if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
      const next = [...list];
      const [tile] = next.splice(from, 1);
      next.splice(to, 0, tile);
      return next;
    });
  }, []);

  const setAlt = useCallback((key: string, alt: string) => patch(key, { alt }), [patch]);

  const busy = tiles.some((tile) => tile.status === "waiting" || tile.status === "uploading");
  const failed = tiles.some((tile) => tile.status === "error");
  /** The stored photos in order, with their alt text (what the post saves). */
  const images: PostImage[] = tiles.filter((tile) => tile.status === "done" && tile.image).map((tile) => ({ ...(tile.image as PostImage), alt: tile.alt.trim() || null }));

  return { tiles, add, remove, clear, retry, move, setAlt, busy, failed, images };
}

export function PhotoTray({
  draft,
  max,
  copy,
  videoCopy,
}: {
  draft: ReturnType<typeof usePhotoDraft>;
  max: number;
  copy: Dec12NetworkCopy["photos"];
  /** The words of a video's tile (22 Dec 2026). */
  videoCopy?: { video: string; uploadingVideo: string; count: string };
}) {
  const [dragging, setDragging] = useState<number | null>(null);
  const { tiles } = draft;
  if (tiles.length === 0) return null;
  const total = tiles.length;
  // With videos allowed (22 Dec 2026) the count names both.
  const count = format(videoCopy ? videoCopy.count : copy.count, { n: total, max });
  const onDrop = (index: number) => (event: DragEvent) => {
    if (!event.dataTransfer.types.includes(TILE_DRAG)) return;
    event.preventDefault();
    event.stopPropagation();
    const from = Number(event.dataTransfer.getData(TILE_DRAG));
    if (Number.isInteger(from)) draft.move(from, index);
    setDragging(null);
  };
  return (
    <div className="rgn-photo-tray" role="group" aria-label={count}>
      <div className="rgn-photo-tray-head">
        <span>{count}</span>
        {total > 1 ? <span className="muted">{copy.reorderHint}</span> : null}
      </div>
      <ol className="rgn-photo-tiles">
        {tiles.map((tile, index) => (
          <li
            key={tile.key}
            className={`rgn-photo-tile ${dragging === index ? "dragging" : ""} ${tile.status}`.replace(/\s+/g, " ").trim()}
            draggable={total > 1}
            onDragStart={(event) => {
              event.dataTransfer.setData(TILE_DRAG, String(index));
              event.dataTransfer.effectAllowed = "move";
              setDragging(index);
            }}
            onDragEnd={() => setDragging(null)}
            onDragOver={(event) => {
              if (event.dataTransfer.types.includes(TILE_DRAG)) {
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
              }
            }}
            onDrop={onDrop(index)}
          >
            <div className="rgn-photo-thumb">
              {tile.video ? (
                <VideoTileView tile={tile} label={`${videoCopy?.video ?? "Video"} ${index + 1}`} />
              ) : (
                <>
                  {/* A local blob: preview or our stored thumbnail. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={tile.preview} alt={format(copy.photoN, { n: index + 1, total })} draggable={false} />
                </>
              )}
              {tile.video ? (
                <span className="n22-video-badge" aria-hidden="true">
                  <ComposerIcon name="video" /> {videoCopy?.video ?? "Video"}
                </span>
              ) : null}
              <span className="rgn-photo-index" aria-hidden="true">
                {index + 1}
              </span>
              {tile.status === "uploading" || tile.status === "waiting" ? (
                <span className="rgn-photo-progress" role="status">
                  <span className={tile.video ? "rgn-photo-bar n22-bar-moving" : "rgn-photo-bar"} style={tile.video ? undefined : { width: `${Math.round(tile.progress * 100)}%` }} />
                  <span className="rgn-photo-percent">{tile.video && videoCopy ? videoCopy.uploadingVideo : format(copy.uploading, { percent: Math.round(tile.progress * 100) })}</span>
                </span>
              ) : null}
              {tile.status === "error" ? (
                <span className="rgn-photo-failed" role="alert">
                  {copy.failed}
                  {tile.file ? (
                    <button type="button" onClick={() => draft.retry(tile.key)}>
                      {copy.retry}
                    </button>
                  ) : null}
                </span>
              ) : null}
              <button className="attachment-remove" type="button" aria-label={format(copy.remove, { n: index + 1 })} onClick={() => draft.remove(tile.key)}>
                <ComposerIcon name="close" />
              </button>
            </div>
            {total > 1 ? (
              <div className="rgn-photo-move">
                <button type="button" aria-label={format(copy.moveEarlier, { n: index + 1 })} disabled={index === 0} onClick={() => draft.move(index, index - 1)}>
                  ‹
                </button>
                <button type="button" aria-label={format(copy.moveLater, { n: index + 1 })} disabled={index === total - 1} onClick={() => draft.move(index, index + 1)}>
                  ›
                </button>
              </div>
            ) : null}
            <input
              className="rgn-photo-alt"
              type="text"
              maxLength={300}
              value={tile.alt}
              placeholder={copy.alt}
              title={copy.altPlaceholder}
              aria-label={`${format(copy.photoN, { n: index + 1, total })}: ${copy.alt}`}
              onChange={(event) => draft.setAlt(tile.key, event.target.value)}
            />
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Image files in a drop or a paste (anything else - text, a link, a tile - is not a photo), in their order; with `videos` (22 Dec 2026) video files too. */
export function droppedPhotos(data: DataTransfer | null, videos = false): File[] {
  return Array.from(data?.files ?? []).filter((file) => /^image\//.test(file.type) || (videos && /^video\//.test(file.type)));
}

/** A video's tile: its still once stored, else its first picture (the browser draws it from the file). */
function VideoTileView({ tile, label }: { tile: PhotoTile; label: string }) {
  const { still, video } = videoTileSource(tile);
  if (still) {
    // Our stored still of the video.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={still} alt={label} draggable={false} />;
  }
  return <video src={firstPicture(video)} muted playsInline preload="metadata" aria-label={label} />;
}
