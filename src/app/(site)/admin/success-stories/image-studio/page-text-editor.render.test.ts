import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/admin/image-studio-story", () => ({ saveImageStudioCopy: vi.fn() }));

import { CASE_STUDY_COPY } from "@/lib/marketing/case-study-image-studio";
import { COPY_SECTIONS } from "@/lib/success-stories/image-studio-copy";

import { PageTextEditor } from "./page-text-editor";

describe("Admin -> Image Studio -> Page text (Daniel, 2026-12-11)", () => {
  it("lists every section, each field filled with what the page says now", () => {
    const html = renderToStaticMarkup(createElement(PageTextEditor, { locale: "it", changes: { it: { ctaTitle: "Provalo anche tu" } } }));
    for (const section of COPY_SECTIONS) expect(html).toContain(`data-testid="copy-section-${section.id}"`);
    // Unchanged: the Italian original; changed: the saved text, marked, with its way back.
    expect(html).toContain(CASE_STUDY_COPY.it.title.replace(/'/g, "&#x27;").slice(0, 40));
    expect(html).toContain('value="Provalo anche tu"');
    expect(html).toContain("1 changed");
    expect(html).toContain("Original");
    expect(html).toContain("IT 1");
    // A list is edited as paragraphs, questions one by one.
    expect(html).toContain(CASE_STUDY_COPY.it.client[0].slice(0, 30));
    expect(html).toContain('aria-label="Question 1"');
  });
});
