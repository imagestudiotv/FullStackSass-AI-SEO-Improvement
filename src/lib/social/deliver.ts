import "server-only";

import { BundleError, findPostByReference, type BundlePost } from "./bundle";

/**
 * Hands one post to bundle.social so that it exists at most once
 * (2026-12-16). The three things that can come of it:
 *
 *  - accepted: bundle.social has it;
 *  - refused: it said no (a 4xx), so nothing was made;
 *  - unknown: no answer, or a fault on its side - it may have the post all the
 *    same. Never treated as a failure: the caller keeps the reference key and
 *    asks for it later (publish.ts settle).
 *
 * `referenceKey` makes the second try safe: bundle.social keeps one post per
 * key and answers 409 to another, and then the first one is read back.
 */
export type Delivery = { kind: "accepted"; post: BundlePost } | { kind: "refused"; error: BundleError } | { kind: "unknown"; reason: string };

const TRIES = 2;

export async function deliver(referenceKey: string, create: () => Promise<BundlePost>): Promise<Delivery> {
  let reason = "bundle.social gave no answer";
  for (let go = 1; go <= TRIES; go += 1) {
    try {
      const post = await create();
      if (post?.id) return { kind: "accepted", post };
      reason = "bundle.social's answer could not be read";
    } catch (error) {
      reason = error instanceof Error ? error.message : String(error);
      if (!(error instanceof BundleError)) continue;
      // Not set up: nothing was sent at all.
      if (error.status === undefined) return { kind: "refused", error };
      if (error.status === 409) break;
      // After a first try without an answer a "no" says nothing about that one: ask for it by its key instead.
      if (go > 1) continue;
      if (error.status >= 400 && error.status < 500 && error.status !== 408) return { kind: "refused", error };
    }
  }
  try {
    const post = await findPostByReference(referenceKey);
    if (post?.id) return { kind: "accepted", post };
  } catch (error) {
    console.warn("[social] a post's reference could not be looked up", { referenceKey, error: error instanceof Error ? error.message : String(error) });
  }
  return { kind: "unknown", reason };
}
