import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/admin/image-studio-story", () => ({ saveImageStudioReport: vi.fn() }));

import { DEFAULT_REPORT } from "@/lib/marketing/case-study-image-studio";

import { ReportEditor } from "./report-editor";

const render = (over: Partial<typeof DEFAULT_REPORT> = {}) => renderToStaticMarkup(createElement(ReportEditor, { report: { ...DEFAULT_REPORT, ...over } }));

describe("Admin -> Image Studio -> Search report", () => {
  it("has a labelled field for every number, filled with what the page shows now", () => {
    const html = render();
    for (const [key, value] of Object.entries(DEFAULT_REPORT)) {
      expect(html, key).toContain(`<label`);
      expect(html, key).toMatch(new RegExp(`for="report-${key}"`));
      expect(html, key).toMatch(new RegExp(`<input[^>]*id="report-${key}"[^>]*value="${value}"`));
    }
    expect(html).toContain("Save report");
  });

  it("says what the page will work out, and when the neutral wording is used", () => {
    const html = render();
    expect(html).toContain("2.34× the clicks before RepGet · clicks +134% · impressions +216% · click-through rate 1.2%");
    expect(html).toContain("about 283 clicks and 18,059 impressions");
    expect(html).toContain("clicks more than doubled");
    expect(render({ clicks: 400 })).toContain("neutral wording");
  });
});
