import { randomBytes } from "node:crypto";

import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Slides as the networks take them: JPEGs within each one's size, made once for all who share them. */

vi.mock("server-only", () => ({}));
const bundle = vi.hoisted(() => ({ uploadFromUrl: vi.fn(async (_team: string, url: string) => `url:${url}`), uploadPicture: vi.fn(async (_team: string, _data: Uint8Array, name: string) => `jpeg:${name}`) }));
vi.mock("@/lib/social/bundle", () => bundle);

import { slideJpeg, slideUploader } from "./slide-pictures";

/** The worst a slide can be: noise, which compresses badly. */
async function noise(width = 1080, height = 1350) {
  return sharp(randomBytes(width * height * 3), { raw: { width, height, channels: 3 } }).png().toBuffer();
}

const slides = ["https://files.example/1.png", "https://files.example/2.png", "https://files.example/3.png", "https://files.example/4.png", "https://files.example/5.png"];
beforeEach(() => {
  bundle.uploadFromUrl.mockClear();
  bundle.uploadPicture.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe("a slide as a JPEG", () => {
  it("fits the limit, keeps its 4:5 shape, and puts white under what was transparent", async () => {
    const source = await noise();
    expect(source.byteLength).toBeGreaterThan(3_000_000);
    const small = (await slideJpeg(source, { maxBytes: 950_000, maxWidth: 1440 }))!;
    expect(small.byteLength).toBeLessThanOrEqual(950_000);
    const meta = await sharp(small).metadata();
    expect(meta.format).toBe("jpeg");
    expect(meta.width! / meta.height!).toBeCloseTo(0.8, 2);

    const clear = await sharp({ create: { width: 40, height: 50, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    const { data } = await sharp((await slideJpeg(clear, { maxBytes: 950_000, maxWidth: 1440 }))!).raw().toBuffer({ resolveWithObject: true });
    expect([data[0], data[1], data[2]].every((value) => value > 250)).toBe(true);
    expect(await slideJpeg(source, { maxBytes: 10, maxWidth: 1440 })).toBeNull();
  }, 60_000);
});

describe("uploading a post's slides", () => {
  it("makes each once for the networks that share them", async () => {
    const png = await sharp({ create: { width: 108, height: 135, channels: 3, background: "#ffffff" } }).png().toBuffer();
    const fetch = vi.fn(async () => new Response(new Uint8Array(png), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const upload = slideUploader("team", slides);
    expect(await upload("instagram")).toEqual(["jpeg:slide-1.jpg", "jpeg:slide-2.jpg", "jpeg:slide-3.jpg", "jpeg:slide-4.jpg", "jpeg:slide-5.jpg"]);
    expect(await upload("threads")).toHaveLength(5);
    expect(bundle.uploadPicture).toHaveBeenCalledTimes(5);
    expect(await upload("bluesky")).toHaveLength(4);
    expect(fetch).toHaveBeenCalledTimes(5);
  });

  it("sends the original when one cannot be read - but never to Bluesky, which alone fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("gone", { status: 404 })));
    const upload = slideUploader("team", slides);
    expect(await upload("instagram")).toEqual(slides.map((url) => `url:${url}`));
    await expect(upload("bluesky")).rejects.toThrow(/could not be read/);
  });
});
