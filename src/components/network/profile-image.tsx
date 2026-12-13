"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";

import { repositionProfileImageAction, resetProfileImageAction } from "@/lib/club/profile-actions";
import type { CropRect } from "@/lib/club/profile-crop";
import type { ProfileCopy } from "@/lib/i18n/network-profile";

import { Modal } from "./modal";
import { CropEditor, shrinkSource, uploadFramedImage, type ImagesCopy, type SourcePicture } from "./profile-crop";
import { Icon } from "./icon";
import { ProfileIcon } from "./profile-icon";
import { showToast } from "./profile-toast";

/**
 * The owner's pencils on the logo and the cover, and the image modal (the
 * design's profileImageModal / readProfileImage). Since 12 Dec 2026 the
 * chosen picture opens the reframe editor (profile-crop.tsx: drag, zoom,
 * the phone band on the cover) and is sent with its crop to
 * /api/network/profile-image, which keeps the original and cuts the shown
 * picture; "Reposition" frames the kept original again. "Reset to default"
 * removes it.
 */

export type ImageCopy = ProfileCopy["image"] & { close: string; generic: string; crop: ImagesCopy };

/** The kept original and its crop, for "Reposition". */
export type ImageSource = { url: string; crop: CropRect | null } | null;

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
  source = null,
  preview,
  copy,
}: {
  profileId: string;
  kind: "logo" | "cover";
  hasImage: boolean;
  /** The kept original (or the shown picture for one uploaded before originals were kept). */
  source?: ImageSource;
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
      {open ? <ImageModal profileId={profileId} kind={kind} hasImage={hasImage} source={source} preview={preview} copy={copy} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function ImageModal({ profileId, kind, hasImage, source, preview, copy, onClose }: { profileId: string; kind: "logo" | "cover"; hasImage: boolean; source: ImageSource; preview: ReactNode; copy: ImageCopy; onClose: () => void }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<SourcePicture | null>(null);
  const [reframe, setReframe] = useState<{ width: number; height: number } | null>(null);
  const [status, setStatus] = useState(copy.status);
  const [pending, start] = useTransition();
  useEffect(() => () => (draft ? URL.revokeObjectURL(draft.url) : undefined), [draft]);
  const logo = kind === "logo";
  const read = async (file: File | undefined) => {
    if (!file) return;
    setDraft(null);
    setReframe(null);
    const picture = await shrinkSource(file);
    if (!picture) return setStatus(copy.bad);
    setDraft(picture);
    setStatus("");
  };
  const finish = (ok: boolean) => {
    if (!ok) return setStatus(copy.crop.failed);
    showToast(copy.saved);
    onClose();
    router.refresh();
  };
  const save = (crop: CropRect) =>
    start(async () => {
      if (draft) return finish(await uploadFramedImage(profileId, kind, draft, crop));
      const result = await repositionProfileImageAction(profileId, kind, crop).catch(() => null);
      finish(Boolean(result?.ok));
    });
  const startReframe = () => {
    if (!source) return;
    const img = new Image();
    img.onload = () => setReframe({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => setStatus(copy.crop.failed);
    img.src = source.url;
  };
  const reset = () =>
    start(async () => {
      const result = await resetProfileImageAction(profileId, kind).catch(() => null);
      if (result?.ok) {
        onClose();
        router.refresh();
      } else setStatus(copy.generic);
    });
  const editing = draft ? { src: draft.url, width: draft.width, height: draft.height, initial: null } : reframe && source ? { src: source.url, ...reframe, initial: source.crop } : null;
  return (
    <Modal title={logo ? copy.logoTitle : copy.coverTitle} size="wide" closeLabel={copy.close} onClose={onClose}>
      {editing ? (
        <CropEditor
          kind={kind}
          src={editing.src}
          width={editing.width}
          height={editing.height}
          initial={editing.initial}
          copy={copy.crop}
          busy={pending}
          onSave={save}
          onCancel={() => {
            setDraft(null);
            setReframe(null);
            setStatus(copy.status);
          }}
        />
      ) : (
        <>
          <div className={`profile-image-preview ${logo ? "logo-preview" : "cover-preview"}`}>{preview}</div>
          <div className="profile-image-upload">
            <button type="button" className="btn primary" onClick={() => input.current?.click()} disabled={pending}>
              <ProfileIcon name="image" /> {logo ? copy.chooseLogo : copy.chooseCover}
            </button>
            {hasImage && source ? (
              <button type="button" className="btn" onClick={startReframe} disabled={pending}>
                <Icon name="edit" /> {copy.crop.reposition}
              </button>
            ) : null}
            <span className="muted small">{logo ? copy.logoHint : copy.coverHint}</span>
          </div>
          {hasImage ? (
            <div className="form-footer">
              <button type="button" className="btn ghost" onClick={reset} disabled={pending}>
                {copy.reset}
              </button>
            </div>
          ) : null}
        </>
      )}
      <p className="muted small" role="status">
        {status}
      </p>
      <input
        ref={input}
        type="file"
        hidden
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={(event) => {
          void read(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
    </Modal>
  );
}
