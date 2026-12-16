import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Sending a post's video (Daniel, 16 Dec 2026): its still first, then the
 * video with a year's cache; whatever goes wrong with the still or with the
 * new way of sending, the video is still posted. The browser is a small
 * stand-in: a video element that loads, or does not.
 */

const prepare = vi.hoisted(() => vi.fn());
vi.mock("@/lib/club/feed-actions", () => ({ preparePostVideoAction: prepare }));

import { captureStill, uploadPostVideo } from "./post-video-upload";

const browser = { plays: true, drawn: true };

class FakeVideo extends EventTarget {
  videoWidth = 1920;
  videoHeight = 1080;
  duration = 12;
  readyState = 4;
  src = "";
  load() {
    queueMicrotask(() => this.dispatchEvent(new Event(browser.plays ? "loadedmetadata" : "error")));
  }
  set currentTime(_: number) {
    queueMicrotask(() => this.dispatchEvent(new Event("seeked")));
  }
  removeAttribute() {}
}

const canvas = () => ({
  width: 0,
  height: 0,
  getContext: () => ({ drawImage: () => undefined, getImageData: () => ({ data: [0, 0, 0, browser.drawn ? 255 : 0] }) }),
  toBlob: (done: (blob: Blob) => void, type: string) => done(new Blob(["still"], { type })),
});

type Sent = { url: string; form: boolean; cache: FormDataEntryValue | null; type: string };
const sent: Sent[] = [];
/** Says whether storage takes a request; everything by default. */
let takes: (request: Sent) => boolean = () => true;

beforeEach(() => {
  browser.plays = true;
  browser.drawn = true;
  sent.length = 0;
  takes = () => true;
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("document", { createElement: (tag: string) => (tag === "video" ? new FakeVideo() : canvas()) });
  vi.stubGlobal("fetch", async (url: string, init: { body: FormData | Blob; headers?: Record<string, string> }) => {
    const form = init.body instanceof FormData ? init.body : null;
    const file = form ? (form.get("") as File) : (init.body as Blob);
    const request = { url, form: Boolean(form), cache: form?.get("cacheControl") ?? null, type: file.type };
    sent.push(request);
    return { ok: takes(request) };
  });
  prepare.mockReset();
  prepare.mockImplementation(async ({ still }: { still: { width: number; height: number } | null }) =>
    still ? { ok: true, signedUrl: "put:video-p", publicUrl: "https://s.test/video-p1920x1080.mp4", stillUrl: "put:still" } : { ok: true, signedUrl: "put:video", publicUrl: "https://s.test/video.mp4", stillUrl: null },
  );
});
afterEach(() => vi.unstubAllGlobals());

const file = () => new File(["video bytes"], "tour.mp4", { type: "video/mp4" });

describe("a post's video", () => {
  it("is sent as it is after its still, both kept for a year", async () => {
    expect(await uploadPostVideo(file(), "p1")).toBe("https://s.test/video-p1920x1080.mp4");
    expect(prepare).toHaveBeenCalledWith({ type: "video/mp4", size: 11, still: { width: 1920, height: 1080 } }, "p1");
    expect(sent).toEqual([
      { url: "put:still", form: true, cache: "31536000", type: "image/jpeg" },
      { url: "put:video-p", form: true, cache: "31536000", type: "video/mp4" },
    ]);
  });

  it("goes without a still when the browser cannot play the file or draws nothing", async () => {
    browser.plays = false;
    expect(await uploadPostVideo(file(), "p1")).toBe("https://s.test/video.mp4");
    browser.plays = true;
    browser.drawn = false;
    expect(await uploadPostVideo(file(), "p1")).toBe("https://s.test/video.mp4");
    expect(sent.map((request) => request.url)).toEqual(["put:video", "put:video"]);
  });

  it("gets a new name, promising no still, when the still is not stored", async () => {
    takes = (request) => request.url !== "put:still";
    expect(await uploadPostVideo(file(), "p1")).toBe("https://s.test/video.mp4");
    expect(sent.at(-1)?.url).toBe("put:video");
  });

  it("is sent the plain way when storage refuses the form", async () => {
    takes = (request) => !request.form;
    expect(await uploadPostVideo(file(), "p1")).toBe("https://s.test/video-p1920x1080.mp4");
    expect(sent.at(-1)).toEqual({ url: "put:video-p", form: false, cache: null, type: "video/mp4" });
  });

  it("says why it was not sent", async () => {
    takes = () => false;
    await expect(uploadPostVideo(file(), "p1")).rejects.toThrow("generic");
    prepare.mockResolvedValue({ ok: false, error: "video_size" });
    await expect(uploadPostVideo(file(), "p1")).rejects.toThrow("video_size");
  });

  it("never waits for a still longer than its time", async () => {
    vi.stubGlobal("document", { createElement: () => Object.assign(new FakeVideo(), { load: () => undefined }) });
    expect(await captureStill(file(), 20)).toBeNull();
  });
});
