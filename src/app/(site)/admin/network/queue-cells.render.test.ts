import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { QueueArticle } from "@/lib/admin/network";

import { QueueArticleCell, QueueArticleFacts, ReviewPills } from "./queue-cells";

/**
 * Partner Network review queue on a phone (live test, 2026-12-15): the
 * Website and Review columns are hidden there, so the article's own cell
 * carries the domain, "Nth article · N published · plan" and the review
 * pills, due/overdue first. Desktop shows them in their columns.
 */

const article = (overrides: Partial<QueueArticle> = {}): QueueArticle => ({
  id: "a1",
  title: "SEO Writing Tools Compared: Which One Fits a Small Team in 2027",
  websiteId: "w1",
  domain: "example-site.test",
  organizationName: "Example Org",
  language: "en",
  plannedFor: null,
  reviewStatus: "pending",
  approvedCurrent: false,
  placements: 0,
  connected: "plugin",
  firstArticle: true,
  researchHeld: true,
  sequenceLabel: "1st article · 0 published",
  planLabel: "Free",
  dueMarker: "overdue 41h",
  age: "2 days old",
  trial: null,
  waiting: null,
  ...overrides,
});

describe("the review queue's article cell", () => {
  it("shows the whole title on two lines at most, then the facts and pills under it on phones only", () => {
    const html = renderToStaticMarkup(createElement(QueueArticleCell, { article: article(), review: true }));
    // The full title, clamped to two lines (not cut by the column).
    expect(html).toMatch(/<a [^>]*class="line-clamp-2 [^"]*"[^>]*href="\/admin\/network\/a1"|<a [^>]*href="\/admin\/network\/a1"[^>]*class="line-clamp-2 /);
    expect(html).toContain(">SEO Writing Tools Compared: Which One Fits a Small Team in 2027</a>");
    // Phones only: domain, which article and the plan, and the review pills.
    expect(html).toMatch(/<span class="[^"]*md:hidden[^"]*">example-site\.test<\/span>/);
    expect(html).toMatch(/<span class="block text-xs text-muted-foreground md:hidden">1st article · 0 published · Free · 2 days old<\/span>/);
    expect(html).toMatch(/<div class="flex flex-wrap gap-1 mt-1\.5 md:hidden">/);
    for (const pill of ["overdue 41h", "Pending", "First article", "Check sources"]) expect(html).toContain(pill);
    // The due marker leads the pills.
    expect(html.indexOf("overdue 41h")).toBeLessThan(html.indexOf("Pending"));
  });

  it("carries the article's cost on phones, where the Cost column is hidden", () => {
    const html = renderToStaticMarkup(createElement(QueueArticleCell, { article: article(), review: true, cost: "$0.84" }));
    expect(html).toMatch(/<span class="[^"]*md:hidden[^"]*">Cost: \$0\.84<\/span>/);
  });

  it("in the approved list, carries the facts line, and a due marker only when there is one", () => {
    const approved = article({ reviewStatus: "approved", approvedCurrent: true, dueMarker: null, firstArticle: false, researchHeld: false, sequenceLabel: "3rd article · 2 published", planLabel: "Grow" });
    const html = renderToStaticMarkup(createElement(QueueArticleCell, { article: approved }));
    expect(html).toContain("3rd article · 2 published · Grow");
    expect(html).not.toContain("Pending");
    expect(html).not.toContain("overdue");

    const due = renderToStaticMarkup(createElement(QueueArticleCell, { article: { ...approved, dueMarker: "due in 2h" } }));
    expect(due).toMatch(/<span class="mt-1\.5 flex md:hidden">[\s\S]*due in 2h/);
  });

  it("keeps the desktop columns' facts and pills as they were", () => {
    expect(renderToStaticMarkup(createElement(QueueArticleFacts, { article: article() }))).toBe('<span class="block text-xs text-muted-foreground">1st article · 0 published · Free · 2 days old</span>');
    const pills = renderToStaticMarkup(createElement(ReviewPills, { article: article({ reviewStatus: "approved", firstArticle: false, researchHeld: false, dueMarker: null }) }));
    expect(pills).toMatch(/^<div class="flex flex-wrap gap-1">/);
    expect(pills).toContain("Changed since approval");
    expect(pills).not.toContain("Pending");
  });

  it("says why an article with automatic checks waits and what to do, and when the trial ends", () => {
    const waiting = { tone: "danger" as const, label: "2 serious findings, 1 to check", next: "Correct the text, or accept the findings with a reason." };
    const pills = renderToStaticMarkup(createElement(ReviewPills, { article: article({ waiting, trial: "trial ends in 20h" }) }));
    for (const words of ["overdue 41h", "trial ends in 20h", waiting.label, waiting.next, "First article"]) expect(pills).toContain(words);
    for (const replaced of ["Pending", "Check sources"]) expect(pills).not.toContain(replaced);

    const approved = renderToStaticMarkup(createElement(ReviewPills, { article: article({ waiting, reviewStatus: "approved", approvedCurrent: true }) }));
    expect(approved).not.toContain(waiting.next);
  });
});
