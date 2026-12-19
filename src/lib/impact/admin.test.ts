import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { adminAuditLog, platformControls } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/** Admin -> Impact: only an administrator turns the public pages on or off, and it is written down. */
const state = vi.hoisted(() => ({ db: null as unknown, admin: null as { email: string } | null }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }), isDatabaseConfigured: () => true }));
vi.mock("@/lib/admin/guard", () => ({
  requireAdmin: async () => {
    if (!state.admin) throw new Error("NEXT_NOT_FOUND");
    return state.admin;
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { getImpactAdmin, setImpactPublic } from "./admin";
import { IMPACT_CONTROL_KEY } from "./config";
import { memberViewRoute, memberViewTarget, parseMemberView } from "@/lib/club/member-view";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
}, 240_000);

const row = async () => (await test.db.select().from(platformControls).where(eq(platformControls.key, IMPACT_CONTROL_KEY)))[0];

describe("Admin -> Impact", () => {
  it("is closed to everybody else", async () => {
    await expect(setImpactPublic(true)).rejects.toThrow();
    await expect(getImpactAdmin()).rejects.toThrow();
    expect(await row()).toBeUndefined();
  });

  it("starts off, switches on and off, and records who did it", async () => {
    state.admin = { email: "admin@mail.test" };
    expect((await getImpactAdmin()).switch.enabled).toBe(false);
    expect(await setImpactPublic(true)).toEqual({ ok: true, data: { enabled: true } });
    expect(await row()).toMatchObject({ enabled: true, updatedBy: "admin@mail.test" });
    // Only a real "true" opens it.
    expect(await setImpactPublic("yes" as unknown as boolean)).toEqual({ ok: true, data: { enabled: false } });
    expect((await getImpactAdmin()).switch.enabled).toBe(false);
    const log = await test.db.select().from(adminAuditLog).where(eq(adminAuditLog.targetId, IMPACT_CONTROL_KEY));
    expect(log).toHaveLength(2);
  });
});

describe("/network/impact inside the dashboard", () => {
  it("keeps its address and language", () => {
    for (const [path, locale, target] of [
      ["/network/impact", "en", "/network-in-app/en/impact"],
      ["/it/network/impact", "it", "/network-in-app/it/impact"],
    ] as const) {
      const route = memberViewRoute(path)!;
      expect(route).toEqual({ kind: "impact", locale });
      expect(memberViewTarget(route)).toBe(target);
      expect(parseMemberView(locale, ["impact"])).toEqual(route);
    }
    // A report's old-style address is a redirect, the same for everybody.
    expect(memberViewRoute("/network/impact/alpine")).toBeNull();
  });
});
