import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import { createClient } from "@supabase/supabase-js";

import { MAX_PROJECT_FILE_BYTES, PROJECT_FILE_TYPES } from "./workspace-shared";

/**
 * Where a website project's files live: a PRIVATE Supabase Storage bucket
 * (client, 2026-12-08: files only inside the project chat, private, signed
 * links). Same account and key as the article pictures (lib/images/storage.ts),
 * but unlike those the bucket is not public: nothing in it has an address
 * anyone can open. Every download goes through app/api/website-projects/files,
 * which checks the reader may see the file and then redirects to a signed link
 * that lives a few minutes.
 *
 * Uploads go straight from the browser to a signed upload address (a server
 * action's body is limited far below 10 MB); the server then checks what
 * arrived (lib/website-projects/service.ts finishUpload).
 *
 * A DEVELOPER'S MACHINE WITHOUT SUPABASE keeps the files in .data/ under the
 * project folder, outside public/, served by the same route after the same
 * check. Never in production: there, no storage means no uploads.
 */

const BUCKET = "website-project-files";
/** How long a download link works. Enough to start the download, short enough not to be worth sharing. */
const SIGNED_SECONDS = 300;

function config(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return url && key ? { url, key } : null;
}

/** True when files go to Supabase. */
export function isProjectStorageConfigured(): boolean {
  return config() !== null;
}

/** The local stand-in, on a developer's machine only. */
export function usesDevStorage(): boolean {
  return !isProjectStorageConfigured() && process.env.NODE_ENV !== "production";
}

/** Whether files can be uploaded at all here. */
export function projectStorageAvailable(): boolean {
  return isProjectStorageConfigured() || usesDevStorage();
}

function client() {
  const settings = config();
  if (!settings) throw new Error("Project file storage is not configured: set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
  return createClient(settings.url, settings.key, { auth: { persistSession: false } });
}

let bucketReady: Promise<void> | null = null;

/** The private bucket, created the first time it is needed, with the size and type limits set on it too. */
function ensureBucket(): Promise<void> {
  bucketReady ??= (async () => {
    const storage = client().storage;
    const { data } = await storage.getBucket(BUCKET);
    if (data) return;
    const { error } = await storage.createBucket(BUCKET, {
      public: false,
      fileSizeLimit: MAX_PROJECT_FILE_BYTES,
      allowedMimeTypes: Object.keys(PROJECT_FILE_TYPES),
    });
    if (error && !/already exists/i.test(error.message)) throw new Error(`Could not create the project files bucket: ${error.message}`);
  })().catch((error) => {
    bucketReady = null;
    throw error;
  });
  return bucketReady;
}

/** A file's key: the workspace, the project, the file's own id. Nothing the customer typed. */
export function projectFilePath(organizationId: string, projectId: string, fileId: string, extension: string): string {
  return `${organizationId}/${projectId}/${fileId}.${extension}`;
}

/* ------------------------------------------------------------- dev store */

function devRoot(): string {
  return `${process.cwd().replace(/\\/g, "/")}/.data/${BUCKET}`;
}

function devSecret(): string {
  return process.env.BETTER_AUTH_SECRET || "repget-dev-only";
}

/** A token for one path and one purpose, so the dev route stores or serves exactly what the server allowed. */
export function devToken(path: string, purpose: "put" | "get"): string {
  return createHmac("sha256", devSecret()).update(`${purpose}:${path}`).digest("base64url");
}

export function checkDevToken(path: string, purpose: "put" | "get", token: string): boolean {
  const expected = Buffer.from(devToken(path, purpose));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** A safe dev path: the same shape as projectFilePath, nothing that climbs out. */
export function isProjectFilePath(path: string): boolean {
  return /^[A-Za-z0-9_-]{1,80}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.[a-z]{2,4}$/.test(path);
}

export async function writeDevFile(path: string, data: Uint8Array): Promise<void> {
  if (!usesDevStorage() || !isProjectFilePath(path)) throw new Error("Not available");
  const { mkdir, writeFile } = await import("node:fs/promises");
  const file = `${devRoot()}/${path}`;
  await mkdir(file.slice(0, file.lastIndexOf("/")), { recursive: true });
  await writeFile(file, data);
}

export async function readDevFile(path: string): Promise<Buffer | null> {
  if (!usesDevStorage() || !isProjectFilePath(path)) return null;
  const { readFile } = await import("node:fs/promises");
  try {
    return await readFile(`${devRoot()}/${path}`);
  } catch {
    return null;
  }
}

function appBase(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3001").replace(/\/+$/, "");
}

/* ----------------------------------------------------------- operations */

/** The address the browser PUTs the file to. */
export async function signedProjectUpload(path: string): Promise<string> {
  if (usesDevStorage()) return `${appBase()}/api/website-projects/dev-storage?path=${encodeURIComponent(path)}&token=${devToken(path, "put")}`;
  await ensureBucket();
  const { data, error } = await client().storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) throw new Error(`Could not prepare the upload: ${error?.message ?? "no address"}`);
  return data.signedUrl;
}

/** The size of what arrived at `path`, or null when nothing did. */
export async function storedProjectFileSize(path: string): Promise<number | null> {
  if (usesDevStorage()) {
    const data = await readDevFile(path);
    return data ? data.byteLength : null;
  }
  const { data, error } = await client().storage.from(BUCKET).info(path);
  if (error || !data) return null;
  return typeof data.size === "number" ? data.size : null;
}

/** A link that serves the file for a few minutes: as a download under its own name, or inline (pictures). */
export async function signedProjectDownload(path: string, options: { fileName: string; inline: boolean }): Promise<string | null> {
  if (usesDevStorage()) {
    return `${appBase()}/api/website-projects/dev-storage?path=${encodeURIComponent(path)}&token=${devToken(path, "get")}${options.inline ? "" : `&name=${encodeURIComponent(options.fileName)}`}`;
  }
  const { data, error } = await client()
    .storage.from(BUCKET)
    .createSignedUrl(path, SIGNED_SECONDS, options.inline ? undefined : { download: options.fileName });
  if (error || !data) return null;
  return data.signedUrl;
}

/** Deletes stored files. Says whether storage took them all; a failure is retried by the next run. */
export async function deleteProjectFiles(paths: string[]): Promise<boolean> {
  if (paths.length === 0) return true;
  if (usesDevStorage()) {
    const { rm } = await import("node:fs/promises");
    for (const path of paths) if (isProjectFilePath(path)) await rm(`${devRoot()}/${path}`, { force: true });
    return true;
  }
  if (!isProjectStorageConfigured()) return false;
  const { error } = await client().storage.from(BUCKET).remove(paths);
  if (error) {
    console.error("[website-projects] could not delete files", error.message);
    return false;
  }
  return true;
}
