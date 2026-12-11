import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/**
 * Onboarding step 1 (client's funnel design, 2026-12-08,
 * repget-funnel-business-pro-preview.html, website screen): step marker,
 * headline and intro, the address field with its arrow, Continue, the
 * browser card, and the caption. Static markup; the actions are stubs.
 */

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { warning: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/websites/actions", () => ({ addWebsite: vi.fn(), deleteWebsite: vi.fn() }));
vi.mock("@/lib/websites/preview", () => ({ previewWebsite: vi.fn() }));

import { LOCALES } from "@/lib/i18n/config";
import { getMessages } from "@/lib/i18n/messages";

import { WebsiteStep } from "./website-step";

type Props = NonNullable<Parameters<typeof WebsiteStep>[0]>;
const render = (props: Props = {}) => renderToStaticMarkup(createElement<Props>(WebsiteStep, props));

describe("WebsiteStep", () => {
  it("shows the design's screen: marker, headline, intro, field, Continue, card and caption", () => {
    const html = render();
    const t = getMessages("en").app.onboarding;
    expect(html).toContain("STEP 01");
    expect(html).toContain(" / 02");
    expect(html).toContain("What’s your website?");
    expect(html).toContain("how to help it grow.");
    expect(html).toContain('id="site-url"');
    expect(html).toContain(`placeholder="${t.websitePlaceholder}"`);
    expect(html).toContain(t.continueLabel);
    expect(html).toContain(t.pressArrow);
    expect(html).toContain(t.enterAddressToSee);
    expect(html).toContain("Your business");
    expect(html).toContain("your-website.com");
    expect(html).toContain(t.extraordinaryBusinesses);
    // Nothing typed yet: both buttons wait for an address, as in the design.
    expect(html.match(/disabled=""/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it("carries the address typed on the homepage into the field and the card", () => {
    const html = render({ initialUrl: "https://www.Example.com/about" });
    expect(html).toContain('value="https://www.Example.com/about"');
    expect(html).toContain("<span>example.com</span>");
  });

  it("shows the Network note and the no-website line only when given", () => {
    expect(render()).not.toContain("The Network is for");
    const html = render({ networkNote: "The Network is for websites.", noSite: createElement("a", { href: "/website-creation" }, "Build one") });
    expect(html).toContain("The Network is for websites.");
    expect(html).toContain('href="/website-creation"');
  });

  it("has the intro in every language", () => {
    for (const locale of LOCALES) {
      const t = getMessages(locale).app.onboarding;
      expect(render({ t })).toContain(t.websiteIntro);
    }
  });
});
