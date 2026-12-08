import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Daniel, 2026-12-08: "I'm on Imagestudio website but still Repget is
 * showing for the network". The Network acts as the profile of the website
 * selected in the dashboard, unless the member picked another one in the
 * Network menu's switcher while that website was selected.
 */

const jar = vi.hoisted(() => ({ values: new Map<string, string>(), selected: null as string | null, written: [] as string[] }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.values.has(name) ? { name, value: jar.values.get(name) } : undefined),
    set: (name: string, value: string) => jar.values.set(name, value),
    delete: (name: string) => jar.values.delete(name),
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/db", () => ({ db: {}, isDatabaseConfigured: () => false }));
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => ({ user: { id: "u_1" } }) }));
vi.mock("@/lib/websites/selected", () => ({
  readSelectedWebsite: async () => jar.selected,
  writeSelectedWebsite: async (id: string) => {
    jar.written.push(id);
    jar.selected = id;
  },
}));

const REPGET = { id: "aaaaaaaa-0000-4000-8000-000000000001", handle: "repget", businessName: "RepGet", logoUrl: null, visibility: "visible" as const, websiteId: null, organizationId: null };
const STUDIO = { id: "aaaaaaaa-0000-4000-8000-000000000002", handle: "image-studio", businessName: "Image Studio", logoUrl: null, visibility: "visible" as const, websiteId: "bbbbbbbb-0000-4000-8000-000000000002", organizationId: "o1" };
const DUMITRU = { id: "aaaaaaaa-0000-4000-8000-000000000003", handle: "dumitru", businessName: "Dumitru", logoUrl: null, visibility: "hidden" as const, websiteId: "bbbbbbbb-0000-4000-8000-000000000003", organizationId: "o1" };
const OWNED = [REPGET, STUDIO, DUMITRU];

vi.mock("./ownership", async () => {
  const { defaultActing } = await import("./acting");
  return {
    ownedProfiles: async () => OWNED,
    canActAs: async () => true,
    actingProfile: async (_user: string, wanted: string | null) => OWNED.find((profile) => profile.id === wanted) ?? (await defaultActing(OWNED)),
  };
});

import { ACTING_COOKIE, actingCookieValue, chooseActing, parseActingCookie } from "./acting-choice";
import { defaultActing } from "./acting";
import { switchActingProfileAction } from "./actions";

beforeEach(() => {
  jar.values.clear();
  jar.selected = null;
  jar.written.length = 0;
});

describe("the acting profile rule", () => {
  it("is the selected website's profile, hidden or not", () => {
    expect(chooseActing(OWNED, { selectedWebsiteId: STUDIO.websiteId, choice: null })).toBe(STUDIO);
    expect(chooseActing(OWNED, { selectedWebsiteId: DUMITRU.websiteId, choice: null })).toBe(DUMITRU);
  });

  it("falls back to the first visible profile when no owned website is selected", () => {
    expect(chooseActing(OWNED, { selectedWebsiteId: null, choice: null })).toBe(REPGET);
    expect(chooseActing(OWNED, { selectedWebsiteId: "bbbbbbbb-0000-4000-8000-00000000000f", choice: null })).toBe(REPGET);
    expect(chooseActing([DUMITRU], { selectedWebsiteId: null, choice: null })).toBe(DUMITRU);
    expect(chooseActing([], { selectedWebsiteId: null, choice: null })).toBeNull();
  });

  it("keeps a switcher choice only while the same website is selected", () => {
    const choice = { profileId: REPGET.id, siteId: STUDIO.websiteId };
    expect(chooseActing(OWNED, { selectedWebsiteId: STUDIO.websiteId, choice })).toBe(REPGET);
    expect(chooseActing(OWNED, { selectedWebsiteId: DUMITRU.websiteId, choice })).toBe(DUMITRU);
    // A choice of a profile the member no longer owns is ignored.
    expect(chooseActing(OWNED, { selectedWebsiteId: STUDIO.websiteId, choice: { profileId: "aaaaaaaa-0000-4000-8000-00000000000f", siteId: STUDIO.websiteId } })).toBe(STUDIO);
  });

  it("reads only well-formed cookies", () => {
    expect(parseActingCookie(actingCookieValue(REPGET.id, null))).toEqual({ profileId: REPGET.id, siteId: null });
    expect(parseActingCookie(actingCookieValue(REPGET.id, STUDIO.websiteId))).toEqual({ profileId: REPGET.id, siteId: STUDIO.websiteId });
    for (const bad of [undefined, "", "x.y", `${REPGET.id}.nope`, `${REPGET.id}.${STUDIO.websiteId}.extra`]) expect(parseActingCookie(bad)).toBeNull();
  });
});

describe("the Network menu's switcher", () => {
  it("makes a profile with a website the dashboard's selected website, so both agree", async () => {
    jar.values.set(ACTING_COOKIE, actingCookieValue(REPGET.id, null));
    expect(await switchActingProfileAction(STUDIO.id)).toEqual({ ok: true, handle: "image-studio" });
    expect(jar.written).toEqual([STUDIO.websiteId]);
    expect(jar.values.has(ACTING_COOKIE)).toBe(false);
    expect((await defaultActing(OWNED))?.id).toBe(STUDIO.id);
  });

  it("remembers a profile without a website for the website selected now", async () => {
    jar.selected = STUDIO.websiteId;
    expect(await switchActingProfileAction(REPGET.id)).toEqual({ ok: true, handle: "repget" });
    expect(jar.written).toEqual([]);
    expect((await defaultActing(OWNED))?.id).toBe(REPGET.id);
    // Choosing another website in the dashboard ends that choice.
    jar.selected = DUMITRU.websiteId;
    expect((await defaultActing(OWNED))?.id).toBe(DUMITRU.id);
  });

  it("refuses a profile the member does not own", async () => {
    expect(await switchActingProfileAction("aaaaaaaa-0000-4000-8000-00000000000f")).toEqual({ ok: false, error: "not_found" });
    expect(await switchActingProfileAction("nope")).toEqual({ ok: false, error: "not_found" });
  });
});
