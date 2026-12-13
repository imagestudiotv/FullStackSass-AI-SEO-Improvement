import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { SCAN_STEPS, type ScanEvent } from "@/lib/audit/interactive/types";
import { auditLandingCopy } from "@/lib/i18n/audit-landing";
import { LOCALES } from "@/lib/i18n/config";
import { DEC12_S7_EN, interactiveAuditCopy } from "@/lib/i18n/dec12-s7";

/**
 * The interactive audit's live scan (Dec 12 ticket): the steps are driven by
 * the scan's real events, and the screen speaks every language.
 */

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));

import { applyScanEvent, INITIAL_SCAN, InteractiveScan, scanPercent } from "./scan";

const run = (events: ScanEvent[]) => events.reduce(applyScanEvent, INITIAL_SCAN);

describe("scan progress from real events", () => {
  it("starts at nothing done", () => {
    expect(scanPercent(INITIAL_SCAN)).toBe(0);
    expect(Object.values(INITIAL_SCAN.steps).every((status) => status === "waiting")).toBe(true);
  });

  it("counts finished steps, and the pages read while reading", () => {
    const state = run([
      { type: "step", step: "homepage", status: "running" },
      { type: "step", step: "homepage", status: "done" },
      { type: "step", step: "pages", status: "running" },
      { type: "pages", crawled: 2, found: 9, max: 5 },
    ]);
    expect(state.steps.homepage).toBe("done");
    expect(state.steps.pages).toBe("running");
    expect(state.crawled).toBe(2);
    // (1 + 2/5) of 9 steps
    expect(scanPercent(state)).toBe(Math.round((1.4 / SCAN_STEPS.length) * 100));
  });

  it("ends with the report's id, or the error's kind", () => {
    const done = run([...SCAN_STEPS.map((step) => ({ type: "step", step, status: "done" }) as ScanEvent), { type: "done", reportId: "abc" }]);
    expect(scanPercent(done)).toBe(100);
    expect(done.reportId).toBe("abc");
    expect(run([{ type: "cached" }]).cached).toBe(true);
    expect(run([{ type: "error", kind: "unreachable", message: "x" }]).error).toBe("unreachable");
  });
});

describe("the scan screen", () => {
  const render = (locale: (typeof LOCALES)[number]) =>
    renderToStaticMarkup(
      createElement(InteractiveScan, {
        domain: "example.com",
        locale,
        copy: interactiveAuditCopy(locale).scan,
        form: auditLandingCopy(locale).form,
        formAction: "/audit",
        reportBase: "/audit/report",
      }),
    );

  it("lists every step, with an accessible progress bar, in English", () => {
    const html = render("en");
    for (const step of SCAN_STEPS) expect(html).toContain(`data-step="${step}"`);
    expect(html).toContain("Checking example.com");
    expect(html).toContain("Checking AI search readiness");
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="0"');
  });

  it("in French and Romanian", () => {
    expect(render("fr")).toContain("Analyse de example.com");
    expect(render("fr")).toContain("Vérification de votre présence locale");
    expect(render("ro")).toContain("Verificăm example.com");
  });
});

describe("the copy", () => {
  /** Every key of English exists, non-empty, in every language, and the finding templates keep their placeholders. */
  it("is complete in all six languages", () => {
    const walk = (en: unknown, other: unknown, path: string) => {
      if (typeof en === "string") {
        expect(typeof other, path).toBe("string");
        expect((other as string).trim().length, path).toBeGreaterThan(0);
        for (const token of en.match(/\{\w+\}/g) ?? []) {
          if (path.endsWith("lockedSummary")) continue; // Italian's singular says "Un altro" instead of the number.
          expect(other as string, `${path} ${token}`).toContain(token);
        }
        return;
      }
      if (Array.isArray(en)) {
        expect(Array.isArray(other), path).toBe(true);
        expect((other as unknown[]).length, path).toBe(en.length);
        en.forEach((value, index) => walk(value, (other as unknown[])[index], `${path}[${index}]`));
        return;
      }
      for (const [key, value] of Object.entries(en as Record<string, unknown>)) walk(value, (other as Record<string, unknown>)[key], `${path}.${key}`);
    };
    for (const locale of LOCALES) walk(DEC12_S7_EN, interactiveAuditCopy(locale), locale);
  });

  it("is really translated, not English copies", () => {
    for (const locale of LOCALES.filter((l) => l !== "en")) {
      const copy = interactiveAuditCopy(locale);
      expect(copy.report.fixCta, locale).not.toBe(DEC12_S7_EN.report.fixCta);
      expect(copy.findings.no_llms_txt.fix, locale).not.toBe(DEC12_S7_EN.findings.no_llms_txt.fix);
      expect(copy.scan.steps.local, locale).not.toBe(DEC12_S7_EN.scan.steps.local);
    }
  });
});
