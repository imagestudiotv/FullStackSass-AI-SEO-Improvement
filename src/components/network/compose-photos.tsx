"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";

import { mediaProblem, type PostImage } from "@/lib/club/post-rules";
import { format, plural } from "@/lib/i18n/format";
import type { Dec12NetworkCopy } from "@/lib/i18n/dec12-s3";

import { ComposerIcon } from "./composer-icon";
import { compressPhoto, uploadPostPhoto } from "./photo-compress";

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
};

/** The internal drag's type, so a tile dragged within the tray is not read as files dropped on it. */
const TILE_DRAG = "application/x-repget-photo";

let counter = 0;
const nextKey = () => `p${Date.now().toString(36)}${(counter++).toString(36)}`;

export function tilesFromImages(images: PostImage[]): PhotoTile[] {
  return images.map((image) => ({ key: nextKey(), preview: image.thumbUrl ?? image.url, file: null, status: "done", progress: 1, image, alt: image.alt ?? "" }));
}

export type PhotoProblem = "tooMany" | "invalid" | "unreadable" | "upload" | "not_configured";

/** "A post can have 1 photo." / "A post can have up to 10 photos." from the "one|many" (Romanian "one|few|other") template. */
export function tooManyPhotos(template: string, max: number): string {
  return plural(template, max, { max });
}

export function usePhotoDraft({
  initial,
  max,
  uploadAs,
  onProblem,
}: {
  initial: PostImage[];
  max: number;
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

  /** Adds chosen or dropped files, up to `limit` photos in all (the current limit when not given). */
  const add = useCallback(
    (files: File[], limit: number = max) => {
      const room = Math.max(0, limit - current.current.length);
      const valid = files.filter((file) => !mediaProblem("photo", file));
      if (valid.length < files.length) onProblem("invalid");
      if (valid.length > room) onProblem("tooMany", limit, valid.length - room);
      const taken = valid.slice(0, room);
      if (taken.length === 0) return;
      const added: PhotoTile[] = taken.map((file) => {
        const preview = URL.createObjectURL(file);
        owned.current.add(preview);
        return { key: nextKey(), preview, file, status: "waiting", progress: 0, image: null, alt: "" };
      });
      setTiles((list) => [...list, ...added]);
      current.current = [...current.current, ...added];
      for (const tile of added) upload(tile.key, tile.file as File);
    },
    [max, onProblem, upload],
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
}: {
  draft: ReturnType<typeof usePhotoDraft>;
  max: number;
  copy: Dec12NetworkCopy["photos"];
}) {
  const [dragging, setDragging] = useState<number | null>(null);
  const { tiles } = draft;
  if (tiles.length === 0) return null;
  const total = tiles.length;
  const onDrop = (index: number) => (event: DragEvent) => {
    if (!event.dataTransfer.types.includes(TILE_DRAG)) return;
    event.preventDefault();
    event.stopPropagation();
    const from = Number(event.dataTransfer.getData(TILE_DRAG));
    if (Number.isInteger(from)) draft.move(from, index);
    setDragging(null);
  };
  return (
    <div className="rgn-photo-tray" role="group" aria-label={format(copy.count, { n: total, max })}>
      <div className="rgn-photo-tray-head">
        <span>{format(copy.count, { n: total, max })}</span>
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
              {/* A local blob: preview or our stored thumbnail. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={tile.preview} alt={format(copy.photoN, { n: index + 1, total })} draggable={false} />
              <span className="rgn-photo-index" aria-hidden="true">
                {index + 1}
              </span>
              {tile.status === "uploading" || tile.status === "waiting" ? (
                <span className="rgn-photo-progress" role="status">
                  <span className="rgn-photo-bar" style={{ width: `${Math.round(tile.progress * 100)}%` }} />
                  <span className="rgn-photo-percent">{format(copy.uploading, { percent: Math.round(tile.progress * 100) })}</span>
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

/** Image files in a drop or a paste (anything else - text, a link, a tile - is not a photo), in their order. */
export function droppedPhotos(data: DataTransfer | null): File[] {
  return Array.from(data?.files ?? []).filter((file) => /^image\//.test(file.type));
}
