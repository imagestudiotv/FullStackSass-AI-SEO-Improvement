import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/** Daniel's ticket of 22 Dec 2026, as the pages draw it. */

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }), usePathname: () => "/network" }));
vi.mock("@/lib/club/actions", () => ({}));
vi.mock("@/lib/club/engage-actions", () => ({}));
vi.mock("@/lib/club/thread-actions", () => ({}));
vi.mock("@/lib/club/feed-actions", () => ({}));
vi.mock("server-only", () => ({}));

import { newStart } from "@/lib/club/compose-fields";
import { mentionToken } from "@/lib/club/mention-rules";

import { ComposeModal } from "./compose-modal";
import { LinkedText, mentionHref } from "./post-text";
import { TaggedNames } from "./post-tags";

const A = "11111111-1111-4111-8111-111111111111";

describe("@mentions on the page", () => {
  it("draw a mention as a link to the business by its id, in the reader's language", () => {
    const html = renderToStaticMarkup(createElement(LinkedText, { text: `Shot with ${mentionToken({ id: A, name: "Lakeside Studio" })} #wedding`, locale: "it" }));
    expect(html).toContain(`<a class="post-mention" href="/network/m/${A}?l=it">Lakeside Studio</a>`);
    expect(html).toContain('class="post-hashtag"');
    expect(html).not.toContain("](");
    expect(mentionHref(A, "en")).toBe(`/network/m/${A}`);
  });

  it("give the post window a text box that suggests businesses", () => {
    const html = renderToStaticMarkup(
      createElement(ComposeModal, { locale: "en", author: { id: "p1", name: "Shop", handle: "shop", logoUrl: null }, visitor: false, initial: newStart("post"), join: { signUp: "/sign-up", signIn: "/sign-in" }, onClose: () => {}, onDone: () => {} }),
    );
    expect(html).toMatch(/<textarea[^>]*role="combobox"[^>]*aria-autocomplete="list"/);
    expect(html).toContain("Type @ and a business name to mention it.");
  });
});

describe("tagged businesses in a post's head", () => {
  const tag = (n: number) => ({ id: `t${n}`, handle: `biz-${n}`, businessName: `Biz ${n}` });
  const line = (count: number) => renderToStaticMarkup(createElement(TaggedNames, { tags: Array.from({ length: count }, (_, n) => tag(n + 1)), locale: "en" })).replace(/<[^>]+>/g, "").replace(/&amp;/g, "&");

  it("read like other socials: A & B, A, B & C, then '& N more'", () => {
    expect(line(0)).toBe("");
    expect(line(1)).toBe(" & Biz 1");
    expect(line(2)).toBe(", Biz 1 & Biz 2");
    expect(line(3)).toBe(", Biz 1, Biz 2 & Biz 3");
    expect(line(5)).toBe(", Biz 1, Biz 2 & 3 moreBiz 3Biz 4Biz 5");
    const html = renderToStaticMarkup(createElement(TaggedNames, { tags: [tag(1)], locale: "it" }));
    expect(html).toContain('href="/it/@biz-1"');
  });
});
