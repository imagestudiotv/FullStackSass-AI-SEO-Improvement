/**
 * Tagging businesses on a post (Daniel, 22 Dec 2026: "to tag persons in the network, so it shows for example
 * imagestudio & dumitruculiuc like on other socials"). Pure and browser-safe; the server side is post-tags.ts.
 */

/** Businesses one post may tag. */
export const TAGS_MAX = 10;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The ids a post may tag: real ids, each once, never its author, at most TAGS_MAX, in the order given. */
export function cleanTagIds(value: unknown, authorProfileId: string): string[] {
  const list = Array.isArray(value) ? value : [];
  const out: string[] = [];
  for (const item of list) {
    const id = String(item ?? "").toLowerCase();
    if (!UUID.test(id) || id === authorProfileId.toLowerCase() || out.includes(id)) continue;
    out.push(id);
    if (out.length >= TAGS_MAX) break;
  }
  return out;
}

/**
 * How the post's head names its businesses: the author, then up to 3 tagged ones ("A & B", "A, B & C",
 * "A, B, C & D"); with more than 3, the first 2 and "& N more", which opens the whole list.
 */
export function tagLayout(count: number): { shown: number; more: number } {
  if (count <= 3) return { shown: Math.max(0, count), more: 0 };
  return { shown: 2, more: count - 2 };
}

export type PostTag = { id: string; handle: string; businessName: string };

/** The tags read with a post (a JSON list); anything unreadable is left out. */
export function readPostTags(value: unknown): PostTag[] {
  let list = value;
  if (typeof value === "string") {
    try {
      list = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => item as Partial<PostTag>)
    .filter((item) => typeof item?.id === "string" && typeof item.handle === "string" && typeof item.businessName === "string")
    .map((item) => ({ id: String(item.id), handle: String(item.handle), businessName: String(item.businessName) }));
}
