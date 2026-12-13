import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { SOCIAL_FORMATS_COPY } from "@/lib/i18n/dec12-s5";
import { getMessages } from "@/lib/i18n/messages";

/**
 * The review drawer of a social Pin (Daniel's ticket of 2026-12-12): with
 * the Admin switch pinterest_alt_text on, the Pin's alt text - the AI's, or
 * one from its title - and the board picker for the connected account; off,
 * the drawer is as before. In every language.
 */

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) => createElement("a", { href, ...rest }, children),
}));
// Radix draws a sheet in a portal, which a static render leaves out: plain elements show what it is given.
vi.mock("@/components/ui/sheet", () => {
  const plain = ({ children }: { children?: ReactNode }) => createElement("div", null, children);
  return { Sheet: plain, SheetContent: plain, SheetDescription: plain, SheetFooter: plain, SheetHeader: plain, SheetTitle: plain };
});
vi.mock("@/lib/social/actions", () => ({
  editScheduledPost: vi.fn(),
  postScheduledNow: vi.fn(),
  postSocialSuggestion: vi.fn(),
  saveSocialAltText: vi.fn(),
  saveSocialDraft: vi.fn(),
  setPinterestBoard: vi.fn(),
  skipSocialSuggestion: vi.fn(),
}));
vi.mock("@/lib/video/publish-actions", () => ({ chooseVideoPinterestBoard: vi.fn(), makeVideoSlideshow: vi.fn(), videoPinterestBoards: vi.fn() }));

import type { SuggestionView } from "./opportunities";
import { ReviewSheet } from "./review-sheet";

const html = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");

const pin: SuggestionView = {
  id: "s1",
  platform: "pinterest",
  kind: "post",
  status: "new",
  threadUrl: null,
  threadTitle: null,
  threadSnippet: null,
  title: "Three lighting tips",
  body: "Soft light from a window does most of the work.",
  warmup: false,
  link: "https://example.com/blog/light",
  imageUrl: "https://files.example/pin.jpg",
  altText: "A window-lit studio with a softbox",
  scheduledFor: null,
  postedAt: null,
  postedUrl: null,
  error: null,
  createdAt: new Date(Date.now() - 3_600_000).toISOString(),
};

const account = { platform: "pinterest", username: "pin_user", connected: true, autoPost: true, autoPostable: true, warmupEndsAt: "2026-10-01T00:00:00Z", inWarmup: false, paused: false, target: "Ideas" };

function render(locale: (typeof LOCALES)[number], over: Partial<ComponentProps<typeof ReviewSheet>> = {}) {
  return renderToStaticMarkup(
    createElement(ReviewSheet, {
      suggestion: pin,
      open: true,
      onOpenChange: vi.fn(),
      websiteId: "w1",
      editable: true,
      canEdit: true,
      account,
      priceLabel: "1 credit",
      boards: ["Ideas", "Recipes"],
      locale,
      t: getMessages(locale).app.social,
      ...over,
    }),
  );
}

describe("a Pin's review drawer", () => {
  it.each(LOCALES)("shows its alt text and board with the switch on, in %s", (locale) => {
    const copy = SOCIAL_FORMATS_COPY[locale];
    const markup = render(locale, { formats: { formatsV2: false, pinterestAlt: true } });
    expect(markup).toContain(html(copy.alt.label));
    expect(markup).toContain("A window-lit studio with a softbox");
    expect(markup).toContain(html(copy.board.label));
    expect(markup).toContain('<span data-slot="select-value" style="pointer-events:none">Ideas</span>');
    expect(markup).not.toMatch(/\{[a-z]+\}|undefined/i);
  });

  it("starts from the title when no alt text was written, and says so", () => {
    const copy = SOCIAL_FORMATS_COPY.en;
    const markup = render("en", { formats: { formatsV2: false, pinterestAlt: true }, suggestion: { ...pin, altText: null } });
    expect(markup).toContain(">Three lighting tips</textarea>");
    expect(markup).toContain(html(copy.alt.suggested));
  });

  it("is as before with the switch off, and for other platforms", () => {
    const copy = SOCIAL_FORMATS_COPY.en;
    expect(render("en")).not.toContain(copy.alt.label);
    expect(render("en", { formats: { formatsV2: false, pinterestAlt: false } })).not.toContain(copy.alt.label);
    const x = render("en", { formats: { formatsV2: true, pinterestAlt: true }, suggestion: { ...pin, platform: "x", title: null }, account: { ...account, platform: "x", target: null } });
    expect(x).not.toContain(copy.alt.label);
  });

  it("has no board picker without a connected account", () => {
    const copy = SOCIAL_FORMATS_COPY.en;
    const markup = render("en", { formats: { formatsV2: false, pinterestAlt: true }, account: null });
    expect(markup).toContain(copy.alt.label);
    expect(markup).not.toContain(`>${copy.board.label}<`);
  });
});
