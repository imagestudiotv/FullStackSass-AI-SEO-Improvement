import "server-only";

import { randomUUID } from "node:crypto";

import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

import { ALLOWED_IMAGE_TYPES, isImageStorageConfigured, storePictureWithSmall } from "@/lib/images/storage";

/**
 * Impact's pictures: a project's cover, and the screenshots that show where
 * a number comes from (docs/impact.md, "Pictures"). Both are opened and
 * saved again as WebP, so what is stored is a picture and nothing else, and
 * what a phone writes into a file (place, device) is gone.
 *
 * A cover is public and lives with the site's other pictures. EVIDENCE IS
 * PRIVATE: its own bucket without public addresses. A row keeps the address
 * of app/api/impact/evidence, which asks each time who may see it and then
 * hands out a link that lives a few minutes. On a developer's machine
 * without Supabase it is kept in .data/, never in production.
 */

/** What the browser sends after making it smaller itself; under the platform's limit for one request. */
export const PICTURE_MAX_BYTES = 4 * 1024 * 1024;
const BUCKET = "impact-evidence";
const SIGNED_SECONDS = 300;

export type PictureError = "storage" | "file_type" | "file_size";

async function asWebp(file: unknown, edge: number): Promise<{ ok: true; data: Buffer } | { ok: false; error: PictureError }> {
  if (!(file instanceof Blob) || file.size === 0 || !(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)) return { ok: false, error: "file_type" };
  if (file.size > PICTURE_MAX_BYTES) return { ok: false, error: "file_size" };
  try {
    const data = await sharp(Buffer.from(await file.arrayBuffer()), { animated: false, failOn: "error", limitInputPixels: 60_000_000 })
      .rotate()
      .resize({ width: edge, height: edge, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer();
    return { ok: true, data };
  } catch {
    return { ok: false, error: "file_type" };
  }
}

/** Stores a cover and its smaller copy; the public address. */
export async function storeCover(organizationId: string, file: unknown): Promise<{ ok: true; url: string } | { ok: false; error: PictureError }> {
  if (!isImageStorageConfigured()) return { ok: false, error: "storage" };
  const picture = await asWebp(file, 2400);
  if (!picture.ok) return picture;
  const small = await sharp(picture.data).resize({ width: 900, height: 900, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  return { ok: true, url: await storePictureWithSmall(`impact/${organizationId}`, "cover", picture.data, { data: small, edge: 900 }) };
}

const usesDevStorage = () => !isImageStorageConfigured() && process.env.NODE_ENV !== "production";
const devFolder = (projectId: string) => `${process.cwd().replace(/\\/g, "/")}/.data/${BUCKET}/${projectId}`;

function bucket() {
  const storage = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "", process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "", { auth: { persistSession: false } }).storage;
  return { storage, files: storage.from(BUCKET) };
}

let bucketReady: Promise<void> | null = null;

/** The private bucket, made the first time it is needed. */
function ensureBucket(): Promise<void> {
  bucketReady ??= (async () => {
    const { storage } = bucket();
    const { data } = await storage.getBucket(BUCKET);
    if (data) return;
    const { error } = await storage.createBucket(BUCKET, { public: false, fileSizeLimit: PICTURE_MAX_BYTES * 2, allowedMimeTypes: ["image/webp"] });
    if (error && !/already exists/i.test(error.message)) throw new Error(`Could not create the evidence bucket: ${error.message}`);
  })().catch((error) => {
    bucketReady = null;
    throw error;
  });
  return bucketReady;
}

/** Stores a screenshot; the address a publication keeps (links.ts EVIDENCE_PATH). */
export async function storeEvidence(projectId: string, file: unknown): Promise<{ ok: true; url: string } | { ok: false; error: PictureError }> {
  if (!isImageStorageConfigured() && !usesDevStorage()) return { ok: false, error: "storage" };
  const picture = await asWebp(file, 2000);
  if (!picture.ok) return picture;
  const name = `${randomUUID()}.webp`;
  if (usesDevStorage()) {
    const { mkdir, writeFile } = await import("node:fs/promises");
    await mkdir(devFolder(projectId), { recursive: true });
    await writeFile(`${devFolder(projectId)}/${name}`, picture.data);
  } else {
    await ensureBucket();
    const { error } = await bucket().files.upload(`${projectId}/${name}`, picture.data, { contentType: "image/webp", upsert: false });
    if (error) throw new Error(`Could not store the evidence: ${error.message}`);
  }
  return { ok: true, url: `/api/impact/evidence/${projectId}/${name}` };
}

/** The stored screenshot: a short-lived link, or on a developer's machine the file itself. Null when it is gone. The caller has checked who asks. */
export async function openEvidence(projectId: string, name: string): Promise<{ link: string } | { data: Buffer } | null> {
  if (usesDevStorage()) {
    const { readFile } = await import("node:fs/promises");
    return readFile(`${devFolder(projectId)}/${name}`).then(
      (data) => ({ data }),
      () => null,
    );
  }
  if (!isImageStorageConfigured()) return null;
  const { data, error } = await bucket().files.createSignedUrl(`${projectId}/${name}`, SIGNED_SECONDS);
  return error || !data ? null : { link: data.signedUrl };
}

/** Deletes every screenshot of a project that is gone. Best effort: they are private and nothing points at them any more. */
export async function dropEvidence(projectId: string): Promise<void> {
  try {
    if (usesDevStorage()) {
      const { rm } = await import("node:fs/promises");
      await rm(devFolder(projectId), { recursive: true, force: true });
      return;
    }
    if (!isImageStorageConfigured()) return;
    const { files } = bucket();
    const { data } = await files.list(projectId, { limit: 1000 });
    if (data?.length) await files.remove(data.map((file) => `${projectId}/${file.name}`));
  } catch (error) {
    console.error("[impact] a deleted project's evidence was not removed", error);
  }
}
