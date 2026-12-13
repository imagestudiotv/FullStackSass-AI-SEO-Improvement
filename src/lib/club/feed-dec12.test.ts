import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Review fixes on Daniel's 12 Dec 2026 Network ticket: ghost profiles leave
 * the feed, topics, trending, promotions and saved lists too (the query
 * carries lib/club/listing.ts's rule); hashtags never come from a link's
 * #fragment; a post photo is decoded once and its pixel count is capped.
 */

const wheres = vi.hoisted(() => [] as unknown[]);

vi.mock("@/lib/db", () => {
  // A query chain that records its where() conditions and reads as no rows.
  const chain: unknown = new Proxy(
    {},
    {
      get(_target, key) {
        if (key === "then") return (resolve: (rows: unknown[]) => void) => resolve([]);
        if (key === "where") {
          return (condition: unknown) => {
            wheres.push(condition);
            return chain;
          };
        }
        return () => chain;
      },
    },
  );
  return { db: chain, isDatabaseConfigured: () => true };
});

import { hashtagsOf, listFeed, trendingTopics } from "./feed";
import { encodePostImage, POST_IMAGE_MAX_INPUT_PIXELS } from "./post-images";
import { sponsoredPosts, sponsoredProfiles } from "./promotions";
import { listSavedProfiles } from "./saves";
import { allTopics, topDiscussions } from "./trending";

const dialect = new PgDialect();
const lastWhere = () => dialect.sqlToQuery(wheres[wheres.length - 1] as SQL).sql;
const LISTED = '"member" lm where lm.organization_id = "club_profiles"."organization_id"';

beforeEach(() => {
  wheres.length = 0;
});

describe("ghost profiles stay out of every list of posts and profiles", () => {
  it("the feed (but not one author's own posts), its topics and trending", async () => {
    await listFeed({ sort: "latest", limit: 5 });
    expect(lastWhere()).toContain(LISTED);
    await listFeed({ sort: "latest", limit: 5, profileId: "11111111-1111-4111-8111-111111111111" });
    expect(lastWhere()).not.toContain(LISTED);
    await trendingTopics();
    expect(lastWhere()).toContain(LISTED);
    await allTopics();
    expect(lastWhere()).toContain(LISTED);
    await topDiscussions({ limit: 5 });
    expect(lastWhere()).toContain(LISTED);
  });

  it("promotions and saved profiles", async () => {
    await sponsoredProfiles(3);
    expect(lastWhere()).toContain(LISTED);
    await sponsoredPosts(3);
    expect(lastWhere()).toContain(LISTED);
    await listSavedProfiles("u1");
    expect(lastWhere()).toContain(LISTED);
  });
});

describe("hashtags", () => {
  it("never takes a link's #fragment as a topic", () => {
    expect(hashtagsOf("Prices at https://example.com/#pricing #Sale and www.a.com/#top")).toEqual(["Sale"]);
    expect(hashtagsOf("#SEO tips #growth-hacks")).toEqual(["SEO", "growth-hacks"]);
  });
});

describe("a post photo", () => {
  it("is turned upright and shrunk once into the photo and the thumbnail", async () => {
    // 3000 x 2000 stored sideways (EXIF orientation 6 = turn 90 degrees clockwise).
    const input = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: "#c44a0f" } }).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    const out = await encodePostImage(input);
    expect(out.width).toBe(1067);
    expect(out.height).toBe(1600);
    const thumb = await sharp(out.thumb).metadata();
    expect([thumb.format, thumb.width, thumb.height]).toEqual(["webp", 427, 640]);
    expect((await sharp(out.photo).metadata()).orientation).toBeUndefined();
  });

  it("refuses a picture past the pixel cap before decoding it", async () => {
    expect(POST_IMAGE_MAX_INPUT_PIXELS).toBe(50_000_000);
    const huge = await sharp({ create: { width: 10000, height: 6000, channels: 3, background: "#000" } }).png({ compressionLevel: 9 }).toBuffer();
    await expect(encodePostImage(huge)).rejects.toThrow();
  });
});
