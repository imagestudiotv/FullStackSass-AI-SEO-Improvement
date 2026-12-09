import { describe, expect, it } from "vitest";

import { sanitizeHtml } from "@/lib/articles/sanitize";

import { splitYouTube, youTubeEmbedUrl, youTubeVideo } from "./youtube";

const ID = "dQw4w9WgXcQ";

describe("youTubeVideo", () => {
  it("reads every common YouTube address, with a start time", () => {
    for (const address of [
      `https://www.youtube.com/watch?v=${ID}`,
      `https://youtube.com/watch?v=${ID}&list=PL123`,
      `http://m.youtube.com/watch?v=${ID}`,
      `https://youtu.be/${ID}`,
      `https://www.youtube.com/shorts/${ID}`,
      `https://www.youtube.com/embed/${ID}`,
      `https://www.youtube.com/live/${ID}`,
      `https://www.youtube-nocookie.com/embed/${ID}`,
    ]) {
      expect(youTubeVideo(address), address).toEqual({ id: ID, start: null });
    }
    expect(youTubeVideo(`https://youtu.be/${ID}?t=90`)).toEqual({ id: ID, start: 90 });
    expect(youTubeVideo(`https://www.youtube.com/watch?v=${ID}&t=1m30s`)).toEqual({ id: ID, start: 90 });
  });

  it("refuses anything that is not a video of YouTube's", () => {
    for (const address of ["https://www.youtube.com/@repget", "https://www.youtube.com/watch?v=short", "https://notyoutube.com/watch?v=" + ID, "javascript:alert(1)", "https://vimeo.com/123", ""]) {
      expect(youTubeVideo(address), address).toBeNull();
    }
  });

  it("plays from the no-cookie host, from the start time, without other channels' videos", () => {
    const url = new URL(youTubeEmbedUrl({ id: ID, start: 90 }, "it"));
    expect(url.origin).toBe("https://www.youtube-nocookie.com");
    expect(url.pathname).toBe(`/embed/${ID}`);
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ autoplay: "1", rel: "0", start: "90", hl: "it" });
  });
});

describe("splitYouTube", () => {
  const blog = (html: string) => sanitizeHtml(html, { siteHosts: new Set(["www.repget.com"]), followAllLinks: true });

  it("turns a paragraph that is only an address, or only a link to one, into a video", () => {
    const body = blog(
      `<h2>Watch</h2><p>Intro.</p><p>https://www.youtube.com/watch?v=${ID}&amp;t=30</p><p>Between.</p><p><a href="https://youtu.be/${ID}">Our 2-minute tour</a></p><p><a href="https://youtu.be/${ID}">https://youtu.be/${ID}</a></p>`,
    );
    const pieces = splitYouTube(body);
    expect(pieces.map((piece) => piece.kind)).toEqual(["html", "video", "html", "video", "video"]);
    expect(pieces[1]).toEqual({ kind: "video", video: { id: ID, start: 30 }, title: null });
    expect(pieces[3]).toEqual({ kind: "video", video: { id: ID, start: null }, title: "Our 2-minute tour" });
    expect(pieces[4]).toMatchObject({ title: null });
    expect(pieces.filter((piece) => piece.kind === "html").map((piece) => (piece as { html: string }).html).join("")).toBe(
      "<h2>Watch</h2><p>Intro.</p><p>Between.</p>",
    );
  });

  it("leaves a link inside a sentence, a list, a quote or a table alone, and a body without videos whole", () => {
    const body = blog(
      `<p>See <a href="https://youtu.be/${ID}">this video</a> first.</p><ul><li><p>https://youtu.be/${ID}</p></li></ul><blockquote><p>https://youtu.be/${ID}</p></blockquote><p>https://vimeo.com/1</p>`,
    );
    expect(splitYouTube(body)).toEqual([{ kind: "html", html: body }]);
    expect(splitYouTube("")).toEqual([{ kind: "html", html: "" }]);
  });
});
