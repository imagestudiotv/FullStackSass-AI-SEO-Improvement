import { describe, expect, it } from "vitest";

import type { VerifiedOffer } from "@/lib/articles/guard-types";

import type { BannerGuard } from "./banner-guard";
import { bannerLanguage, bannerOfferKey, bannerTarget, fullBannerWords, pickSavedBannerWords, REUSE_LIMIT, REUSE_MAX_AGE_DAYS, savableBannerWords } from "./banner-reuse";
import { bannerWordsPass, type BannerTextInput } from "./banner-text";

/** "Reuse article banners": which words are saved, which articles may share them, and which saved set is taken. Made-up business: Brightframe Studio. */

const WORDS = {
  headerLine: "Brightframe Studio films weddings across Lisbon.",
  footerHeadline: "Planning your wedding film?",
  footerLine: "Talk to Brightframe Studio about your day.",
  buttonText: "Visit Brightframe Studio",
  label: "Wedding films",
  tagline: "Wedding films across Lisbon",
};

const offer = (more: Partial<VerifiedOffer> = {}): VerifiedOffer => ({
  id: "O1", name: "Wedding film", quote: "Wedding film, from €1,900", price: "from €1,900", url: "https://brightframe.example/wedding-film", pageTitle: null, origin: "page", observedAt: "2026-12-20T00:00:00Z", ...more,
});
const guard = (one: VerifiedOffer | null): BannerGuard => ({
  brandName: "Brightframe Studio", offer: one, toOfferPage: Boolean(one), own: { offers: one ? [one] : [], statements: [], seller: null, voice: null, language: "English" },
});

describe("which words are saved", () => {
  it("only all six texts, each one written and kept", () => {
    expect(savableBannerWords(WORDS, WORDS)).toEqual(WORDS);
    // A refused text (null in the checked answer) or a missing label: the plain wording would show, so nothing is saved.
    expect(savableBannerWords({ ...WORDS, footerLine: null }, { ...WORDS, footerLine: null })).toBeNull();
    const noLabel = { ...WORDS, label: undefined };
    expect(savableBannerWords(noLabel, noLabel)).toBeNull();
    expect(savableBannerWords(null, null)).toBeNull();
  });
  it("never words a guarded article replaced with a line from the offer or the neutral wording", () => {
    expect(savableBannerWords(WORDS, { ...WORDS, headerLine: "Wedding film at Brightframe Studio: from €1,900." })).toBeNull();
    expect(savableBannerWords(WORDS, { ...WORDS, buttonText: "See the details" })).toBeNull();
  });
  it("reads a stored row back only when it is whole", () => {
    expect(fullBannerWords(WORDS)).toEqual(WORDS);
    expect(fullBannerWords({ ...WORDS, tagline: " " })).toBeNull();
    expect(fullBannerWords("words")).toBeNull();
  });
});

describe("which articles may share words", () => {
  it("the button's address: the same page however it is written, another page apart", () => {
    expect(bannerTarget("https://Brightframe.example/")).toBe("https://brightframe.example");
    expect(bannerTarget("https://brightframe.example/#top")).toBe(bannerTarget("https://brightframe.example"));
    expect(bannerTarget("https://brightframe.example/wedding-film/")).toBe("https://brightframe.example/wedding-film");
    expect(bannerTarget("https://brightframe.example/wedding-film")).not.toBe(bannerTarget("https://brightframe.example/portraits"));
    expect(bannerTarget("https://brightframe.example/?lang=it")).not.toBe(bannerTarget("https://brightframe.example/"));
  });
  it("the language: one name for its spellings, none is English", () => {
    expect(bannerLanguage("ro")).toBe("Romanian");
    expect(bannerLanguage("ro-RO")).toBe("Romanian");
    expect(bannerLanguage("Romanian")).toBe("Romanian");
    expect(bannerLanguage(null)).toBe("English");
    expect(bannerLanguage("Italian")).not.toBe(bannerLanguage("Spanish"));
  });
  it("the offer: an ordinary article, a guarded one per offer, a guarded one with no offer", () => {
    expect(bannerOfferKey(null)).toBe("");
    expect(bannerOfferKey(guard(null))).toBe("own");
    expect(bannerOfferKey(guard(offer()))).toBe(bannerOfferKey(guard(offer({ id: "O7", quote: "Other words", observedAt: "2026-12-22T00:00:00Z" }))));
    expect(bannerOfferKey(guard(offer()))).not.toBe(bannerOfferKey(guard(offer({ price: "from €2,400" }))));
    expect(bannerOfferKey(guard(offer()))).not.toBe(bannerOfferKey(guard(offer({ name: "Portrait session" }))));
    expect(bannerOfferKey(guard(offer()))).not.toBe("");
  });
});

describe("which saved set is taken", () => {
  const now = new Date("2026-12-22T12:00:00Z");
  const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  const all = () => true;

  it(`serves at most ${REUSE_LIMIT} more articles`, () => {
    expect(pickSavedBannerWords([{ id: "a", words: WORDS, uses: REUSE_LIMIT - 1, createdAt: daysAgo(1) }], all, now)?.id).toBe("a");
    expect(pickSavedBannerWords([{ id: "a", words: WORDS, uses: REUSE_LIMIT, createdAt: daysAgo(1) }], all, now)).toBeNull();
  });
  it(`only for ${REUSE_MAX_AGE_DAYS} days`, () => {
    expect(pickSavedBannerWords([{ id: "a", words: WORDS, uses: 0, createdAt: daysAgo(REUSE_MAX_AGE_DAYS - 1) }], all, now)?.id).toBe("a");
    expect(pickSavedBannerWords([{ id: "a", words: WORDS, uses: 0, createdAt: daysAgo(REUSE_MAX_AGE_DAYS) }], all, now)).toBeNull();
  });
  it("the least used first, then the newest; never one this article's checks refuse, nor a broken one", () => {
    const sets = [
      { id: "old", words: WORDS, uses: 1, createdAt: daysAgo(10) },
      { id: "new", words: WORDS, uses: 1, createdAt: daysAgo(2) },
      { id: "busy", words: WORDS, uses: 3, createdAt: daysAgo(1) },
      { id: "broken", words: { ...WORDS, label: null }, uses: 0, createdAt: daysAgo(1) },
    ];
    expect(pickSavedBannerWords(sets, all, now)?.id).toBe("new");
    expect(pickSavedBannerWords(sets, (words) => words.headerLine !== WORDS.headerLine, now)).toBeNull();
  });
});

describe("saved words checked again for a new article", () => {
  const input = (more: Partial<BannerTextInput> = {}): BannerTextInput => ({
    title: "Choosing a wedding videographer", targetKeyword: "wedding videographer", language: "English", brandName: "Brightframe Studio",
    description: "Wedding films in Lisbon.", services: ["Wedding films"], points: [], ...more,
  });

  it("pass when every text still passes", () => {
    expect(bannerWordsPass(WORDS, input())).toBe(true);
  });
  it("fail on a number only the earlier article's title allowed", () => {
    const words = { ...WORDS, footerHeadline: "Your 2027 wedding film?" };
    expect(bannerWordsPass(words, input({ title: "Wedding films for 2027" }))).toBe(true);
    expect(bannerWordsPass(words, input())).toBe(false);
  });
  it("fail on a promise the business no longer makes", () => {
    const words = { ...WORDS, footerLine: "A free first meeting with Brightframe Studio." };
    expect(bannerWordsPass(words, input({ points: ["The first meeting is free."] }))).toBe(true);
    expect(bannerWordsPass(words, input())).toBe(false);
  });
});
