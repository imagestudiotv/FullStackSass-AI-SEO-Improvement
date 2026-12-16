"use server";

import { revalidatePath } from "next/cache";

import { getSession } from "@/lib/auth-guard";

import type { CollectionActionError, CollectionVisibility } from "./collection-rules";
import { addToCollection, createCollection, deleteCollection, removeFromCollection, reportCollection, toggleCollectionSave, updateCollection } from "./collections";
import { actingProfile } from "./ownership";

/**
 * Business Collections' calls from the browser: each checks the session;
 * collections.ts checks who may change what and the limits. Errors are
 * codes the page words (lib/i18n/dec17-network-discovery.ts).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Failed = { ok: false; error: CollectionActionError };

async function run<T extends { ok: true }>(work: (userId: string) => Promise<T | Failed>, refresh = true): Promise<T | Failed> {
  const session = await getSession();
  const id = session?.user?.id;
  if (!id) return { ok: false, error: "signin" };
  try {
    const result = await work(id);
    if (result.ok && refresh) {
      revalidatePath("/network", "layout");
      revalidatePath("/network-in-app", "layout");
    }
    return result;
  } catch (error) {
    console.error("[club] a collection could not be changed", error);
    return { ok: false, error: "generic" };
  }
}

const gone: Failed = { ok: false, error: "not_found" };

type Fields = { name: string; description: string; visibility: CollectionVisibility };

export async function createCollectionAction(input: Fields & { handle: string }): Promise<{ ok: true; id: string } | Failed> {
  return run<{ ok: true; id: string }>(async (userId) => {
    const acting = await actingProfile(userId, null);
    if (!acting || acting.visibility !== "visible") return { ok: false, error: "no_profile" };
    return createCollection({ userId, profileId: acting.id, name: input?.name, description: input?.description, visibility: input?.visibility, handle: input?.handle });
  });
}

export async function updateCollectionAction(collectionId: string, input: Fields): Promise<{ ok: true } | Failed> {
  return run<{ ok: true }>(async (userId) =>
    UUID.test(String(collectionId)) ? updateCollection({ userId, collectionId, name: input?.name, description: input?.description, visibility: input?.visibility }) : gone,
  );
}

export async function deleteCollectionAction(collectionId: string): Promise<{ ok: true } | Failed> {
  return run<{ ok: true }>(async (userId) => (UUID.test(String(collectionId)) ? deleteCollection({ userId, collectionId }) : gone));
}

export async function addToCollectionAction(collectionId: string, handle: string): Promise<{ ok: true } | Failed> {
  return run<{ ok: true }>(async (userId) => (UUID.test(String(collectionId)) ? addToCollection({ userId, collectionId, handle }) : gone));
}

export async function removeFromCollectionAction(collectionId: string, profileId: string): Promise<{ ok: true } | Failed> {
  return run<{ ok: true }>(async (userId) => (UUID.test(String(collectionId)) && UUID.test(String(profileId)) ? removeFromCollection({ userId, collectionId, profileId }) : gone));
}

export async function saveCollectionAction(collectionId: string): Promise<{ ok: true; on: boolean } | Failed> {
  return run<{ ok: true; on: boolean }>(async (userId) => (UUID.test(String(collectionId)) ? toggleCollectionSave(userId, collectionId) : gone), false);
}

export async function reportCollectionAction(collectionId: string, reason: string, context: string): Promise<{ ok: true; state: "reported" | "already" } | Failed> {
  return run<{ ok: true; state: "reported" | "already" }>(
    async (userId) => (UUID.test(String(collectionId)) ? reportCollection({ userId, collectionId, reason: String(reason ?? ""), context: String(context ?? "") }) : gone),
    false,
  );
}
