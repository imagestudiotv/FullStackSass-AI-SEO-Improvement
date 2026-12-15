import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

import { NOT_IN_PICTURE, screenshotOneProvider } from "./screenshot";
import { unseal } from "./seal";
import { SEAL, SEAL_SCRIPT, SEAL_SIZE } from "./seal-script";

const SECTION = { top: 120, height: 160 };
const SQUARE_TOP = SECTION.top + 60;

/** A dark page with a white section in it, and the square at the section's edge; "covered" lays a loading screen over it all. */
async function picture(state: "sealed" | "missing" | "covered" | "magenta page", scale = 1): Promise<Buffer> {
  const part = (width: number, height: number, background: string | typeof SEAL) => sharp({ create: { width: width * scale, height: height * scale, channels: 3, background } }).png().toBuffer();
  const layers = [
    { input: await part(390, SECTION.height, "#ffffff"), left: 0, top: SECTION.top * scale },
    ...(state === "missing" ? [] : [{ input: await part(SEAL_SIZE, SEAL_SIZE, SEAL), left: 0, top: SQUARE_TOP * scale }]),
    ...(state === "covered" ? [{ input: await part(390, 300, "#0b1f3f"), left: 0, top: 0 }] : []),
  ];
  return sharp({ create: { width: 390 * scale, height: 300 * scale, channels: 3, background: state === "magenta page" ? SEAL : "#14532d" } }).composite(layers).jpeg({ quality: 82 }).toBuffer();
}

const pixel = async (image: Buffer, left: number, top: number) => [...(await sharp(image).extract({ left, top, width: 1, height: 1 }).removeAlpha().raw().toBuffer())];

describe("the seal", () => {
  it("is painted over when it is there, on both screen sizes", async () => {
    for (const scale of [1, 2]) {
      const clean = await unseal(await picture("sealed", scale), "image/jpeg", scale);
      expect(clean).not.toBeNull();
      for (const at of [-2, 1, SEAL_SIZE / 2, SEAL_SIZE - 1, SEAL_SIZE + 2]) {
        const [red, green, blue] = await pixel(clean!, Math.max(0, at) * scale, (SQUARE_TOP + at) * scale);
        expect(Math.min(red, green, blue), `${scale}:${at}`).toBeGreaterThan(240);
      }
    }
  });

  it("not to be seen, in doubt, or no picture at all: null", async () => {
    for (const state of ["missing", "covered", "magenta page"] as const) expect(await unseal(await picture(state), "image/jpeg", 1), state).toBeNull();
    expect(await unseal(Buffer.from("not a picture"), "image/jpeg", 1)).toBeNull();
  });

  it("is valid script", () => {
    expect(() => new Function(SEAL_SCRIPT)).not.toThrow();
  });
});

describe("a capture whose script adds a section", () => {
  const KEYS = { SCREENSHOTONE_ACCESS_KEY: "a", SCREENSHOTONE_SECRET_KEY: "s" };
  const provider = (image: Buffer) => {
    const fetchImpl = vi.fn(async () => new Response(new Uint8Array(image), { headers: { "content-type": "image/jpeg" } }));
    return { fetchImpl, provider: screenshotOneProvider(KEYS, fetchImpl as unknown as typeof fetch) };
  };
  const request = { url: "https://example.test/", device: "desktop", scripts: "1+1", sealed: true } as const;

  it("asks the website's own security settings to let it in", async () => {
    const { fetchImpl, provider: one } = provider(await picture("sealed"));
    expect((await one.capture(request)).ok).toBe(true);
    const [address] = fetchImpl.mock.calls[0] as unknown as [string];
    expect(new URL(address).searchParams.get("bypass_csp")).toBe("true");
  });

  it("is not used when the section is not in it; a plain picture is never checked", async () => {
    const { provider: one } = provider(await picture("missing"));
    expect(await one.capture(request)).toMatchObject({ ok: false, error: NOT_IN_PICTURE });
    expect((await one.capture({ url: request.url, device: "desktop" })).ok).toBe(true);
  });
});
