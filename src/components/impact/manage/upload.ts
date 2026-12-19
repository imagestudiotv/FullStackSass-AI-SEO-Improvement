"use client";

import type { ManageError } from "@/lib/impact/manage-types";

const PICK_MAX_BYTES = 30 * 1024 * 1024;
/** Under the platform's limit for one request (lib/impact/pictures.ts). */
const SEND_MAX_BYTES = 3.5 * 1024 * 1024;

/** The chosen picture, made small enough to send: at most `edge` pixels on its longer side. Null when it cannot be read. */
async function shrink(file: File, edge: number): Promise<Blob | null> {
  const address = URL.createObjectURL(file);
  try {
    const picture = new Image();
    picture.src = address;
    await picture.decode();
    const scale = Math.min(1, edge / Math.max(picture.naturalWidth, picture.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(picture.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(picture.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.9, 0.8, 0.65]) {
      let blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
      // A browser that cannot write WebP answers with a PNG, which is far larger.
      if (blob && blob.type !== "image/webp") blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size <= SEND_MAX_BYTES) return blob;
    }
    return null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(address);
  }
}

/** Sends a cover or a screenshot to app/api/impact/upload; its address, or why not. */
export async function uploadPicture(file: File, kind: "cover" | "evidence", projectId?: string): Promise<{ url: string } | { error: ManageError }> {
  if (!/^image\/(?:png|jpeg|webp)$/.test(file.type)) return { error: "file_type" };
  if (file.size > PICK_MAX_BYTES) return { error: "file_size" };
  const picture = await shrink(file, kind === "cover" ? 2400 : 2000);
  if (!picture) return { error: "file_type" };
  const form = new FormData();
  form.set("kind", kind);
  form.set("file", picture, "picture");
  if (projectId) form.set("project", projectId);
  try {
    const response = await fetch("/api/impact/upload", { method: "POST", body: form });
    const body = (await response.json()) as { url?: string; error?: ManageError };
    return body.url ? { url: body.url } : { error: body.error ?? "generic" };
  } catch {
    return { error: "generic" };
  }
}
