import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The banners' words (banner-text.ts): one small model call, mocked here,
 * and every field checked against what the business itself says.
 */

const ai = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/ai/client", () => ({
  anthropic: { messages: { create: ai.create } },
  MODELS: { EXTRACTION: "claude-opus-5-5", GENERATION: "claude-opus-5-5" },
  isAiConfigured: () => true,
}));

import { checkedBannerText, groundingFor, parseBannerWords, writeBannerWords, type BannerTextInput } from "./banner-text";

// A made-up business.
const INPUT: BannerTextInput = {
  title: "How to choose a wedding videographer in Lisbon",
  targetKeyword: "wedding videographer lisbon",
  language: "English",
  brandName: "Brightframe Studio",
  description: "Brightframe Studio films weddings across Lisbon and the Algarve.",
  services: ["Wedding films", "Same-day edits"],
  points: ["Packages from €1,900", "A free first call to plan the day"],
};

const reply = (value: unknown, stop = "end_turn") => ({
  model: "claude-opus-5-5",
  stop_reason: stop,
  content: [{ type: "text", text: JSON.stringify(value) }],
  usage: { input_tokens: 900, output_tokens: 300 },
});

beforeEach(() => ai.create.mockReset());

describe("banner words", () => {
  it("are written in one small call, in the article's language, with the business's own information", async () => {
    ai.create.mockResolvedValueOnce(
      reply({
        headerLine: "Brightframe Studio films weddings across Lisbon, from the vows to the last dance.",
        footerHeadline: "Planning your wedding film?",
        footerLine: "Talk to Brightframe Studio about your day in a first call.",
        buttonText: "Visit Brightframe Studio",
      }),
    );
    const measure = vi.fn(async () => undefined);
    const words = await writeBannerWords(INPUT, measure);
    expect(words).toEqual({
      headerLine: "Brightframe Studio films weddings across Lisbon, from the vows to the last dance.",
      footerHeadline: "Planning your wedding film?",
      footerLine: "Talk to Brightframe Studio about your day in a first call.",
      buttonText: "Visit Brightframe Studio",
    });
    expect(ai.create).toHaveBeenCalledTimes(1);
    const request = ai.create.mock.calls[0][0] as { model: string; output_config: { effort: string }; messages: { content: string }[] };
    expect(request.model).toBe("claude-opus-5-5");
    expect(request.output_config.effort).toBe("low");
    expect(request.messages[0].content).toContain("Brightframe Studio films weddings across Lisbon and the Algarve.");
    expect(request.messages[0].content).toContain("Article language: English");
    expect(measure).toHaveBeenCalledWith(expect.objectContaining({ task: "banner_text", inputTokens: 900, outputTokens: 300 }));
  });

  it("refuse invented prices, discounts and promises, links and addresses: those fields fall back", () => {
    const parsed = parseBannerWords(
      JSON.stringify({
        headerLine: "Get 20% off your wedding film this month!",
        footerHeadline: "The best wedding films, guaranteed",
        footerLine: "Write to hello@brightframe.example or see www.brightframe.example.",
        buttonText: "Book a call",
      }),
      INPUT,
    );
    expect(parsed).toEqual({ headerLine: null, footerHeadline: null, footerLine: null, buttonText: "Book a call" });
  });

  it("allow a number or a promise the business itself states", () => {
    const grounding = groundingFor(INPUT);
    expect(checkedBannerText("Wedding film packages from €1,900.", 140, grounding)).toBe("Wedding film packages from €1,900.");
    expect(checkedBannerText("Start with a free first call.", 140, grounding)).toBe("Start with a free first call.");
    expect(checkedBannerText("Packages from €1,500.", 140, grounding)).toBeNull();
    // Other languages' promises too.
    expect(checkedBannerText("Sconto del matrimonio", 140, grounding)).toBeNull();
    expect(checkedBannerText("Kostenlos und garantiert", 140, grounding)).toBeNull();
    // Too long, empty, not text.
    expect(checkedBannerText("x".repeat(200), 140, grounding)).toBeNull();
    expect(checkedBannerText("  ", 140, grounding)).toBeNull();
    expect(checkedBannerText(42, 140, grounding)).toBeNull();
    // Quotation marks around an answer are taken off.
    expect(checkedBannerText("“Planning your wedding film?”", 90, grounding)).toBe("Planning your wedding film?");
  });

  it("are null when the call fails, is cut off or answers nothing usable: the banners use their fallbacks", async () => {
    ai.create.mockRejectedValueOnce(new Error("overloaded"));
    expect(await writeBannerWords(INPUT)).toBeNull();
    ai.create.mockResolvedValueOnce(reply({ headerLine: "x" }, "max_tokens"));
    expect(await writeBannerWords(INPUT)).toBeNull();
    ai.create.mockResolvedValueOnce(reply({ headerLine: "", footerHeadline: "", footerLine: "", buttonText: "" }));
    expect(await writeBannerWords(INPUT)).toBeNull();
    expect(parseBannerWords("not json", INPUT)).toBeNull();
  });
});
