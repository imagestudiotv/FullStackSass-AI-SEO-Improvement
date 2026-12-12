import "server-only";

import { createClient } from "@supabase/supabase-js";

/**
 * Where website screenshots live: the PRIVATE Supabase Storage bucket
 * "site-intel" (same account and key as the article pictures and the
 * website project files, lib/website-projects/files.ts). Nothing in it has a
 * public address: pages show a picture through /api/opportunities/image,
 * which checks the reader may see it and then redirects to a signed link that
 * lives a few minutes.
 *
 * The bucket is created the first time it is needed (private, pictures only,
 * 12 MB each); the owner may also create it by hand in Supabase.
 *
 * Without Supabase (a developer machine, a test) nothing is stored and the
 * callers carry on without pictures.
 */

export const SITE_INTEL_BUCKET = "site-intel";
const MAX_BYTES = 12 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

function config(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return url && key ? { url, key } : null;
}

export function siteIntelStorageAvailable(): boolean {
  return config() !== null;
}

function client() {
  const settings = config();
  if (!settings) throw new Error("Site-intel storage is not configured: set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
  return createClient(settings.url, settings.key, { auth: { persistSession: false } });
}

let bucketReady: Promise<void> | null = null;

function ensureBucket(): Promise<void> {
  bucketReady ??= (async () => {
    const storage = client().storage;
    const { data } = await storage.getBucket(SITE_INTEL_BUCKET);
    if (data) return;
    const { error } = await storage.createBucket(SITE_INTEL_BUCKET, { public: false, fileSizeLimit: MAX_BYTES, allowedMimeTypes: TYPES });
    if (error && !/already exists/i.test(error.message)) throw new Error(`Could not create the site-intel bucket: ${error.message}`);
  })().catch((error) => {
    bucketReady = null;
    throw error;
  });
  return bucketReady;
}

/** A picture's key: the website, the record, the picture's role. Nothing a customer typed. */
export function siteIntelPath(websiteId: string, recordId: string, name: string, extension = "jpg"): string {
  return `${websiteId}/${recordId}/${name.replace(/[^a-z0-9-]/gi, "")}.${extension}`;
}

export function extensionFor(contentType: string): string {
  return contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg";
}

/** Stores a picture; returns its path, or null when storage is not set up or refused it. */
export async function storeSiteIntelImage(path: string, data: Buffer, contentType: string): Promise<string | null> {
  if (!siteIntelStorageAvailable() || !TYPES.includes(contentType) || data.byteLength > MAX_BYTES) return null;
  try {
    await ensureBucket();
    const { error } = await client().storage.from(SITE_INTEL_BUCKET).upload(path, data, { contentType, upsert: true });
    if (error) {
      console.error("[site-intel] could not store", path, error.message);
      return null;
    }
    return path;
  } catch (error) {
    console.error("[site-intel] could not store", path, error);
    return null;
  }
}

/** A link that serves the picture for `seconds`. */
export async function signedSiteIntelUrl(path: string, seconds = 300): Promise<string | null> {
  if (!siteIntelStorageAvailable()) return null;
  const { data, error } = await client().storage.from(SITE_INTEL_BUCKET).createSignedUrl(path, seconds);
  if (error || !data) return null;
  return data.signedUrl;
}

/** The stored bytes (to copy a picture into a website project's files). */
export async function readSiteIntelImage(path: string): Promise<Buffer | null> {
  if (!siteIntelStorageAvailable()) return null;
  const { data, error } = await client().storage.from(SITE_INTEL_BUCKET).download(path);
  if (error || !data) return null;
  const bytes = Buffer.from(await data.arrayBuffer());
  return bytes.byteLength > MAX_BYTES ? null : bytes;
}

export async function deleteSiteIntelImages(paths: string[]): Promise<boolean> {
  if (paths.length === 0) return true;
  if (!siteIntelStorageAvailable()) return false;
  const { error } = await client().storage.from(SITE_INTEL_BUCKET).remove(paths);
  return !error;
}
