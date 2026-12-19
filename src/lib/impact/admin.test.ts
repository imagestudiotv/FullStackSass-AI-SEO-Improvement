import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { adminAuditLog, impactProjects, platformControls } from "@/lib/db/schema";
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

import { getImpactAdmin, markImpactProject, setImpactPublic } from "./admin";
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

describe("every project", () => {
  it("is found by name, address and owner, taken down, put back and marked, each written down", async () => {
    state.admin = { email: "admin@mail.test" };
    await test.db.insert(user).values({ id: "u_find", name: "Mara", email: "mara@bakery.example", emailVerified: true });
    await test.db.insert(organization).values({ id: "org_find", name: "Mara's workspace", slug: "org_find", createdAt: new Date() });
    await test.db.insert(member).values({ id: "m_find", organizationId: "org_find", userId: "u_find", role: "owner", createdAt: new Date() });
    const [made, other] = await test.db
      .insert(impactProjects)
      .values([
        { organizationId: "org_find", name: "Bread 100% week", preparedBy: "Mara", slug: "bread-week", reportReference: "RGI-A", visibility: "public" as const },
        { organizationId: "org_find", name: "Cake", preparedBy: "Mara", slug: "cake", reportReference: "RGI-B" },
      ])
      .returning();
    const names = async (query: string) => (await getImpactAdmin({ query })).projects.map((item) => item.name).sort();
    expect(await names("mara@bakery")).toEqual(["Bread 100% week", "Cake"]);
    expect(await names("100%")).toEqual(["Bread 100% week"]);
    expect(await names("bread-w")).toEqual(["Bread 100% week"]);
    expect(await names("nobody")).toEqual([]);
    expect((await getImpactAdmin({ query: "cake" })).projects[0]).toMatchObject({ id: other.id, owner: "mara@bakery.example", workspace: "Mara's workspace", entered: 0 });

    for (const [mark, on] of [["removed", true], ["removed", false], ["featured", true], ["sample", true]] as const) expect(await markImpactProject(made.id, mark, on)).toEqual({ ok: true, data: { on } });
    expect((await getImpactAdmin({ query: "bread" })).projects[0]).toMatchObject({ removedAt: null, featured: true, isSample: true });
    expect((await markImpactProject("00000000-0000-0000-0000-000000000000", "removed", true)).ok).toBe(false);
    const log = await test.db.select({ action: adminAuditLog.action }).from(adminAuditLog).where(eq(adminAuditLog.targetId, made.id));
    expect(log.map((entry) => entry.action).sort()).toEqual(["impact.project_featured", "impact.project_removed", "impact.project_restored", "impact.project_sample"]);
    state.admin = null;
    await expect(markImpactProject(made.id, "removed", true)).rejects.toThrow();
  });
});
