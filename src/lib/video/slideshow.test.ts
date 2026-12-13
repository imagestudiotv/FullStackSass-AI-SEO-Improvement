import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("./make", () => ({ appUrl: () => "https://app.example" }));
vi.mock("./storage", () => ({ storeVideoFile: vi.fn() }));
vi.mock("./cost", () => ({ recordCost: vi.fn() }));

// The render machine, as @remotion/vercel and @vercel/sandbox answer: started detached, followed, read back, stopped.
const machine = vi.hoisted(() => ({
  progress: [] as { stage: string; message?: string; overallProgress?: number }[],
  configs: [] as Record<string, unknown>[],
  stopped: 0,
  extended: 0,
}));
vi.mock("@remotion/vercel", () => ({
  createSandbox: vi.fn(async (options: Record<string, unknown>) => ({
    options,
    sandboxId: "sbx_1",
    mkDir: vi.fn(async () => undefined),
    runCommand: vi.fn(async ({ args }: { args: string[] }) => {
      machine.configs.push(JSON.parse(args[1]));
      return { cmdId: "cmd_1" };
    }),
    extendTimeout: vi.fn(async () => {
      machine.extended += 1;
    }),
    stop: vi.fn(async () => undefined),
  })),
  addBundleToSandbox: vi.fn(async () => undefined),
  getRenderProgress: vi.fn(async () => machine.progress.shift() ?? { stage: "done" }),
}));
vi.mock("@vercel/sandbox", () => ({
  Sandbox: {
    get: vi.fn(async () => ({
      readFileToBuffer: vi.fn(async () => Buffer.from("mp4")),
      stop: vi.fn(async () => {
        machine.stopped += 1;
      }),
    })),
  },
}));

import { createSandbox } from "@remotion/vercel";

import { renderSlidesShort, SLIDES_SHORT_BUDGET_MS, SLIDES_SHORT_LIFETIME_MS } from "./render";
import { slideshowProps } from "./slideshow";

/**
 * A carousel's slideshow Short for YouTube (Daniel, 2026-12-12): rendered as
 * the "SlidesShort" Remotion composition on the render machine, the way the
 * reels are (Remotion's own ffmpeg has no cross-fade or padding filters).
 */

const slides = ["https://files.example/1.png", "https://files.example/2.png", "https://files.example/3.png"];

afterEach(() => {
  vi.unstubAllEnvs();
  machine.progress = [];
  machine.configs = [];
  machine.stopped = 0;
  machine.extended = 0;
});

describe("the slideshow's props", () => {
  it("are the slides in order and the post's music", () => {
    expect(slideshowProps(slides, { url: "https://app.example/music/calm.mp3", volume: 0.3 })).toEqual({ slides, music: { url: "https://app.example/music/calm.mp3", volume: 0.3 } });
    expect(slideshowProps(slides, null).music).toBeNull();
  });

  it("keep at most the 20 slides a slideshow takes, and refuse none", () => {
    const many = Array.from({ length: 25 }, (_, index) => `https://files.example/${index}.png`);
    expect(slideshowProps(many, null).slides).toEqual(many.slice(0, 20));
    expect(() => slideshowProps([], null)).toThrow();
  });
});

describe("rendering the slideshow on the render machine", () => {
  const wait = vi.fn(async () => undefined);

  it("renders the SlidesShort composition, follows it to the end and reads the file back", async () => {
    vi.stubEnv("VERCEL", "1");
    machine.progress = [{ stage: "rendering", overallProgress: 0.4 }, { stage: "done" }];
    const result = await renderSlidesShort({ slides, music: null }, wait);
    expect(result.file.toString()).toBe("mp4");
    expect(result.vcpus).toBe(4);
    expect(result.runtimeMs).toEqual(expect.any(Number));
    expect(machine.configs[0]).toMatchObject({ compositionId: "SlidesShort", inputProps: { slides, music: null }, codec: "h264" });
    expect(wait).toHaveBeenCalledTimes(1);
    expect(machine.stopped).toBe(1);
  });

  it("lives no longer than its budget: a stopped function leaves no machine billing past it", async () => {
    vi.stubEnv("VERCEL", "1");
    await renderSlidesShort({ slides, music: null }, wait);
    expect(vi.mocked(createSandbox)).toHaveBeenLastCalledWith(expect.objectContaining({ timeoutInMilliseconds: SLIDES_SHORT_LIFETIME_MS }));
    expect(machine.extended).toBe(0);
    // Followed inside the videos page's maxDuration (300 s), the sandbox gone soon after.
    expect(SLIDES_SHORT_BUDGET_MS).toBeLessThan(SLIDES_SHORT_LIFETIME_MS);
    expect(SLIDES_SHORT_LIFETIME_MS).toBeLessThanOrEqual(300_000);
  });

  it("gives up past its budget and stops the machine", async () => {
    vi.stubEnv("VERCEL", "1");
    machine.progress = Array.from({ length: 5 }, () => ({ stage: "rendering", overallProgress: 0.1 }));
    const now = vi.spyOn(Date, "now");
    let clock = 1_000_000;
    now.mockImplementation(() => clock);
    const slow = vi.fn(async () => {
      clock += SLIDES_SHORT_BUDGET_MS;
    });
    await expect(renderSlidesShort({ slides, music: null }, slow)).rejects.toThrow("too long");
    expect(machine.stopped).toBe(1);
    now.mockRestore();
  });

  it("stops the machine and says why when the render fails", async () => {
    vi.stubEnv("VERCEL", "1");
    machine.progress = [{ stage: "error", message: "Img failed to load" }];
    await expect(renderSlidesShort({ slides, music: null }, wait)).rejects.toThrow("Img failed to load");
    expect(machine.stopped).toBe(1);
  });
});
