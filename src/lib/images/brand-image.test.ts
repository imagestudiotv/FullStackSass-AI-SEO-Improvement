import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
  The cover picture's two requests - the scene description and the image
  prompt - for a website the quality switch leaves off. The snapshot was
  recorded BEFORE the local, on-brand cover (quality v2, part E) was added,
  so it is the proof that switch-off still sends today's requests exactly.
*/
const mocks = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/ai/client", async (original) => ({
  ...(await original<object>()),
  anthropic: { messages: { create: mocks.create } },
  isAiConfigured: () => true,
}));

import { generateArticleImage } from "./generate";
import { describeArticleScene } from "./scene";

const article = {
  title: "How to plan a wedding film day",
  targetKeyword: "wedding film planning",
  industry: "Wedding videography",
  country: "Portugal",
  bodyHtml: "<p>Opening paragraph about the day.</p><h2>Timeline</h2><p>Plan the ceremony first.</p>",
};

const reply = (text: string) => ({ model: "m", stop_reason: "end_turn", content: [{ type: "text", text }], usage: { input_tokens: 1, output_tokens: 1 } });

let prompts: string[] = [];

beforeEach(async () => {
  prompts = [];
  vi.stubEnv("IMAGE_PROVIDER", "openai");
  vi.stubEnv("OPENAI_API_KEY", "test-not-real");
  vi.stubEnv("OPENAI_IMAGE_MODEL", "");
  vi.stubEnv("ARTICLE_MODEL_IMAGE_SCENE", "");
  const png = await sharp({ create: { width: 1536, height: 1024, channels: 3, background: "#808080" } }).png().toBuffer();
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: { body: string }) => {
    prompts.push(JSON.parse(init.body).prompt);
    return new Response(JSON.stringify({ data: [{ b64_json: png.toString("base64") }] }), { status: 200 });
  }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("the cover picture with the quality switch off", () => {
  it("sends today's scene request and image prompt", async () => {
    mocks.create.mockResolvedValueOnce(reply(JSON.stringify({ scene: "A videographer films a couple on a terrace at sunset.", alt: "Couple filmed at sunset" })));
    const scene = await describeArticleScene(article);
    await generateArticleImage(article.title, article.industry, null, {
      style: "realistic", brief: "Warm, natural light", instructions: "Never show faces", scene: scene?.scene, alt: scene?.alt,
    });
    await generateArticleImage(article.title, article.industry, null, { style: null });
    const requests = { scene: mocks.create.mock.calls.map(([request]) => request), prompts };
    await expect(JSON.stringify(requests, null, 2)).toMatchFileSnapshot("./__snapshots__/cover-switch-off.json");
  });

  it("treats an empty place and colour as switch-off", async () => {
    await generateArticleImage(article.title, article.industry, null, { style: null, local: { place: null, brandColor: null } });
    await generateArticleImage(article.title, article.industry, null, { style: null });
    expect(prompts[0]).toBe(prompts[1]);
  });
});

describe("the cover picture on the quality switch", () => {
  it("sets the scene in the business's place and asks for anonymous people", async () => {
    mocks.create.mockResolvedValueOnce(reply(JSON.stringify({ scene: "A planner at a desk, the Lisbon rooftops behind.", alt: "Planner in Lisbon" })));
    await describeArticleScene({ ...article, place: "Lisbon, Portugal" });
    const [request] = mocks.create.mock.calls[0] as [{ system: string; messages: { content: string }[] }];
    expect(request.messages[0].content).toContain("Business location: Lisbon, Portugal");
    expect(request.system).toContain("photograph there, recognisably");
    expect(request.system).toContain("never a real, famous or recognisable person");
  });

  it("adds the place and the brand colour to the image prompt, and keeps the no-text rule", async () => {
    await generateArticleImage(article.title, article.industry, null, { style: null, local: { place: "Lisbon, Portugal", brandColor: "#c2a477" } });
    expect(prompts[0]).toContain("Set in Lisbon, Portugal, recognisable as that place");
    expect(prompts[0]).toContain("#c2a477");
    expect(prompts[0]).toContain("never a real or recognisable person");
    expect(prompts[0]).toMatch(/No text, no words, no letters, no logos, no watermarks in the image\.$/);
  });
});
