import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { adminAuditLog, blogProfiles, clubProfiles, creditSettings } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * The homepage's "Already trusted by" number and logos (client, 2026-12-19)
 * on a disposable database: the number is the Network's own list without
 * RepGet's profiles, and the logos are the ones an administrator picked,
 * less any that may not be shown any more.
 */

const state = vi.hoisted(() => ({ db: null as unknown, broken: false }));
vi.mock("@/lib/db", () => ({
  db: new Proxy(
    {},
    {
      get: (_t, p) => {
        if (state.broken) throw new Error("database down");
        return Reflect.get(state.db as object, p);
      },
    },
  ),
  isDatabaseConfigured: () => true,
}));
const guard = vi.hoisted(() => ({ requireAdmin: vi.fn(async () => ({ email: "ops@repget.test" })) }));
vi.mock("@/lib/admin/guard", () => guard);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { getTrustedLogosAdmin, saveTrustedLogos, searchTrustedLogos } from "@/lib/admin/trusted-logos";
import { listDirectory } from "@/lib/club/profiles";
import { countNetworkBusinesses, trustedBusinesses, trustedLogoKey } from "@/lib/marketing/trusted-businesses";
import { TRUSTED_LOGOS_MAX } from "@/lib/marketing/trusted-rules";

let test: TestDb;
const tag = () => randomUUID().slice(0, 8);

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

beforeEach(async () => {
  state.broken = false;
  await test.db.delete(clubProfiles);
  await test.db.delete(creditSettings);
  await test.db.delete(adminAuditLog);
  vi.mocked(revalidatePath).mockClear();
  guard.requireAdmin.mockClear();
});

async function profile(
  over: Partial<typeof clubProfiles.$inferInsert> = {},
  { members = true, team = false }: { members?: boolean; team?: boolean } = {},
): Promise<string> {
  const key = tag();
  const orgId = `org_${key}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
  await test.db.insert(user).values({ id: `u_${key}`, name: "Owner", email: `${key}@mail.test`, emailVerified: true });
  if (members) {
    await test.db.insert(member).values({ id: `m_${key}`, organizationId: orgId, userId: `u_${key}`, role: "owner", createdAt: new Date() });
  }
  let blogProfileId: string | null = null;
  if (team) [{ id: blogProfileId }] = await test.db.insert(blogProfiles).values({ ownerUserId: `u_${key}`, slug: `team-${key}`, name: "Team" }).returning({ id: blogProfiles.id });
  const [row] = await test.db
    .insert(clubProfiles)
    .values({
      handle: `biz-${key}`,
      businessName: `Business ${key}`,
      websiteUrl: `https://biz-${key}.example`,
      logoUrl: `https://biz-${key}.example/logo.png`,
      organizationId: orgId,
      blogProfileId,
      createdVia: "sync",
      ...over,
    })
    .returning({ id: clubProfiles.id });
  return row.id;
}

describe("the number", () => {
  it("is what the Network's Explore page lists, without RepGet's own profiles", async () => {
    await profile();
    await profile({ logoUrl: null });
    await profile({ visibility: "hidden" });
    await profile({ visibility: "removed" });
    await profile({ websiteUrl: "https://vm.tiktok.com/x" });
    await profile({}, { members: false });
    await profile({}, { team: true });

    expect(await countNetworkBusinesses()).toBe(2);
    const directory = await listDirectory({ limit: 50 });
    expect(directory.total - directory.entries.filter((entry) => entry.team).length).toBe(2);
    expect((await trustedBusinesses()).count).toBe(2);
  });

  it("is left out, never 0, when there is none or the database fails", async () => {
    expect(await trustedBusinesses()).toEqual({ count: null, logos: [] });
    await profile();
    state.broken = true;
    const quiet = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await trustedBusinesses()).toEqual({ count: null, logos: [] });
    quiet.mockRestore();
  });
});

describe("the logos", () => {
  it("are saved in the order given, recorded, and every homepage is rebuilt", async () => {
    const [a, b, c] = [await profile(), await profile(), await profile()];
    const result = await saveTrustedLogos([c, a, b, a]);
    expect(result.ok).toBe(true);
    expect((await trustedBusinesses()).logos.map((logo) => logo.id)).toEqual([c, a, b]);

    const [entry] = await test.db.select().from(adminAuditLog);
    expect(entry).toMatchObject({ actorEmail: "ops@repget.test", action: "site.trusted_logos_saved" });
    expect(vi.mocked(revalidatePath).mock.calls.map(([path]) => path)).toEqual(expect.arrayContaining(["/", "/es", "/fr", "/it", "/de", "/ro"]));
  });

  it("a later save replaces the earlier one and leaves other settings alone", async () => {
    const [a, b] = [await profile(), await profile()];
    // "_" is a wildcard in LIKE: a key that only looks alike must survive.
    await test.db.insert(creditSettings).values([
      { key: "daily_free", value: 3 },
      { key: "homeXtrusted:other", value: 1 },
    ]);
    await saveTrustedLogos([a, b]);
    await saveTrustedLogos([b]);
    expect((await trustedBusinesses()).logos.map((logo) => logo.id)).toEqual([b]);
    const keys = (await test.db.select().from(creditSettings)).map((row) => row.key).sort();
    expect(keys).toEqual(["daily_free", "homeXtrusted:other", trustedLogoKey(b)].sort());
  });

  it("only a visible, listed business with a logo can be picked", async () => {
    const good = await profile();
    const refused = [
      await profile({ visibility: "hidden" }),
      await profile({ logoUrl: null }),
      await profile({ logoUrl: "" }),
      await profile({}, { members: false }),
      randomUUID(),
    ];
    for (const id of refused) expect(await saveTrustedLogos([good, id])).toMatchObject({ ok: false });
    expect(await saveTrustedLogos(["x' or 1=1"])).toMatchObject({ ok: false });
    expect(await saveTrustedLogos(null as unknown as string[])).toMatchObject({ ok: false });
    expect((await trustedBusinesses()).logos).toEqual([]);
    expect((await searchTrustedLogos("")).map((logo) => logo.id)).toEqual([good]);
  });

  it("RepGet's own profiles can be picked, first, and stay out of the number", async () => {
    const business = await profile();
    const own = await profile({}, { team: true });
    expect(await saveTrustedLogos([own, business])).toMatchObject({ ok: true });
    const shown = await trustedBusinesses();
    expect(shown.logos.map((logo) => logo.id)).toEqual([own, business]);
    expect(shown.count).toBe(1);
  });

  it("one hidden later leaves the homepage by itself, keeps its place in Admin, and comes back", async () => {
    const [a, b] = [await profile(), await profile()];
    await saveTrustedLogos([a, b]);
    await test.db.update(clubProfiles).set({ visibility: "hidden" }).where(eq(clubProfiles.id, a));
    expect((await trustedBusinesses()).logos.map((logo) => logo.id)).toEqual([b]);
    expect((await getTrustedLogosAdmin()).picked.map((logo) => [logo.id, logo.shown])).toEqual([
      [a, false],
      [b, true],
    ]);
    // Saving another order keeps it.
    expect(await saveTrustedLogos([b, a])).toMatchObject({ ok: true });
    await test.db.update(clubProfiles).set({ visibility: "visible" }).where(eq(clubProfiles.id, a));
    expect((await trustedBusinesses()).logos.map((logo) => logo.id)).toEqual([b, a]);
  });

  it("a deleted business is gone from both", async () => {
    const [a, b] = [await profile(), await profile()];
    await saveTrustedLogos([a, b]);
    await test.db.delete(clubProfiles).where(eq(clubProfiles.id, a));
    expect((await trustedBusinesses()).logos.map((logo) => logo.id)).toEqual([b]);
    expect((await getTrustedLogosAdmin()).picked.map((logo) => logo.id)).toEqual([b]);
  });

  it("takes no more than the limit", async () => {
    const many = Array.from({ length: TRUSTED_LOGOS_MAX + 1 }, () => randomUUID());
    expect(await saveTrustedLogos(many)).toMatchObject({ ok: false, error: expect.stringContaining(String(TRUSTED_LOGOS_MAX)) });
  });

  it("are found by name, @handle and website, with the search's signs taken literally", async () => {
    const id = await profile({ businessName: "Nordic Lamps", handle: "nordic-lamps", websiteUrl: "https://lamps.example" });
    await profile();
    for (const query of ["nordic", "@nordic-lamps", "lamps.example"]) expect((await searchTrustedLogos(query)).map((logo) => logo.id)).toEqual([id]);
    expect(await searchTrustedLogos("%")).toEqual([]);
  });
});

describe("access", () => {
  it("every action asks for an administrator, and changes nothing without one", async () => {
    const a = await profile();
    guard.requireAdmin.mockRejectedValue(new Error("Not found"));
    await expect(saveTrustedLogos([a])).rejects.toThrow("Not found");
    await expect(searchTrustedLogos("")).rejects.toThrow("Not found");
    await expect(getTrustedLogosAdmin()).rejects.toThrow("Not found");
    guard.requireAdmin.mockResolvedValue({ email: "ops@repget.test" });
    expect(await test.db.select().from(creditSettings)).toEqual([]);
  });
});
