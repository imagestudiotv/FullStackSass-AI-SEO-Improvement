import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ locale: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/i18n/app-locale", () => ({ resolveAppLocale: state.locale }));

import { LOCALES } from "@/lib/i18n/config";
import { OWN_WEBSITE_ONLY } from "@/lib/i18n/own-website";

import { InvalidUrlError, normalizeWebsiteUrl } from "./url";
import { websiteErrorText } from "./website-error";

function refusal(address: string): InvalidUrlError {
  try {
    normalizeWebsiteUrl(address);
  } catch (error) {
    if (error instanceof InvalidUrlError) return error;
  }
  throw new Error(`${address} was not refused`);
}

beforeEach(() => {
  state.locale.mockReset().mockResolvedValue("en");
});

describe("why an address was refused as a website", () => {
  it("asks for their own website in their language, for a social page or share link", async () => {
    for (const locale of LOCALES) {
      state.locale.mockResolvedValue(locale);
      expect(await websiteErrorText(refusal("https://vm.tiktok.com/ZMabc/"), "user_1")).toBe(OWN_WEBSITE_ONLY[locale]);
    }
    expect(new Set(LOCALES.map((locale) => OWN_WEBSITE_ONLY[locale])).size).toBe(LOCALES.length);
  });

  it("falls back to English when the language cannot be read, and keeps every other reason as it was", async () => {
    state.locale.mockImplementation(async () => {
      throw new Error("away");
    });
    expect(await websiteErrorText(refusal("linktr.ee/someone"), "user_1")).toBe(OWN_WEBSITE_ONLY.en);
    const other = refusal("not a website");
    expect(await websiteErrorText(other, "user_1")).toBe(other.message);
  });
});
