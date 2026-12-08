import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Daniel, 2026-12-08: "I'm following but follower numbers stays on zero".
 * A follow (and a profile upvote) clears the Network pages' caches so the
 * count is right after a reload, and the Follow button tells every count on
 * the page the new total (components/network/follow-sync.ts).
 */

const calls = vi.hoisted(() => ({ revalidated: [] as string[][] }));
vi.mock("next/cache", () => ({ revalidatePath: (...args: string[]) => calls.revalidated.push(args) }));
vi.mock("@/lib/db", () => ({ db: {}, isDatabaseConfigured: () => false }));
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => ({ user: { id: "u_1" } }) }));
vi.mock("./ownership", () => ({ actingProfile: async () => ({ id: "11111111-1111-4111-8111-111111111111" }), canActAs: async () => true, ownedProfiles: async () => [] }));
vi.mock("./upvotes", () => ({
  toggleFollow: async () => ({ ok: true, on: true, followers: 4 }),
  toggleProfileUpvote: async () => ({ ok: true, on: true, count: 2 }),
}));

import { FOLLOW_EVENT, announceFollow, type FollowChange } from "@/components/network/follow-sync";

import { followProfileAction, upvoteProfileAction } from "./actions";

const TARGET = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  calls.revalidated.length = 0;
});

describe("following a profile", () => {
  it("returns the new follower total and clears the Network pages' caches", async () => {
    expect(await followProfileAction(TARGET)).toEqual({ ok: true, on: true, followers: 4 });
    expect(calls.revalidated).toEqual([
      ["/network", "layout"],
      ["/network-in-app", "layout"],
    ]);
  });

  it("does the same for a profile upvote", async () => {
    expect(await upvoteProfileAction(TARGET)).toEqual({ ok: true, on: true, count: 2 });
    expect(calls.revalidated).toHaveLength(2);
  });

  it("clears nothing for a refused call", async () => {
    expect(await followProfileAction("not-a-uuid")).toEqual({ ok: false, error: "not_found" });
    expect(calls.revalidated).toEqual([]);
  });

  it("announces the new total to every count on the page", () => {
    const target = new EventTarget();
    vi.stubGlobal("window", target);
    const seen: FollowChange[] = [];
    target.addEventListener(FOLLOW_EVENT, (event) => seen.push((event as CustomEvent<FollowChange>).detail));
    announceFollow({ profileId: TARGET, on: true, followers: 4 });
    expect(seen).toEqual([{ profileId: TARGET, on: true, followers: 4 }]);
    vi.unstubAllGlobals();
  });
});
