import { describe, expect, it } from "vitest";

import { COMPOSE_FORMATS, composeInput, composeProblem, composeTextLimit, editStart, emptyFields, hasContent, kindOfFormat, newStart, packDraft, switchFields, unpackDraft, type ComposeFields, type ComposeFormat } from "./compose-fields";
import { BACKGROUND_TEXT_MAX, POST_TEXT_MAX, type PostImage } from "./post-rules";

/** The post window's nine formats: what each needs, what is sent, how drafts and existing posts open. */

const NO_MEDIA = { photos: 0, video: false, picture: false };
const fields = (change: Partial<ComposeFields> = {}): ComposeFields => ({ ...emptyFields(), ...change });
const image = (n: number): PostImage => ({ url: `https://media.example/${n}.webp`, thumbUrl: null, width: 800, height: 600, alt: null });
const problem = (format: ComposeFormat, change: Partial<ComposeFields> = {}, media = NO_MEDIA) => composeProblem(format, fields(change), media);

const GROWTH = { title: "A good spring", text: "What worked.", period: "March - May 2026", metric1: "Visitors", value1: "+40%", source: "Own records" };

describe("what is missing before publishing", () => {
  it("asks for a text, a photo or a video", () => {
    expect(problem("post", { text: "  " })).toEqual({ field: "text", error: "empty" });
    expect(problem("post", { text: "Hello" })).toBeNull();
    expect(problem("photo")).toEqual({ field: "media", error: "photo" });
    // A photo and a video need no text, as before.
    expect(problem("photo", {}, { ...NO_MEDIA, photos: 1 })).toBeNull();
    expect(problem("video", { text: "Look" })).toEqual({ field: "media", error: "video" });
    expect(problem("video", {}, { ...NO_MEDIA, video: true })).toBeNull();
    expect(problem("background")).toEqual({ field: "text", error: "empty" });
    expect(problem("background", { text: "x".repeat(BACKGROUND_TEXT_MAX + 1) })).toEqual({ field: "text", error: "too_long" });
    expect(composeTextLimit("photo")).toBe(POST_TEXT_MAX);
  });

  it("points at the field of a kind's problem", () => {
    expect(problem("intro")).toEqual({ field: "title", error: "title" });
    expect(problem("launch", { title: "New", text: "Text" })).toEqual({ field: "link", error: "link" });
    expect(problem("opportunity", { title: "Wanted", text: "Text" })).toEqual({ field: "location", error: "location" });
    expect(problem("opportunity", { title: "Wanted", text: "Text", location: "Italy", visual: "custom" })).toEqual({ field: "picture", error: "picture" });
    expect(problem("opportunity", { title: "Wanted", text: "Text", location: "Italy" })).toBeNull();
    expect(problem("growth", { ...GROWTH, value1: "" })).toEqual({ field: "value1", error: "metric" });
    expect(problem("growth", { ...GROWTH, metric2: "Orders" })).toEqual({ field: "value2", error: "metric_pair" });
    expect(problem("growth", { ...GROWTH, value2: "12" })).toEqual({ field: "metric2", error: "metric_pair" });
    expect(problem("growth", { ...GROWTH, trend: "a, b" })).toEqual({ field: "trend", error: "trend" });
    expect(problem("growth", GROWTH)).toBeNull();
  });

  it("asks a poll for a question and two choices", () => {
    expect(problem("poll")).toEqual({ field: "text", error: "empty" });
    expect(problem("poll", { text: "Which?", options: ["One", "", "", ""] })).toEqual({ field: "option1", error: "options" });
    expect(problem("poll", { text: "Which?", options: ["One", "Two", "", ""] })).toBeNull();
  });
});

describe("what is sent", () => {
  const media = { photos: [image(1), image(2)], picture: [image(3)], videoUrl: "https://media.example/v.mp4", videoName: "v.mp4" };

  it("leaves the media of another format behind", () => {
    expect(composeInput("post", fields({ text: "Hi" }), media, "p1")).toMatchObject({ mode: "normal", body: "Hi", images: [], imageUrl: null, videoUrl: null, background: null, asProfileId: "p1" });
    expect(composeInput("photo", fields(), media, null)).toMatchObject({ images: [image(1), image(2)], videoUrl: null });
    expect(composeInput("video", fields(), media, null)).toMatchObject({ images: [], videoUrl: media.videoUrl });
    expect(composeInput("background", fields({ text: "Big" }), media, null)).toMatchObject({ mode: "background", images: [], background: emptyFields().background });
  });

  it("sends a poll's filled choices and no time (polls never close)", () => {
    const sent = composeInput("poll", fields({ text: "Which?", options: ["One", " Two ", "", ""] }), media, null);
    expect(sent).toMatchObject({ mode: "poll", pollOptions: ["One", "Two"], images: [] });
    expect(sent).not.toHaveProperty("pollHours");
  });

  it("sends a kind's own fields, and an opportunity's picture only when chosen", () => {
    const auto = composeInput("opportunity", fields({ title: "Wanted", text: "Text", category: "hiring", location: "Italy" }), media, null);
    expect(auto).toMatchObject({ kind: { kind: "opportunity", title: "Wanted", category: "hiring", location: "Italy" }, images: [] });
    expect(composeInput("opportunity", fields({ visual: "custom" }), media, null)).toMatchObject({ images: [image(3)] });
    expect(composeInput("growth", fields(GROWTH), media, null).images).toEqual([]);
  });
});

describe("the window's drafts", () => {
  it("share the text between the plain formats, and keep each other format's own", () => {
    const drafts = { post: fields({ text: "Typed" }), intro: fields({ title: "Meet us" }) };
    expect(switchFields(drafts, "post", "photo").text).toBe("Typed");
    expect(switchFields(drafts, "post", "intro").title).toBe("Meet us");
    expect(switchFields(drafts, "post", "launch").text).toBe("");
    expect(hasContent(drafts)).toBe(true);
    expect(hasContent({ post: emptyFields() })).toBe(false);
  });

  it("come back after joining, also one kept by the window before", () => {
    expect(unpackDraft(packDraft("growth", fields(GROWTH)))).toMatchObject({ format: "growth", fields: GROWTH });
    expect(unpackDraft(JSON.stringify({ mode: "poll", text: "Which?", background: "bg2", pollOptions: ["One", "Two"] }))).toMatchObject({ format: "poll", fields: { text: "Which?", options: ["One", "Two", "", ""] } });
    expect(unpackDraft(JSON.stringify({ mode: "normal", text: "Hi", pollOptions: ["", ""] }))).toMatchObject({ format: "post", fields: { text: "Hi" } });
    expect(unpackDraft("{broken")).toBeNull();
    expect(unpackDraft("null")).toBeNull();
    expect(unpackDraft(JSON.stringify({ format: "nope", fields: { text: 5, hours: 1, category: "spam" } }))).toMatchObject({ format: "post", fields: { text: "", category: "partnerships" } });
  });
});

describe("an existing post", () => {
  it("opens in its format and may move between the plain ones only", () => {
    const open = editStart({ body: "Old post" }, [], null);
    expect(open.format).toBe("post");
    expect(open.formats).toEqual(["post", "photo", "video", "background"]);
    expect(editStart({ body: "x" }, [image(1)], null)).toMatchObject({ format: "photo", photos: [image(1)] });
    expect(editStart({ body: "x", background: "bg3" }, [], null)).toMatchObject({ format: "background", drafts: { background: { background: "bg3" } } });
    expect(editStart({ body: "", videoUrl: "https://media.example/v.mp4", videoName: "v.mp4" }, [], null)).toMatchObject({ format: "video", video: { name: "v.mp4" } });
  });

  it("with its own fields keeps its kind", () => {
    const opportunity = editStart({ body: "Text", kind: "opportunity", title: "Wanted", opportunity: { category: "hiring", location: "Italy", theme: "hiring", status: "open" } }, [image(3)], null);
    expect(opportunity).toMatchObject({ format: "opportunity", formats: ["opportunity"], photos: [], picture: [image(3)], drafts: { opportunity: { title: "Wanted", category: "hiring", location: "Italy", visual: "custom" } } });
    const growth = editStart({ body: "Text", kind: "growth", title: "Up", details: { period: "May", metrics: [{ name: "Visitors", value: "5" }], trend: [1, 2], source: "Own" } }, [], null);
    expect(growth.drafts.growth).toMatchObject({ period: "May", metric1: "Visitors", value1: "5", metric2: "", trend: "1, 2", source: "Own" });
    expect(editStart({ body: "Which?", kind: "poll" }, [], { options: ["One", "Two", "Three", "Four", "Five"] })).toMatchObject({ format: "poll", formats: ["poll"], drafts: { poll: { options: ["One", "Two", "Three", "Four", "Five"] } } });
  });
});

it("offers the design's nine formats, stored as five kinds and a plain post", () => {
  expect(newStart("post").formats).toEqual(COMPOSE_FORMATS);
  expect(COMPOSE_FORMATS).toHaveLength(9);
  expect(COMPOSE_FORMATS.map(kindOfFormat)).toEqual(["post", "post", "post", "post", "intro", "opportunity", "launch", "growth", "poll"]);
});
