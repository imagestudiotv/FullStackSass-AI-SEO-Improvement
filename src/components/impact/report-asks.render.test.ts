import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { FEEDBACK_COPY } from "@/lib/feedback/copy";
import { LOCALES } from "@/lib/i18n/config";
import { IMPACT_COPY } from "@/lib/i18n/impact";
import { IMPACT_PAGES_COPY } from "@/lib/i18n/impact-pages";
import { SUGGEST_COPY } from "@/lib/i18n/impact-suggest";
import type { PublicReport } from "@/lib/impact/report";

vi.mock("next/image", () => ({ default: (props: { src: string; alt: string }) => createElement("img", { src: props.src, alt: props.alt }) }));
vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: ReactNode }) => createElement("a", { href }, children) }));
vi.mock("@/lib/impact/suggest-actions", () => ({ suggestPublicationAction: vi.fn() }));
vi.mock("@/lib/feedback/actions", () => ({ sendFeedback: vi.fn() }));

import { ImpactReport } from "./report";

/** The public report's two asks on the right of its tabs (Daniel, 23 Dec 2026). Made-up report. */
const live: PublicReport = { slug: "alpine", name: "Alpine", subtitle: null, preparedBy: "Alpine Bakery", reference: "RGI-1", coverUrl: null, topic: null, sample: false, date: "2026-12-19", rows: [], trend: [] };

const render = (report: PublicReport, locale: (typeof LOCALES)[number] = "en", asks = true) =>
  renderToStaticMarkup(
    createElement(ImpactReport, {
      report,
      copy: IMPACT_COPY[locale],
      words: IMPACT_PAGES_COPY[locale],
      locale,
      start: "overview",
      preview: false,
      asks: asks ? { words: SUGGEST_COPY[locale].report, feedback: FEEDBACK_COPY[locale] } : undefined,
    }),
  );

describe("the report's asks", () => {
  it("shows both buttons in the tab row, in every language", () => {
    for (const locale of LOCALES) {
      const html = render(live, locale);
      const tabs = html.slice(html.indexOf('class="tabs"'));
      expect(tabs).toContain('class="asks"');
      expect(tabs).toContain(SUGGEST_COPY[locale].report.suggest);
      expect(tabs).toContain(SUGGEST_COPY[locale].report.feedback);
    }
  });

  it("has no suggest button on a sample or a private preview, and nothing without asks", () => {
    for (const report of [{ ...live, sample: true }, { ...live, ownerOnly: true }] as PublicReport[]) {
      const html = render(report);
      expect(html).not.toContain(SUGGEST_COPY.en.report.suggest);
      expect(html).toContain(SUGGEST_COPY.en.report.feedback);
    }
    expect(render(live, "en", false)).not.toContain('class="asks"');
  });
});
