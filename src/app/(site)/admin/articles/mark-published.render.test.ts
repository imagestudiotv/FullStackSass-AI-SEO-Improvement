import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/admin/mark-published", () => ({ markArticlePublished: vi.fn(), undoMarkPublished: vi.fn() }));
vi.mock("@/components/ui/dialog", async () => {
  const { createElement: h } = await import("react");
  const plain = ({ children }: { children?: React.ReactNode }) => h("div", null, children);
  return { Dialog: () => null, DialogContent: plain, DialogDescription: plain, DialogFooter: plain, DialogHeader: plain, DialogTitle: plain };
});

import { MarkPublishedForm } from "./mark-published";

const render = (refusal: ComponentProps<typeof MarkPublishedForm>["refusal"]) =>
  renderToStaticMarkup(createElement(MarkPublishedForm, { article: { articleId: "a", title: "Prices", domain: "example.com" }, pending: false, refusal, onSubmit: vi.fn(), onCancel: vi.fn() }));

describe("the Mark as published dialog", () => {
  it("asks for the address and nothing else first", () => {
    const html = render(null);
    expect(html).toContain("Address of the article");
    expect(html).toContain("Check and mark as published");
    expect(html).not.toContain("checkbox");
  });

  it("warns before a confirmation by hand, which needs the box ticked", () => {
    const html = render({ error: "RepGet could not read this page", canConfirm: true, url: "https://example.com/prices" });
    expect(html).toContain("RepGet has not confirmed this page.");
    expect(html).toContain('type="checkbox"');
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*disabled=""[^>]*>Confirm by hand/);
  });

  it("offers no confirmation by hand where none is allowed", () => {
    const html = render({ error: "This page does not exist (404).", canConfirm: false, url: "https://example.com/gone" });
    expect(html).toContain("This page does not exist");
    expect(html).not.toContain("checkbox");
  });
});
