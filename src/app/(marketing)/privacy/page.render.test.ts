import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { isPublicEnglishPage } from "@/lib/seo/public-pages";

/**
 * The privacy policy's cookie section and the EU-only cookie notice
 * (owner-approved sentence, 2026-12-10): said, with the date moved to
 * 10 December 2026, only on a deployment where it is true
 * (NEXT_PUBLIC_CONSENT_NOTICE_REGION=eu, lib/consent-region.ts "option B").
 *
 * The policy is written in English only: every language's cookie bar links
 * to /privacy, and /es/privacy and the others are sent there for good
 * ([locale]/[...rest]/page.tsx), so all six languages read this one page.
 */

vi.mock("next/navigation", () => ({ usePathname: () => "/privacy" }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => createElement("a", { href }, children),
}));

const SENTENCE = "Outside the EU/EEA, the UK and Switzerland, cookies are on by default; you can turn them off any time in Cookie settings.";

async function render(region: string | undefined) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_CONSENT_NOTICE_REGION", region ?? "");
  const { default: PrivacyPage } = await import("./page");
  return renderToStaticMarkup(createElement(PrivacyPage));
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("the privacy policy and the EU-only cookie notice", () => {
  it("says the sentence in the Cookies section, before Cookie settings, dated 10 December 2026", async () => {
    const html = await render("eu");
    const at = html.indexOf(SENTENCE);
    expect(at).toBeGreaterThan(html.indexOf("<h2>Cookies</h2>"));
    expect(at).toBeLessThan(html.indexOf("Change cookie settings"));
    expect(at).toBeLessThan(html.indexOf("<h2>Changes</h2>"));
    expect(html.split(SENTENCE)).toHaveLength(2);
    expect(html).toContain("Last updated 10 December 2026");
  });

  it.each([undefined, "", "off", "us"])("does not say it while the notice shows everywhere (%s)", async (region) => {
    const html = await render(region);
    expect(html).not.toContain("on by default");
    expect(html).not.toContain("10 December 2026");
  });

  it.each(LOCALES.filter((locale) => locale !== "en"))("/%s/privacy is sent to this page", (locale) => {
    expect(isPublicEnglishPage("/privacy"), locale).toBe(true);
  });
});
