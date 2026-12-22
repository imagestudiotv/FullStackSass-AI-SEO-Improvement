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
