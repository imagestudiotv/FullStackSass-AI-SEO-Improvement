"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

import { repositionProfileImageAction, resetProfileImageAction } from "@/lib/club/profile-actions";
import { clampCrop, CROP_ASPECT, cropZoom, defaultCrop, MAX_ZOOM, moveCrop, phoneBand, PROFILE_SOURCE_MAX_WIDTH, roundCrop, zoomCrop, type CropKind, type CropRect } from "@/lib/club/profile-crop";
import type { Dec12NetworkCopy } from "@/lib/i18n/dec12-s3";

import { Icon } from "./icon";
import { Modal } from "./modal";
import { ProfileIcon } from "./profile-icon";
import { showToast } from "./profile-toast";

/**
 * The logo and cover reframe editor (Daniel, 12 Dec 2026: "the cover can't
 * be reframed", and upload them from Edit my profile). No dependencies: the
 * picture moves under a frame of the output's shape (cover 4.5:1 with the
 * band a phone shows, logo square) by dragging, the zoom slider, the zoom
 * buttons or the keyboard (arrows move, + and - zoom, 0 resets). The crop is
 * in the original's pixels (lib/club/profile-crop.ts); the server cuts it.
 */

export type ImagesCopy = Dec12NetworkCopy["images"];

export type ProfileImagesState = {
  logoUrl: string | null;
  coverUrl: string | null;
  logoSourceUrl: string | null;
  coverSourceUrl: string | null;
  logoCrop: CropRect | null;
  coverCrop: CropRect | null;
};

/** What the member may choose (the browser shrinks it before sending). */
export const PROFILE_PICK_MAX_BYTES = 10 * 1024 * 1024;
const PICK_TYPES = /^image\/(png|jpeg|webp|gif)$/;
const SEND_MAX_BYTES = 4 * 1024 * 1024;

export type SourcePicture = { blob: Blob; url: string; width: number; height: number };

/** The chosen file as the kept original: upright, at most PROFILE_SOURCE_MAX_WIDTH wide, WebP (JPEG where WebP cannot be made). Null when unreadable or too big. */
export async function shrinkSource(file: File): Promise<SourcePicture | null> {
  if (!PICK_TYPES.test(file.type) || file.size > PROFILE_PICK_MAX_BYTES) return null;
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = objectUrl;
    await img.decode();
    const scale = Math.min(1, PROFILE_SOURCE_MAX_WIDTH / img.naturalWidth);
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(img, 0, 0, width, height);
    let blob: Blob | null = null;
    for (const quality of [0.88, 0.8, 0.7]) {
      blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
      if (blob && blob.type !== "image/webp") blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size <= SEND_MAX_BYTES) break;
    }
    if (!blob || blob.size > SEND_MAX_BYTES) return null;
    return { blob, url: URL.createObjectURL(blob), width, height };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Sends a new original with its crop (/api/network/profile-image). */
export async function uploadFramedImage(profileId: string, kind: CropKind, picture: SourcePicture, crop: CropRect): Promise<boolean> {
  const form = new FormData();
  form.set("profileId", profileId);
  form.set("kind", kind);
  form.set("file", new File([picture.blob], `${kind}.${picture.blob.type === "image/jpeg" ? "jpg" : "webp"}`, { type: picture.blob.type }));
  form.set("crop", JSON.stringify(roundCrop(crop, picture.width, picture.height)));
  try {
    const response = await fetch("/api/network/profile-image", { method: "POST", body: form });
    return response.ok;
  } catch {
    return false;
  }
}

export function CropEditor({
  kind,
  src,
  width,
  height,
  initial,
  copy,
  busy = false,
  onSave,
  onCancel,
}: {
  kind: CropKind;
  src: string;
  /** The picture's size in pixels. */
  width: number;
  height: number;
  initial?: CropRect | null;
  copy: ImagesCopy;
  busy?: boolean;
  onSave: (crop: CropRect) => void;
  onCancel: () => void;
}) {
  const aspect = CROP_ASPECT[kind];
  const [crop, setCrop] = useState<CropRect>(() => (initial ? clampCrop(initial, width, height, aspect) : defaultCrop(width, height, aspect)));
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; start: CropRect; scale: number } | null>(null);
  const helpId = useId();
  const zoom = cropZoom(crop, width, height, aspect);
  const setZoom = (value: number) => setCrop((current) => zoomCrop(current, value, width, height, aspect));
  const band = phoneBand(aspect);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (busy || !frame.current) return;
    event.preventDefault();
    frame.current.focus();
    frame.current.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, start: crop, scale: crop.width / Math.max(1, frame.current.getBoundingClientRect().width) };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    // Dragging the picture right shows more of its left: the crop moves the other way.
    setCrop(moveCrop(state.start, -(event.clientX - state.x) * state.scale, -(event.clientY - state.y) * state.scale, width, height, aspect));
  };
  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id === event.pointerId) drag.current = null;
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (busy) return;
    const step = crop.width * (event.shiftKey ? 0.1 : 0.02);
    const moves: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const move = moves[event.key];
    if (move) setCrop((current) => moveCrop(current, move[0], move[1], width, height, aspect));
    else if (event.key === "+" || event.key === "=") setZoom(zoom + 0.1);
    else if (event.key === "-" || event.key === "_") setZoom(zoom - 0.1);
    else if (event.key === "0") setCrop(defaultCrop(width, height, aspect));
    else return;
    event.preventDefault();
  };

  return (
    <div className={`rgn-crop rgn-crop-${kind}`}>
      <p className="hint" id={helpId}>
        {copy.cropHelp}
      </p>
      <div
        ref={frame}
        className="rgn-crop-frame"
        style={{ aspectRatio: String(aspect) }}
        tabIndex={0}
        role="group"
        aria-roledescription={kind === "cover" ? copy.cropCover : copy.cropLogo}
        aria-label={copy.frame}
        aria-describedby={helpId}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={onKeyDown}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- the picture being framed (a blob: URL or the stored original). */}
        <img
          src={src}
          alt=""
          draggable={false}
          style={{
            width: `${(width / crop.width) * 100}%`,
            left: `${(-crop.x / crop.width) * 100}%`,
            top: `${(-crop.y / crop.height) * 100}%`,
          }}
        />
        {kind === "cover" ? (
          <span className="rgn-crop-phone" style={{ left: `${band.left * 100}%`, width: `${band.width * 100}%` }} aria-hidden="true">
            <span>{copy.phone}</span>
          </span>
        ) : null}
      </div>
      <div className="rgn-crop-zoom">
        <button type="button" className="iconbtn" aria-label={copy.zoomOut} title={copy.zoomOut} disabled={busy || zoom <= 1.001} onClick={() => setZoom(zoom - 0.25)}>
          <span aria-hidden="true">−</span>
        </button>
        <input type="range" min={1} max={MAX_ZOOM} step={0.01} value={zoom} aria-label={copy.zoom} disabled={busy} onChange={(event) => setZoom(Number(event.target.value))} />
        <button type="button" className="iconbtn" aria-label={copy.zoomIn} title={copy.zoomIn} disabled={busy || zoom >= MAX_ZOOM - 0.001} onClick={() => setZoom(zoom + 0.25)}>
          <Icon name="plus" />
        </button>
        <button type="button" className="btn ghost sm" disabled={busy} onClick={() => setCrop(defaultCrop(width, height, aspect))}>
          {copy.reset}
        </button>
      </div>
      <div className="form-footer">
        <button type="button" className="btn ghost" disabled={busy} onClick={onCancel}>
          {copy.cancel}
        </button>
        <button type="button" className="btn primary" disabled={busy} onClick={() => onSave(roundCrop(crop, width, height))}>
          <Icon name="check" /> {busy ? copy.saving : copy.save}
        </button>
      </div>
    </div>
  );
}

/** A remote picture's size (the kept original, for "Reposition"). */
function useNaturalSize(src: string | null): { width: number; height: number } | null | "error" {
  const [size, setSize] = useState<{ src: string; value: { width: number; height: number } | "error" } | null>(null);
  useEffect(() => {
    if (!src) return;
    let live = true;
    const img = new Image();
    img.onload = () => live && setSize({ src, value: { width: img.naturalWidth, height: img.naturalHeight } });
    img.onerror = () => live && setSize({ src, value: "error" });
    img.src = src;
    return () => {
      live = false;
    };
  }, [src]);
  return size && size.src === src ? size.value : null;
}

type Editing = { kind: CropKind; picture: SourcePicture } | { kind: CropKind; reposition: string; crop: CropRect | null };

/**
 * Edit my profile's "Logo and cover": each with its picture (or "No image
 * yet"), Choose / Change, Reposition and Remove; choosing or repositioning
 * opens the crop editor.
 */
export function ProfileImagesEditor({ profileId, state, copy }: { profileId: string; state: ProfileImagesState; copy: ImagesCopy }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [status, setStatus] = useState("");
  const [pending, start] = useTransition();
  const logoInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const inputs = { logo: logoInput, cover: coverInput };
  const picked = editing && "picture" in editing ? editing.picture.url : null;
  useEffect(() => () => (picked ? URL.revokeObjectURL(picked) : undefined), [picked]);

  const choose = async (kind: CropKind, file: File | undefined) => {
    if (!file) return;
    setStatus("");
    const picture = await shrinkSource(file);
    if (!picture) return setStatus(copy.bad);
    setEditing({ kind, picture });
  };
  const done = (ok: boolean, message: string) => {
    if (!ok) return setStatus(copy.failed);
    setEditing(null);
    setStatus(message);
    showToast(message);
    router.refresh();
  };
  const save = (crop: CropRect) =>
    start(async () => {
      if (!editing) return;
      if ("picture" in editing) return done(await uploadFramedImage(profileId, editing.kind, editing.picture, crop), copy.saved);
      const result = await repositionProfileImageAction(profileId, editing.kind, crop).catch(() => null);
      done(Boolean(result?.ok), copy.saved);
    });
  const remove = (kind: CropKind) =>
    start(async () => {
      const result = await resetProfileImageAction(profileId, kind).catch(() => null);
      done(Boolean(result?.ok), copy.removed);
    });

  const slot = (kind: CropKind) => {
    const url = kind === "logo" ? state.logoUrl : state.coverUrl;
    const source = (kind === "logo" ? state.logoSourceUrl : state.coverSourceUrl) ?? url;
    const crop = kind === "logo" ? (state.logoSourceUrl ? state.logoCrop : null) : state.coverSourceUrl ? state.coverCrop : null;
    return (
      <div className={`rgn-image-slot rgn-image-slot-${kind}`}>
        <span className="rgn-image-label">{kind === "logo" ? copy.logo : copy.cover}</span>
        <div className="rgn-image-preview">
          {/* eslint-disable-next-line @next/next/no-img-element -- the member's own stored logo or cover. */}
          {url ? <img src={url} alt="" /> : <span className="muted small">{copy.none}</span>}
        </div>
        <div className="rgn-image-actions">
          <button type="button" className="btn sm" disabled={pending} onClick={() => inputs[kind].current?.click()}>
            <ProfileIcon name="image" /> {url ? copy.change : copy.choose}
          </button>
          {url && source ? (
            <button type="button" className="btn ghost sm" disabled={pending} onClick={() => setEditing({ kind, reposition: source, crop })}>
              {copy.reposition}
            </button>
          ) : null}
          {url ? (
            <button type="button" className="btn ghost sm" disabled={pending} onClick={() => remove(kind)}>
              {copy.remove}
            </button>
          ) : null}
          <input
            ref={inputs[kind]}
            type="file"
            hidden
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(event) => {
              void choose(kind, event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </div>
      </div>
    );
  };

  return (
    <fieldset className="rgn-profile-images">
      <legend>{copy.title}</legend>
      <p className="hint">{copy.hint}</p>
      <div className="rgn-image-slots">
        {slot("cover")}
        {slot("logo")}
      </div>
      <p className="muted small" role="status">
        {status}
      </p>
      {editing ? <CropDialog editing={editing} copy={copy} busy={pending} onSave={save} onCancel={() => setEditing(null)} /> : null}
    </fieldset>
  );
}

function CropDialog({ editing, copy, busy, onSave, onCancel }: { editing: Editing; copy: ImagesCopy; busy: boolean; onSave: (crop: CropRect) => void; onCancel: () => void }) {
  const remote = "reposition" in editing ? editing.reposition : null;
  const size = useNaturalSize(remote);
  const title = editing.kind === "cover" ? copy.cropCover : copy.cropLogo;
  let body: ReactNode;
  if ("picture" in editing) {
    body = <CropEditor kind={editing.kind} src={editing.picture.url} width={editing.picture.width} height={editing.picture.height} copy={copy} busy={busy} onSave={onSave} onCancel={onCancel} />;
  } else if (size === "error") {
    body = <p className="muted small">{copy.failed}</p>;
  } else if (!size) {
    body = <p className="muted small">…</p>;
  } else {
    body = <CropEditor kind={editing.kind} src={editing.reposition} width={size.width} height={size.height} initial={editing.crop} copy={copy} busy={busy} onSave={onSave} onCancel={onCancel} />;
  }
  return (
    <Modal title={title} size="wide" closeLabel={copy.cancel} onClose={busy ? () => undefined : onCancel}>
      {body}
    </Modal>
  );
}
