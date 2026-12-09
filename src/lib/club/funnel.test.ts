import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { clubProfileContacts, clubProfiles, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * The Network funnel's store (client, 2026-12-08): a new profile's picture
 * and cover from its website, "Approve & publish" on the review, and when the
 * dashboard offers that review. PGlite, the real schema.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));

import { fillProfileImagesFromSite, hostOf, offersReview, publishReviewedProfile, reviewCardFacts } from "./funnel";
import { ensureClubProfileForWebsite } from "./profiles";

let test: TestDb;
const tag = () => randomUUID().slice(0, 8);

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

async function newProfile() {
  const ownerId = `u_${tag()}`;
  await test.db.insert(user).values({ id: ownerId, name: "Owner", email: `${ownerId}@mail.test`, emailVerified: true });
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId: ownerId, role: "owner", createdAt: new Date() });
  const domain = `studio-${tag()}.com`;
  const [site] = await test.db
    .insert(websites)
    .values({ organizationId: orgId, url: `https://${domain}`, domain, brandName: `Studio ${tag()}`, description: "Photography and film.", status: "ready" })
    .returning({ id: websites.id });
  const created = await ensureClubProfileForWebsite(site.id, "onboarding");
  return { siteId: site.id, domain, profileId: created!.id };
}

const read = async (id: string) => (await test.db.select().from(clubProfiles).where(eq(clubProfiles.id, id)))[0];

describe("a new profile's pictures from its website", () => {
  it("takes the favicon as the picture and og:image as the cover, only where empty", async () => {
    const { profileId } = await newProfile();
    expect(await fillProfileImagesFromSite(profileId, { faviconUrl: "https://studio.example/favicon.png", coverUrl: "https://studio.example/og.jpg" })).toEqual({ logo: true, cover: true });
    let row = await read(profileId);
    expect(row.logoUrl).toBe("https://studio.example/favicon.png");
    expect(row.coverUrl).toBe("https://studio.example/og.jpg");

    // A later read never replaces them.
    expect(await fillProfileImagesFromSite(profileId, { faviconUrl: "https://studio.example/new.png", coverUrl: "https://studio.example/new.jpg" })).toEqual({ logo: false, cover: false });
    row = await read(profileId);
    expect(row.logoUrl).toBe("https://studio.example/favicon.png");
  });

  it("ignores a picture that is not https", async () => {
    const { profileId } = await newProfile();
    expect(await fillProfileImagesFromSite(profileId, { faviconUrl: "http://studio.example/favicon.ico", coverUrl: "javascript:alert(1)" })).toEqual({ logo: false, cover: false });
    expect((await read(profileId)).logoUrl).toBeNull();
  });
});

describe("Approve & publish", () => {
  const values = (domain: string) => ({
    businessName: "Image Studio",
    handle: `image-studio-${tag()}`,
    websiteUrl: `https://www.${domain}/`,
    category: "Photography & Film",
    description: "World-class photography and film production for brands and destinations.",
    email: "info@studio.example",
    logoUrl: "https://studio.example/favicon.png",
    coverUrl: "https://studio.example/og.jpg",
  });

  it("saves the reviewed details and keeps the profile public", async () => {
    const { profileId, domain } = await newProfile();
    await test.db.update(clubProfiles).set({ visibility: "hidden", hiddenAt: new Date() }).where(eq(clubProfiles.id, profileId));
    const input = values(domain);
    const result = await publishReviewedProfile(profileId, input, { siteDomain: domain, business: false });
    expect(result).toEqual({ ok: true, handle: input.handle });
    const row = await read(profileId);
    expect(row).toMatchObject({ businessName: "Image Studio", handle: input.handle, category: "Photography & Film", visibility: "visible", hiddenAt: null, logoUrl: input.logoUrl, coverUrl: input.coverUrl });
    // Free profiles show no public email (as on the profile page): none stored.
    expect(await test.db.select().from(clubProfileContacts).where(eq(clubProfileContacts.profileId, profileId))).toHaveLength(0);
  });

  it("stores the public email for a Business profile", async () => {
    const { profileId, domain } = await newProfile();
    await publishReviewedProfile(profileId, values(domain), { siteDomain: domain, business: true });
    const [contact] = await test.db.select().from(clubProfileContacts).where(eq(clubProfileContacts.profileId, profileId));
    expect(contact.email).toBe("info@studio.example");
  });

  it("keeps the 240-character description the design allows", async () => {
    const { profileId, domain } = await newProfile();
    const description = "a".repeat(240);
    await publishReviewedProfile(profileId, { ...values(domain), description: `${description}bcd` }, { siteDomain: domain, business: false });
    expect((await read(profileId)).description).toBe(description);
  });

  it("refuses another website: that is the website step's job", async () => {
    const { profileId, domain } = await newProfile();
    expect(await publishReviewedProfile(profileId, { ...values(domain), websiteUrl: "https://other.example" }, { siteDomain: domain, business: false })).toEqual({ ok: false, error: "website_changed" });
  });

  it("refuses a taken or malformed handle, a short name and a bad email", async () => {
    const a = await newProfile();
    const b = await newProfile();
    const taken = (await read(a.profileId)).handle;
    expect(await publishReviewedProfile(b.profileId, { ...values(b.domain), handle: taken }, { siteDomain: b.domain, business: false })).toEqual({ ok: false, error: "handle_taken" });
    expect(await publishReviewedProfile(b.profileId, { ...values(b.domain), handle: "-bad-" }, { siteDomain: b.domain, business: false })).toEqual({ ok: false, error: "handle" });
    expect(await publishReviewedProfile(b.profileId, { ...values(b.domain), businessName: "x" }, { siteDomain: b.domain, business: false })).toEqual({ ok: false, error: "name" });
    expect(await publishReviewedProfile(b.profileId, { ...values(b.domain), email: "nope" }, { siteDomain: b.domain, business: true })).toEqual({ ok: false, error: "email" });
  });
});

describe("the dashboard's review card", () => {
  it("is offered for a new website's profile until it is approved", async () => {
    const { siteId, profileId } = await newProfile();
    const facts = await reviewCardFacts(siteId);
    expect(offersReview(facts, null)).toBe(true);
    expect(offersReview(facts, profileId)).toBe(false);
    expect(offersReview(facts, null, new Date(Date.now() + 15 * 86_400_000))).toBe(false);
    expect(offersReview({ profileId: null, websiteCreatedAt: new Date() }, null)).toBe(false);
  });

  it("compares websites by host", () => {
    expect(hostOf("https://www.Studio.example/page")).toBe("studio.example");
    expect(hostOf("studio.example")).toBe("studio.example");
    expect(hostOf("")).toBe("");
  });
});
