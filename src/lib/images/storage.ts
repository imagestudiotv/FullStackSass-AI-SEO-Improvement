/*
  Server only: this module holds the service role key, which bypasses
  row-level security (see below). Imported into browser code it would not leak
  the key - Next inlines only NEXT_PUBLIC_ variables - it would quietly find no
  storage instead. This makes that mistake a build error (client's launch
  review, 2026-10-03).
*/
import "server-only";

import { createClient } from "@supabase/supabase-js";

import { imageFileName } from "@/lib/publishing/image-names";

import { smallCopy } from "./small-copy";

/**
 * Where an article's image lives before it is published.
 *
 * Generated images used to exist only inside the job that made them: held in
 * memory, uploaded to the customer's CMS at publish, and gone otherwise. That
 * is enough for "write an article and publish it" and nothing else. It cannot
 * support looking at the picture before publishing, replacing one you dislike,
 * or uploading your own — all of which need the file to outlive the request.
 *
 * Supabase Storage rather than a new provider: the database is already there,
 * so this is a bucket and a key rather than another account, another bill and
 * another set of credentials to lose.
 *
 * The service role key is used because uploads happen in server actions and
 * background jobs on behalf of a customer who has no Supabase identity. It
 * MUST never reach the browser — it bypasses row-level security entirely.
 */

const BUCKET = "article-images";

/** 8MB. Comfortably above a generated PNG, below anything worth worrying about. */
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/** What a customer may upload. Formats a CMS will accept and a browser renders. */
export const ALLOWED_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;

function config(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return url && key ? { url, key } : null;
}

/**
 * True when images can be stored.
 *
 * Everything that stores an image checks this first and degrades rather than
 * throwing: without storage the product still writes and publishes articles
 * exactly as it did before, it just cannot hold a picture in between.
 */
export function isImageStorageConfigured(): boolean {
  return config() !== null;
}

function client() {
  const settings = config();
  if (!settings) {
    throw new Error(
      "Image storage is not configured: set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY",
    );
  }
  return createClient(settings.url, settings.key, {
    auth: { persistSession: false },
  });
}

/** File extension for a stored MIME type. */
function extensionFor(contentType: string): string {
  if (contentType === "image/jpeg") return "jpg";
  if (contentType === "image/webp") return "webp";
  return "png";
}

/**
 * Stores an image and returns a public URL for it.
 *
 * Keyed by website and article so a bucket listing is readable and one
 * customer's files are not interleaved with another's.
 *
 * Named after what it shows when `name` says (client, 2026-10-20: the blog's
 * pictures were "just numbers"): "reach-keyword-planner-without-running-ads.webp",
 * with "-2", "-3"... when that name is taken in the folder (lib/publishing/
 * image-names.ts makes the name). Without a name - or one that says nothing,
 * like a pasted "image.png" - a time-and-random one, "1792386573592-7aj2a9.webp".
 *
 * Never stored over an existing file (upsert off): replacing an image at a
 * fixed path would leave the old picture on screen until browser and CDN
 * caches expired, which reads as the replace button not working.
 *
 * `cacheControl` (seconds, Supabase's max-age; default 3600): a caller whose
 * files never change, like the Network's post photos, asks for a year.
 */
export async function storeArticleImage(
  websiteId: string,
  articleId: string,
  data: Buffer,
  contentType: string,
  name?: string | null,
  options: { cacheControl?: string } = {},
): Promise<string> {
  const bucket = client().storage.from(BUCKET);
  const folder = `${websiteId}/${articleId}`;
  const extension = extensionFor(contentType);
  const upload = (file: string) => bucket.upload(`${folder}/${file}`, data, { contentType, upsert: false, ...(options.cacheControl ? { cacheControl: options.cacheControl } : {}) });
  const published = (file: string) => bucket.getPublicUrl(`${folder}/${file}`).data.publicUrl;

  const readable = name?.trim() ? imageFileName(name, null) : null;
  if (readable && readable !== "image") {
    const { data: existing } = await bucket.list(folder, { search: readable, limit: 100 });
    const taken = new Set((existing ?? []).map((file) => file.name));
    const free = [readable, ...Array.from({ length: 8 }, (_, index) => `${readable}-${index + 2}`)]
      .map((base) => `${base}.${extension}`)
      .find((file) => !taken.has(file));
    if (free) {
      const { error } = await upload(free);
      if (!error) return published(free);
      // Taken a moment ago by another upload: the time-and-random name below.
      if (!/already exists|duplicate/i.test(error.message)) throw new Error(`Could not store the image: ${error.message}`);
    }
  }

  const file = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
  const { error } = await upload(file);
  if (error) {
    throw new Error(`Could not store the image: ${error.message}`);
  }
  return published(file);
}

/** A year, in seconds: for files whose name is new at every upload, so they never change. */
const UNCHANGING_SECONDS = String(365 * 24 * 60 * 60);

/**
 * Stores a Network picture (WebP) and its smaller copy under one new name,
 * cached for a year, and returns the picture's public URL. The small copy
 * goes first and the picture's name says it is there (small-copy.ts); when
 * the copy could not be stored, the picture gets a plain name and is used
 * alone. `folder` is the whole folder ("network/<profile id>"), `word` an
 * optional first part of the name ("logo").
 */
export async function storePictureWithSmall(folder: string, word: string | null, picture: Buffer, small: { data: Buffer; edge: number } | null): Promise<string> {
  const bucket = client().storage.from(BUCKET);
  const base = `${folder}/${word ? `${word}-` : ""}${Date.now()}-${Math.random().toString(36).slice(2, 8).padEnd(6, "0")}`;
  const upload = async (path: string, data: Buffer) => (await bucket.upload(path, data, { contentType: "image/webp", upsert: false, cacheControl: UNCHANGING_SECONDS })).error;
  let path = `${base}.webp`;
  if (small) {
    const error = await upload(`${base}-w${small.edge}.webp`, small.data).catch((reason: unknown) => reason ?? new Error("not stored"));
    if (error) console.error("[images] a smaller copy was not stored", error);
    else path = `${base}-v${small.edge}.webp`;
  }
  const error = await upload(path, picture);
  if (error) throw new Error(`Could not store the image: ${error.message}`);
  return bucket.getPublicUrl(path).data.publicUrl;
}

/**
 * Images already used somewhere on this website.
 *
 * Offered when inserting a picture into an article, because the useful set is
 * almost always one the customer already has: a photographer reuses the same
 * venue shots, a dentist the same surgery. Buying or generating a new picture
 * for every article is the expensive way to answer a question they have
 * usually already answered.
 *
 * Listed per article folder rather than recursively, because Supabase returns
 * directories rather than descending, and a flat listing of the website prefix
 * gives back folder names with no files in them.
 */
export async function listWebsiteImages(
  websiteId: string,
  limit = 24,
): Promise<{ url: string; name: string }[]> {
  if (!isImageStorageConfigured()) return [];

  const supabase = client();

  const { data: folders, error } = await supabase.storage
    .from(BUCKET)
    .list(websiteId, { limit: 40, sortBy: { column: "created_at", order: "desc" } });

  if (error || !folders) return [];

  const found: { url: string; name: string; at: string }[] = [];

  for (const folder of folders) {
    if (found.length >= limit) break;
    // A file at this level has metadata; a folder does not.
    if (folder.metadata) continue;

    const { data: files } = await supabase.storage
      .from(BUCKET)
      .list(`${websiteId}/${folder.name}`, {
        limit: 10,
        sortBy: { column: "created_at", order: "desc" },
      });

    for (const file of files ?? []) {
      if (!file.metadata) continue;
      const path = `${websiteId}/${folder.name}/${file.name}`;
      const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
      found.push({
        url: data.publicUrl,
        name: file.name,
        at: (file.created_at as string) ?? "",
      });
    }
  }

  // Newest first across every article, not just within each one.
  return found
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit)
    .map(({ url, name }) => ({ url, name }));
}

/** RepGet's own blog pictures: uploadBlogImage (lib/admin/blog.ts) stores them here. */
export const BLOG_IMAGE_FOLDER = "blog/posts";

/**
 * Where a blog picture sent straight from the browser waits until the server
 * has checked it (finishBlogImageUpload, lib/admin/blog.ts). Outside
 * BLOG_IMAGE_FOLDER, so the library never lists or offers an unchecked file.
 */
export const BLOG_PENDING_FOLDER = "blog/pending";

/**
 * A signed address the browser PUTs one file to, at exactly `path`: the
 * file never passes through a server function, whose request body is
 * limited far below MAX_IMAGE_BYTES (1 MB for a server action, 4.5 MB on
 * Vercel). The address carries a token for that one path, not the key.
 */
export async function signedImageUpload(path: string): Promise<string> {
  const { data, error } = await client().storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) throw new Error(`Could not prepare the upload: ${error?.message ?? "no address"}`);
  return data.signedUrl;
}

/** A stored file's bytes, or null when there is none (or it is bigger than `maxBytes`, which is not read). */
export async function readStoredFile(path: string, maxBytes: number): Promise<{ data: Buffer; size: number } | { data: null; size: number } | null> {
  const { data, error } = await client().storage.from(BUCKET).download(path);
  if (error || !data) return null;
  if (data.size > maxBytes) return { data: null, size: data.size };
  return { data: Buffer.from(await data.arrayBuffer()), size: data.size };
}

export type StoredImage = {
  url: string;
  /** The file name, e.g. 1791570126595-3dob8p.webp. */
  name: string;
  /** Its key in the bucket, e.g. blog/posts/1791570126595-3dob8p.webp. */
  path: string;
  size: number | null;
  createdAt: string | null;
};

/**
 * Every picture directly in one folder of the bucket, newest first.
 *
 * Supabase lists at most a page at a time, so this pages through until a
 * short page (or `max`). Folders inside the folder are skipped: they have no
 * metadata.
 */
export async function listStoredImages(folder: string, max = 2000): Promise<StoredImage[]> {
  if (!isImageStorageConfigured()) return [];
  const supabase = client();
  const page = 100;
  const found: StoredImage[] = [];
  for (let offset = 0; offset < max; offset += page) {
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .list(folder, { limit: page, offset, sortBy: { column: "created_at", order: "desc" } });
    if (error) throw new Error(`Could not list the images: ${error.message}`);
    for (const file of data ?? []) {
      if (!file.metadata) continue;
      const path = `${folder}/${file.name}`;
      const { data: published } = supabase.storage.from(BUCKET).getPublicUrl(path);
      const size = Number((file.metadata as { size?: unknown }).size);
      found.push({
        url: published.publicUrl,
        name: file.name,
        path,
        size: Number.isFinite(size) ? size : null,
        createdAt: (file.created_at as string | null) ?? null,
      });
    }
    if (!data || data.length < page) break;
  }
  return found;
}

/**
 * The start of every public address storeArticleImage hands out - the same
 * address getPublicUrl builds, without needing the service key. The WordPress
 * plugin (1.8.0+) is sent it with each check, to recognise RepGet's pictures
 * in an article and copy them into the customer's media library; the direct
 * connections use it the same way (lib/publishing/body-images.ts). Null
 * without storage.
 */
export function storedImagePrefix(): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  return url ? `${url}/storage/v1/object/public/${BUCKET}/` : null;
}

/** The bucket key of one of our public image URLs, or null for any other address. */
export function storedImagePath(url: string): string | null {
  const marker = `/${BUCKET}/`;
  const index = url.indexOf(marker);
  if (index === -1) return null;
  const path = decodeURIComponent(url.slice(index + marker.length).split(/[?#]/)[0]);
  return path || null;
}

/**
 * Deletes one stored picture by its key. Unlike deleteArticleImage this
 * reports a failure: it is an administrator's explicit request, and saying
 * "deleted" when it was not would leave them believing the file is gone.
 */
export async function deleteStoredImage(path: string): Promise<void> {
  const { error } = await client().storage.from(BUCKET).remove([path]);
  if (error) throw new Error(`Could not delete the image: ${error.message}`);
}

/**
 * Deletes a stored image, given the public URL we handed out.
 *
 * Best effort: a failure here leaves an orphaned file, which costs a little
 * storage. Refusing to replace an image because the old one could not be
 * deleted would be a worse trade.
 *
 * Only touches URLs inside our own bucket. An image already published to the
 * customer's CMS is on their server and is not ours to remove.
 */
export async function deleteArticleImage(url: string): Promise<void> {
  if (!isImageStorageConfigured()) return;

  const marker = `/${BUCKET}/`;
  const index = url.indexOf(marker);
  if (index === -1) return;

  const path = url.slice(index + marker.length);
  if (!path) return;
  // A Network picture's smaller copy goes with it (small-copy.ts).
  const small = smallCopy(decodeURIComponent(path));

  await client()
    .storage.from(BUCKET)
    .remove([decodeURIComponent(path), ...(small ? [small.url] : [])])
    .catch(() => undefined);
}
