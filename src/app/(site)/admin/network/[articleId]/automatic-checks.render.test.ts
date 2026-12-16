import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import type { ChecksView } from "@/lib/articles/approval-policy";

import { AutomaticChecks } from "./automatic-checks";

const finding = { status: "block" as const, label: "Other sellers", field: "Text", detail: "The text names another seller.", excerpt: "Rival Platters", nextStep: "Remove the name." };
const view = (over: Partial<ChecksView>): ChecksView => ({ verdict: "clear", stale: false, assessedAt: "2026-12-16T10:00:00.000Z", findings: [], missing: [], ...over });

/** "Passed" only for a clear verdict of this text, and findings can be accepted only when they are of this text. */
it.each([
  ["clear", view({}), { passed: true, changed: false, accept: false }],
  ["blocked", view({ verdict: "blocked", findings: [finding] }), { passed: false, changed: false, accept: true }],
  ["stale", view({ verdict: "blocked", stale: true, findings: [finding] }), { passed: false, changed: true, accept: false }],
  ["incomplete", view({ verdict: "review", missing: ["Prices"] }), { passed: false, changed: false, accept: false }],
])("%s", (_name, checks, expected) => {
  const html = renderToStaticMarkup(
    createElement(AutomaticChecks, {
      checks, open: true, disabled: false, checking: false, accept: false, reason: "", onAccept: vi.fn(), onReason: vi.fn(), onCheckAgain: vi.fn(),
    }),
  );
  expect({
    passed: html.includes("All automatic checks passed for this version"),
    changed: html.includes("The text changed after the checks"),
    accept: html.includes('type="checkbox"'),
  }).toEqual(expected);
  for (const item of checks.findings) expect(html).toContain(item.nextStep);
});
