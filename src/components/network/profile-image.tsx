"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";

import { resetProfileImageAction, uploadProfileImageAction } from "@/lib/club/profile-actions";
import { format } from "@/lib/i18n/format";
import type { ProfileCopy } from "@/lib/i18n/network-profile";

import { Icon } from "./icon";
import { Modal } from "./modal";
import { ProfileIcon } from "./profile-icon";
import { showToast } from "./profile-toast";

/**
 * The owner's pencils on the logo and the cover, and the image modal (the
 * design's profileImageModal / readProfileImage): the chosen picture is
 * cropped in the browser to the exact frame (512 x 512 logo, 1440 x 320
 * cover) as WebP, shown with its size, then saved; the server re-encodes it
 * (lib/club/profile-images.ts). "Reset to default" removes it.
 */

export type ImageCopy = ProfileCopy["image"] & { close: string; generic: string };

const FRAME = { logo: { width: 512, height: 512 }, cover: { width: 1440, height: 320 } } as const;
const MAX_BYTES = 10 * 1024 * 1024;

/** Crops and scales the file to cover the frame, centred, as WebP. */
export async function cropToWebp(file: File, width: number, height: number, contain = false): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = contain ? Math.min(1, width / img.naturalWidth, height / img.naturalHeight) : Math.max(width / img.naturalWidth, height / img.naturalHeight);
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = contain ? w : width;
    canvas.height = contain ? h : height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no canvas");
    context.drawImage(img, contain ? 0 : (width - w) / 2, contain ? 0 : (height - h) / 2, w, h);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.84));
    if (!blob) throw new Error("no blob");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function ImagePencil({
  profileId,
  kind,
  hasImage,
  preview,
  copy,
}: {
  profileId: string;
  kind: "logo" | "cover";
  hasImage: boolean;
  /** The current logo or cover, shown until a new picture is chosen. */
  preview: ReactNode;
  copy: ImageCopy & { pencil: string };
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={`${kind === "logo" ? "profile-avatar-edit" : "profile-cover-edit"} profile-pencil`}
        title={copy.pencil}
        aria-label={copy.pencil}
        onClick={() => setOpen(true)}
      >
        <Icon name="edit" />
      </button>
      {open ? <ImageModal profileId={profileId} kind={kind} hasImage={hasImage} preview={preview} copy={copy} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function ImageModal({ profileId, kind, hasImage, preview, copy, onClose }: { profileId: string; kind: "logo" | "cover"; hasImage: boolean; preview: ReactNode; copy: ImageCopy; onClose: () => void }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<{ blob: Blob; url: string } | null>(null);
  const [status, setStatus] = useState(copy.status);
  const [pending, start] = useTransition();
  useEffect(() => () => (draft ? URL.revokeObjectURL(draft.url) : undefined), [draft]);
  const logo = kind === "logo";
  const read = async (file: File | undefined) => {
    if (!file) return;
    setDraft(null);
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type) || file.size > MAX_BYTES) {
      setStatus(copy.bad);
      return;
    }
    try {
      const blob = await cropToWebp(file, FRAME[kind].width, FRAME[kind].height);
      setDraft({ blob, url: URL.createObjectURL(blob) });
      setStatus(format(copy.ready, { size: Math.max(1, Math.round(blob.size / 1024)) }));
    } catch {
      setStatus(copy.unreadable);
    }
  };
  const save = () =>
    start(async () => {
      if (!draft) return;
      const form = new FormData();
      form.set("profileId", profileId);
      form.set("kind", kind);
      form.set("file", new File([draft.blob], `${kind}.webp`, { type: "image/webp" }));
      const result = await uploadProfileImageAction(form).catch(() => null);
      if (result?.ok) {
        showToast(copy.saved);
        onClose();
        router.refresh();
      } else setStatus(result && !result.ok ? ((copy.errors as Record<string, string>)[result.error] ?? copy.generic) : copy.generic);
    });
  const reset = () =>
    start(async () => {
      const result = await resetProfileImageAction(profileId, kind).catch(() => null);
      if (result?.ok) {
        onClose();
        router.refresh();
      } else setStatus(copy.generic);
    });
  return (
    <Modal title={logo ? copy.logoTitle : copy.coverTitle} size="wide" closeLabel={copy.close} onClose={onClose}>
      <div className={`profile-image-preview ${logo ? "logo-preview" : "cover-preview"}`}>
        {draft ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local preview (blob: URL) of the picture being chosen.
          <img className="image-edit-result" src={draft.url} alt={copy.preview} />
        ) : (
          preview
        )}
      </div>
      <div className="profile-image-upload">
        <button type="button" className="btn primary" onClick={() => input.current?.click()} disabled={pending}>
          <ProfileIcon name="image" /> {logo ? copy.chooseLogo : copy.chooseCover}
        </button>
        <input ref={input} type="file" hidden accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => void read(event.target.files?.[0])} />
        <span className="muted small">{logo ? copy.logoHint : copy.coverHint}</span>
      </div>
      <p className="muted small" role="status">
        {status}
      </p>
      <div className="form-footer">
        {hasImage ? (
          <button type="button" className="btn ghost" onClick={reset} disabled={pending}>
            {copy.reset}
          </button>
        ) : null}
        <button type="button" className="btn primary" onClick={save} disabled={!draft || pending}>
          <Icon name="check" /> {copy.save}
        </button>
      </div>
    </Modal>
  );
}
