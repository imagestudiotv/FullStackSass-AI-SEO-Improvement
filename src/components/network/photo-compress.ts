"use client";

import { fitWithin, frameAround, POST_IMAGE_COMPRESS, POST_IMAGE_UPLOAD_MAX_BYTES } from "@/lib/club/post-rules";

/**
 * Shrinks a photo in the browser before it is uploaded (Daniel, 12 Dec 2026:
 * large phone photos must upload): drawn upright (createImageBitmap honours
 * the EXIF orientation) on a canvas at most 2048 px on its longest side and
 * saved as WebP q0.85, so a 12 MB phone original becomes a few hundred KB,
 * far under Vercel's 4.5 MB request limit. No library. Where the browser
 * cannot decode or encode it (an old Safari, an unusual format), the
 * original is sent when it is small enough for the server; otherwise null.
 * `shape` (width / height): the picture is put whole on a dark frame of that shape (a video's cover).
 */
export async function compressPhoto(file: File, shape: number | null = null): Promise<{ blob: Blob; width: number; height: number } | null> {
  try {
    const bitmap = await decode(file);
    try {
      const whole = fitWithin(bitmap.width, bitmap.height, POST_IMAGE_COMPRESS.edge);
      const size = shape ? frameAround(bitmap.width, bitmap.height, shape, POST_IMAGE_COMPRESS.edge) : { ...whole, x: 0, y: 0, w: whole.width, h: whole.height };
      const canvas = document.createElement("canvas");
      canvas.width = size.width;
      canvas.height = size.height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("no canvas");
      context.imageSmoothingQuality = "high";
      if (shape) {
        // The player's own background (network.css .feed-video).
        context.fillStyle = "#18191c";
        context.fillRect(0, 0, size.width, size.height);
      }
      context.drawImage(bitmap.source, size.x, size.y, size.w, size.h);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", POST_IMAGE_COMPRESS.quality));
      // Safari before 17 writes PNG for "image/webp": fine while it stays small; JPEG when it does not.
      const small = blob && blob.size <= POST_IMAGE_UPLOAD_MAX_BYTES ? blob : await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", POST_IMAGE_COMPRESS.quality));
      if (!small || small.size > POST_IMAGE_UPLOAD_MAX_BYTES) throw new Error("too big");
      return { blob: small, width: size.width, height: size.height };
    } finally {
      bitmap.close();
    }
  } catch {
    if (file.size > 0 && file.size <= POST_IMAGE_UPLOAD_MAX_BYTES && /^image\//.test(file.type)) return { blob: file, width: 0, height: 0 };
    return null;
  }
}

type Decoded = { source: CanvasImageSource; width: number; height: number; close: () => void };

async function decode(file: File): Promise<Decoded> {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
}

/** Sends one prepared photo to /api/network/post-image with upload progress (0..1). `cover`: a video's cover, stored without the gallery's thumbnail. */
export function uploadPostPhoto(blob: Blob, asProfileId: string, onProgress: (share: number) => void, signal?: AbortSignal, cover = false): Promise<{ url: string; thumbUrl: string | null; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    const type = blob.type || "image/webp";
    form.set("file", new File([blob], `photo.${type.split("/")[1] ?? "webp"}`, { type }));
    form.set("as", asProfileId);
    if (cover) form.set("use", "cover");
    const request = new XMLHttpRequest();
    request.open("POST", "/api/network/post-image");
    request.responseType = "json";
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.min(1, event.loaded / event.total));
    };
    request.onload = () => {
      const body = (request.response ?? {}) as { url?: string; thumbUrl?: string; width?: number; height?: number; error?: string };
      if (request.status >= 200 && request.status < 300 && body.url) resolve({ url: body.url, thumbUrl: body.thumbUrl ?? null, width: Number(body.width) || 0, height: Number(body.height) || 0 });
      else reject(new Error(body.error ?? (request.status === 413 ? "photo" : "generic")));
    };
    request.onerror = () => reject(new Error("generic"));
    request.onabort = () => reject(new Error("aborted"));
    signal?.addEventListener("abort", () => request.abort(), { once: true });
    request.send(form);
  });
}
