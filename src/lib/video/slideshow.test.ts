import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("./make", () => ({ appUrl: () => "https://app.example" }));
vi.mock("./render", () => ({ runFfJob: vi.fn() }));
vi.mock("./storage", () => ({ storeVideoFile: vi.fn() }));
vi.mock("./cost", () => ({ recordCost: vi.fn() }));

import { SLIDESHOW } from "@/lib/social/capabilities";

import { slideshowJob } from "./slideshow";

/**
 * A carousel's slideshow Short for YouTube (Daniel, 2026-12-12): the ffmpeg
 * job it is made with - 3 seconds a slide on a 1080x1920 frame, half-second
 * cross-fades at the right times, and the post's music or no sound.
 */

const slides = ["https://files.example/1.png", "https://files.example/2.png", "https://files.example/3.png"];
const arg = (args: string[], flag: string) => args[args.indexOf(flag) + 1];

describe("the slideshow job", () => {
  it("loops each slide for its seconds and cross-fades them in order", () => {
    const job = slideshowJob(slides, null);
    expect(job.inputs).toEqual(slides.map((url, index) => ({ path: `/tmp/slide-${index}.png`, url })));
    expect(job.args.filter((value) => value === "-loop")).toHaveLength(3);
    expect(job.args.filter((value) => value === "-t")).toHaveLength(4);
    const graph = arg(job.args, "-filter_complex");
    expect(graph).toContain(`scale=${SLIDESHOW.width}:-2,pad=${SLIDESHOW.width}:${SLIDESHOW.height}`);
    expect(graph).toContain("[v0][v1]xfade=transition=fade:duration=0.5:offset=2.5[x1]");
    expect(graph).toContain("[x1][v2]xfade=transition=fade:duration=0.5:offset=5[x2]");
    expect(arg(job.args, "-map")).toBe("[x2]");
    // 3 slides: 9 seconds less two half-second overlaps.
    expect(job.args[job.args.lastIndexOf("-t") + 1]).toBe("8");
    expect(job.args).toContain("-an");
    expect(job.args.at(-1)).toBe("/tmp/slideshow.mp4");
  });

  it("adds the post's music, trimmed to the length and faded", () => {
    const job = slideshowJob(slides, { url: "https://app.example/music/calm.mp3", volume: 0.3 });
    expect(job.inputs.at(-1)).toEqual({ path: "/tmp/slideshow-music.mp3", url: "https://app.example/music/calm.mp3" });
    const graph = arg(job.args, "-filter_complex");
    expect(graph).toContain("[3:a]atrim=0:8,asetpts=PTS-STARTPTS,volume=0.3,afade=t=in:d=0.5,afade=t=out:st=7:d=1[a]");
    expect(job.args).toContain("[a]");
    expect(job.args).not.toContain("-an");
  });

  it("makes one slide a plain 3-second video, and refuses none", () => {
    const job = slideshowJob(slides.slice(0, 1), null);
    expect(arg(job.args, "-filter_complex")).not.toContain("xfade");
    expect(arg(job.args, "-map")).toBe("[v0]");
    expect(job.args[job.args.lastIndexOf("-t") + 1]).toBe("3");
    expect(() => slideshowJob([], null)).toThrow();
  });
});
