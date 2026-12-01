import { afterEach, describe, expect, it, vi } from "vitest";

/*
  The blog post translator (Admin -> Blog -> Translate). On Opus 5.5
  (2026-12-01) a forced tool call is a 400, so the answer is a structured
  output: JSON in a fixed shape. No model is called: the client is a fake.
*/
const ai = vi.hoisted(() => ({ stream: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/ai/client", async (original) => ({
  ...(await original<object>()),
  anthropic: { messages: { stream: ai.stream } },
}));

import { translateBlogPost } from "./translate";

const post = {
  title: "How to get found on Google", seoTitle: "", description: "A short guide.", shortAnswer: "", breadcrumbLabel: "",
  primaryKeyword: "get found on google", secondaryKeywords: [], bodyHtml: "<h2>Start</h2><p>Text.</p>", faqs: [{ question: "Why?", answer: "<p>Because.</p>" }],
};
const answer = (message: object) => ai.stream.mockReturnValueOnce({ finalMessage: async () => message });
afterEach(() => vi.resetAllMocks());

describe("translating a blog post", () => {
  it("asks for JSON in the post's shape, never a forced tool call, and reads it", async () => {
    answer({
      stop_reason: "end_turn",
      content: [
        { type: "thinking", thinking: "", signature: "s" },
        { type: "text", text: JSON.stringify({ ...post, title: "Come farsi trovare su Google", slug: "farsi-trovare-google", bodyHtml: "<h2>Inizio</h2><p>Testo.</p>", faqs: [{ question: "Perché?", answer: "<p>Perché.</p>" }] }) },
      ],
    });
    const translated = await translateBlogPost(post, "en", "it");
    const request = ai.stream.mock.calls[0][0];
    expect(request.model).toBe("claude-opus-5-5");
    expect(request.tools).toBeUndefined();
    expect(request.tool_choice).toBeUndefined();
    expect(request.output_config.format.type).toBe("json_schema");
    expect(request.output_config.format.schema.additionalProperties).toBe(false);
    expect(translated).toMatchObject({ title: "Come farsi trovare su Google", slug: "farsi-trovare-google", bodyHtml: "<h2>Inizio</h2><p>Testo.</p>" });
    expect(translated.faqs).toEqual([{ question: "Perché?", answer: "<p>Perché.</p>" }]);
  });

  it("names a refusal, an empty answer and an unreadable one", async () => {
    answer({ stop_reason: "refusal", content: [] });
    await expect(translateBlogPost(post, "en", "it")).rejects.toThrow(/declined/);
    answer({ stop_reason: "end_turn", content: [] });
    await expect(translateBlogPost(post, "en", "it")).rejects.toThrow(/empty/);
    answer({ stop_reason: "end_turn", content: [{ type: "text", text: "{not json" }] });
    await expect(translateBlogPost(post, "en", "it")).rejects.toThrow(/unreadable/);
  });
});
