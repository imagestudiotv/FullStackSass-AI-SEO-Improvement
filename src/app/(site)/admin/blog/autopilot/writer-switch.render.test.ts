import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/** "New blog writer" on Admin -> Blog -> Autopilot (Daniel, 2026-12-12): off by default, saying what each state does. */

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/admin/blog-rewrite", () => ({ setBlogWriterV2: vi.fn() }));

import { WriterSwitch } from "./writer-switch";

const render = (enabled: boolean) => renderToStaticMarkup(createElement(WriterSwitch, { enabled }));

describe("the new blog writer's switch", () => {
  it("says off means the autopilot writes as before", () => {
    const html = render(false);
    expect(html).toContain(">New blog writer</h2>");
    expect(html).toContain("Off: the autopilot writes as before");
    expect(html).toContain('aria-checked="false"');
  });

  it("says what on changes, and that a failing draft is fixed once and saved as a draft", () => {
    const html = render(true);
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain("about 1,200 to 2,200 words");
    expect(html).toContain("A draft that fails the check is fixed once; if it still fails it is saved as a draft with the reasons.");
  });

  it("links to the rewrite tool", () => {
    expect(render(false)).toMatch(/href="\/admin\/blog\/rewrite"[^>]*>Rewrite posts that get Google impressions/);
  });
});
