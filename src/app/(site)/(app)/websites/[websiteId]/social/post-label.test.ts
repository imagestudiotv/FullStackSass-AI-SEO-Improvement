import { describe, expect, it, vi } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { getMessages } from "@/lib/i18n/messages";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/social/actions", () => ({ postSocialSuggestion: vi.fn() }));

const { postLabel } = await import("./social-shared");

/** A Free website's Post button read "Post · Free" (live test 2026-11-29): a price where there is none. */
describe("postLabel", () => {
  it("says no credits on a Free website, in every language", () => {
    const expected = {
      en: "Post · no credits",
      es: "Publicar · sin créditos",
      fr: "Publier · sans crédits",
      it: "Pubblica · senza crediti",
      de: "Posten · ohne Credits",
      ro: "Postați · fără credite",
    };
    for (const locale of LOCALES) {
      const t = getMessages(locale).app.social;
      expect(postLabel(t, t.free)).toBe(expected[locale]);
    }
  });

  it("keeps the price on a paid website", () => {
    const t = getMessages("en").app.social;
    expect(postLabel(t, "1 credit")).toBe("Post · 1 credit");
  });
});
