import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/**
 * The boundary above the app's, admin's and sign-in's layouts (8 Dec: a
 * failure moving from Admin into /dashboard reached the global last-resort
 * page). It keeps a RepGet frame, never shows the error's own message, gives
 * the digest to quote, and leaves by a full-page link to the dashboard.
 */

vi.mock("@/components/brand-logo", async () => {
  const { createElement: h } = await import("react");
  return { BrandLogo: () => h("span", { "data-testid": "brand" }, "RepGet") };
});

import SiteError from "./error";

describe("(site) error boundary", () => {
  it("shows the RepGet frame, the reference and the way out, not the message", () => {
    const error = Object.assign(new Error("relation \"secret_table\" does not exist"), { digest: "998877" });
    const html = renderToStaticMarkup(createElement(SiteError, { error, retry: () => undefined }));
    expect(html).toContain('data-testid="brand"');
    expect(html).toContain('role="alert"');
    expect(html).toContain("This page could not be loaded");
    expect(html).toContain("quote reference 998877 to support");
    expect(html).toContain("Try again");
    expect(html).toContain('href="/dashboard"');
    expect(html).not.toContain("secret_table");
  });

  it("asks to contact support when there is no digest", () => {
    const html = renderToStaticMarkup(createElement(SiteError, { error: new Error("x"), retry: () => undefined }));
    expect(html).toContain("please contact support");
  });
});
