/** Business Collections' limits and codes, for the server and the windows alike (lib/club/collections.ts). Pure and browser-safe. */

export const COLLECTION_NAME_MAX = 70;
export const COLLECTION_DESCRIPTION_MAX = 150;
/** Businesses in one collection, collections of one profile, new ones per profile and UTC day. */
export const COLLECTION_ITEMS_MAX = 50;
export const COLLECTIONS_PER_PROFILE = 30;
export const COLLECTIONS_PER_DAY = 10;

export type CollectionVisibility = "public" | "private";

export type CollectionError = "no_profile" | "not_found" | "name" | "description" | "business" | "already" | "full" | "limit" | "rate" | "own";
export type CollectionActionError = CollectionError | "signin" | "generic";

export type CollectionFields = { name: string; description: string; visibility: CollectionVisibility };

/** The form's fields checked and cleaned: a name and a description always. Anything but "private" is public, as the form starts. */
export function checkCollection(input: { name?: unknown; description?: unknown; visibility?: unknown }): { ok: true; fields: CollectionFields } | { ok: false; error: "name" | "description" } {
  const clean = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim();
  const name = clean(input.name);
  if (!name || name.length > COLLECTION_NAME_MAX) return { ok: false, error: "name" };
  const description = clean(input.description);
  if (!description || description.length > COLLECTION_DESCRIPTION_MAX) return { ok: false, error: "description" };
  return { ok: true, fields: { name, description, visibility: input.visibility === "private" ? "private" : "public" } };
}
