import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin/article-guard", () => ({ setArticleGuardMode: vi.fn(), addArticleGuardWebsite: vi.fn(), removeArticleGuardWebsite: vi.fn() }));

import type { ArticleGuardControl as Control } from "@/lib/admin/article-guard";

import { ArticleGuardControl } from "./article-guard-control";

const site = { id: "11111111-1111-4111-8111-111111111111", domain: "shop.example", brandName: "Platouri Demo" };
const changed = { updatedBy: "ops@repget.test", updatedAt: new Date("2026-12-16T10:30:00Z") };

describe("Safer articles setting", () => {
  it.each<[string, Control, string, string]>([
    ["off, never changed", { mode: "off", websites: [], updatedBy: null, updatedAt: null }, "Off. No website uses it.", "Never changed: off by default"],
    ["off, list kept", { mode: "off", websites: [site], ...changed }, "Off. No website uses it.", "The list is kept for later"],
    ["chosen, empty list", { mode: "chosen", websites: [], ...changed }, "no website uses it yet", "No website chosen yet."],
    ["chosen, one website", { mode: "chosen", websites: [site], ...changed }, "On for 1 chosen website.", "Last changed 2026-12-16 10:30 UTC by ops@repget.test"],
    ["all", { mode: "all", websites: [site], ...changed }, "On for all websites.", "Not needed while all websites use it"],
  ])("%s", (_name, control, state, detail) => {
    const html = renderToStaticMarkup(createElement(ArticleGuardControl, { initial: control }));
    expect(html).toContain(state);
    expect(html).toContain(detail);
    const radios = html.match(/<input type="radio"[^>]*>/g) ?? [];
    expect(radios).toHaveLength(3);
    const checked = radios.filter((radio) => radio.includes("checked"));
    expect(checked).toHaveLength(1);
    expect(checked[0]).toContain(`value="${control.mode}"`);
    expect(html.includes('aria-label="Remove shop.example (Platouri Demo)"')).toBe(control.websites.length > 0);
    expect(html).not.toContain("Turn on safer articles for all websites?");
  });
});
