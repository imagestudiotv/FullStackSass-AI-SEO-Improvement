import { readFileSync } from "node:fs";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { BLOG_LOCALES } from "@/lib/blog/locale";
import { BLOG_SIGNUP_COPY } from "@/lib/i18n/blog-signup-strip";
import { getMessages } from "@/lib/i18n/messages";

/**
 * The end of a blog post. Since Daniel's ticket of 2026-12-02 (point 6,
 * repget-compact-blog-cta (2).html) a post ends with the compact sign-up
 * banner, below "Keep reading", in the post's language; the homepage's
 * closing banner (client, 2026-11-05) stays on the homepage, the blog's lists
 * and the author pages. The old panel is gone.
 */

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) => createElement("a", { href, ...rest }, children),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/" }));
vi.mock("@/components/post-cover", () => ({ PostCover: () => null }));

import { BlogPostView } from "./post-view";

const post = (locale: (typeof BLOG_LOCALES)[number]) => ({
  slug: "a-post",
  title: "A post",
  description: "A description.",
  category: "Guides",
  categorySlug: "guides",
  publishedAt: "2026-10-15",
  author: "RepGet team",
  readingMinutes: 5,
  body: "<p>Text.</p>",
  locale,
});
const related = [{ ...post("en"), slug: "another-post", title: "Another post" }];

const count = (html: string, needle: string) => html.split(needle).length - 1;
/** As React writes text: apostrophes escaped. */
const escaped = (text: string) => text.replace(/'/g, "&#x27;");

describe("the end of a blog post", () => {
  it.each(BLOG_LOCALES)("%s: the compact sign-up banner in the post's language, to sign-up, after Keep reading", (locale) => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://www.repget.com");
    const html = renderToStaticMarkup(createElement(BlogPostView, { post: post(locale), versions: [], related: related.map((other) => ({ ...other, locale })) }));
    const t = BLOG_SIGNUP_COPY[locale];

    expect(count(html, `aria-label="${escaped(t.label)}"`)).toBe(1);
    expect(html).toContain(`>${escaped(t.titleLead)} <span>${escaped(t.titleAccent)}</span></p>`);
    expect(html).toContain(`>${escaped(t.description)}</p>`);
    // The button: sign-up through the old banner's helper (sign-up reads the language from the page someone came from), the arrow hidden.
    expect(html).toMatch(new RegExp(`<a [^>]*href="/sign-up"[^>]*>${escaped(t.action)} <span aria-hidden="true">→</span></a>`));
    // Below "Keep reading".
    expect(html.indexOf(escaped(t.titleLead))).toBeGreaterThan(html.indexOf("Another post"));
    // Not the homepage's banner, nor the old panel.
    expect(html).not.toContain('id="repget-final-cta"');
    expect(count(html, "<form")).toBe(0);
    expect(html).not.toContain(getMessages(locale).home.closingSub.replace(/'/g, "&#x27;"));
    vi.unstubAllEnvs();
  });

  it("in English, the design's words", () => {
    expect(BLOG_SIGNUP_COPY.en).toEqual({
      label: "Create a free RepGet account",
      titleLead: "Get found",
      titleAccent: "with RepGet.",
      description: "Create articles and social posts in one place.",
      action: "Get started for free",
    });
  });

  it("every language has every word, none left in English", () => {
    for (const locale of BLOG_LOCALES.filter((locale) => locale !== "en")) {
      for (const [key, value] of Object.entries(BLOG_SIGNUP_COPY[locale])) {
        expect(value, `${locale}.${key}`).toBeTruthy();
        if (key !== "titleAccent") expect(value, `${locale}.${key}`).not.toBe(BLOG_SIGNUP_COPY.en[key as keyof typeof BLOG_SIGNUP_COPY.en]);
      }
    }
  });
});

describe("the old panel", () => {
  it("is gone", () => {
    expect(readFileSync("src/app/(marketing)/home-sections.tsx", "utf8")).not.toMatch(/ClosingCta/);
  });

  it("left no blog page importing the whole homepage's sections; the lists and author pages keep the homepage's banner", () => {
    for (const path of [
      "src/app/(marketing)/blog/post-view.tsx",
      "src/app/(marketing)/blog/page.tsx",
      "src/app/(localized)/[locale]/(pages)/blog/page.tsx",
      "src/app/(marketing)/blog/category/[category]/page.tsx",
      "src/app/(localized)/[locale]/(pages)/blog/category/[category]/page.tsx",
      "src/app/(marketing)/blog/author/team-author.tsx",
      "src/app/(marketing)/blog/author/dumitru-author.tsx",
    ]) {
      const source = readFileSync(path, "utf8");
      expect(source, path).not.toMatch(/home-sections|home-page/);
      if (path.endsWith("post-view.tsx")) expect(source, path).not.toContain("_home/sections/final-cta");
      else expect(source, path).toContain("_home/sections/final-cta");
    }
  });
});
