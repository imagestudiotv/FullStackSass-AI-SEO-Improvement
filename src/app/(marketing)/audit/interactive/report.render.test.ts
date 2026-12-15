import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { buildReport } from "@/lib/audit/interactive/build";
import { page } from "@/lib/audit/interactive/pages.fixture";
import type { AuditViewer, InteractiveReport } from "@/lib/audit/interactive/types";
import type { Locale } from "@/lib/i18n/config";

/**
 * The interactive audit report (Dec 12 ticket), rendered as each viewer gets
 * it. The point of the lock: a finding a visitor has not unlocked is NOT in
 * the HTML at all - its name, text and pages never leave the server.
 */

const state = vi.hoisted(() => ({ report: null as unknown }));
vi.mock("next/link", () => ({
  default: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) =>
    createElement("a", { href, className }, children),
}));
vi.mock("@/lib/audit/interactive/report-store", () => ({ loadReport: async (id: string) => ((state.report as InteractiveReport | null)?.id === id ? state.report : null) }));
vi.mock("@/lib/audit/interactive/viewer", () => ({ resolveAuditViewer: async () => ({ kind: "anonymous" }) }));
vi.mock("@/lib/billing", () => ({ startingOffer: async () => ({ price: "€29", trialDays: 3 }) }));

import { countLabel, localiseParams } from "./report-model";
import { ReportBody, reportMetadata } from "./report-page";

const ID = "Q2hlY2tlZEV4YW1wbGUxMg";
const SECRET = "https://example.com/very-secret-landing-page";

/** Many findings across the areas, so some are locked; one of them carries a marker page. */
function makeReport(): InteractiveReport {
  return buildReport({
    id: ID,
    domain: "example.com",
    pages: [
      page({ ogSiteName: null }),
      // Only locked findings point here (a second H1, an image without alt): the marker must never reach a visitor.
      page({
        finalUrl: SECRET,
        title: "A secret page title that is long enough",
        metaDescription: "A description of the secret page that is long enough to pass the checks for its length, written once.",
        h1Count: 2,
        images: [{ src: "/b.jpg", alt: null }],
      }),
      page({ finalUrl: "https://example.com/c", metaDescription: null, lang: null, canonical: null, wordCount: 120, headings: ["Welcome"] }),
    ],
    robotsTxt: "User-agent: GPTBot\nDisallow: /\n",
    llmsTxt: false,
    speed: { available: false },
    now: new Date("2026-12-12T10:00:00Z"),
  });
}

const OFFER = { price: "€29", trialDays: 3 };
const render = (viewer: AuditViewer, locale: Locale = "en", report = makeReport()) =>
  renderToStaticMarkup(createElement(ReportBody, { report, viewer, locale, offer: OFFER }));
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

describe("the report for an anonymous visitor", () => {
  const report = makeReport();
  const html = render({ kind: "anonymous" }, "en", report);

  it("shows the overall dial with a text alternative and six area cards", () => {
    expect(html).toContain(`aria-label="Overall score: ${report.overall} out of 100`);
    for (const area of ["technical", "onpage", "content", "speed", "ai", "local"]) expect(html).toContain(`data-category-card="${area}"`);
    expect(text(html)).toContain("AI search");
    expect(text(html)).toContain("Local");
  });

  it("shows the free findings in full and locks the rest as buttons", () => {
    const locked = (html.match(/data-locked="true"/g) ?? []).length;
    expect(locked).toBe(report.findings.length - 5);
    expect(html).toContain(`data-locked-total="${locked}"`);
    expect((html.match(/data-finding=/g) ?? []).length).toBe(5);
    expect(html).toMatch(/<button[^>]*aria-label="Unlock: Locked finding \(/);
  });

  it("leaves the locked findings out of the HTML entirely", () => {
    // The worst finding (blocked AI crawlers) is free; the marker page belongs only to locked ones.
    expect(text(html)).toContain("AI assistants are blocked");
    expect(html).not.toContain("very-secret-landing-page");
    expect(text(html)).not.toContain("More than one main heading");
    expect(text(html)).not.toContain("Page language not set");
  });

  it("sends every fix and unlock through sign-up with the website carried", () => {
    expect(html).toContain("Fix it with RepGet");
    expect(html).toContain(`href="/sign-up?next=${encodeURIComponent("/onboarding/website?domain=example.com")}"`);
    expect(html).not.toContain("Download PDF");
  });

  it("says the speed test is not available yet instead of inventing a number", () => {
    expect(html).toContain('data-speed="unavailable"');
    expect(text(html)).toContain("Speed test not available yet");
    expect(text(html)).toContain("Not scored");
  });

  it("is laid out for a 390px screen first: one column, widening at sm and lg", () => {
    expect(html).toContain("grid gap-3 sm:grid-cols-2 lg:grid-cols-3");
    expect(html).toContain("flex flex-col items-center gap-6 sm:flex-row");
    expect(html).not.toMatch(/style="[^"]*width:\s*\d{3,}px/);
  });

  it("ends with the classic offer, counting what is locked", () => {
    expect(text(html)).toContain("You've seen the snapshot");
  });
});

describe("the report for a signed-in account", () => {
  it("Free: the same lock, leading to the plans; fixes open the website's own pages", () => {
    const html = render({ kind: "free", websiteId: "11111111-1111-4111-8111-111111111111" });
    expect(html).toContain('data-locked="true"');
    expect(html).not.toContain("very-secret-landing-page");
    expect(html).toContain('href="/websites/11111111-1111-4111-8111-111111111111/ai-visibility"');
  });

  it("Free without that website: fixes go to the website improvements request", () => {
    const html = render({ kind: "free", websiteId: null });
    expect(html).toContain('href="/website-improvements"');
  });

  it("paid: every finding, nothing locked, the PDF, and no sales ending", () => {
    const report = makeReport();
    const html = render({ kind: "paid", websiteId: null }, "en", report);
    expect(html).not.toContain('data-locked="true"');
    expect((html.match(/data-finding=/g) ?? []).length).toBe(report.findings.length);
    expect(html).toContain("very-secret-landing-page");
    expect(text(html)).toContain("Download PDF");
    expect(html).toContain('media="print"');
    expect(text(html)).not.toContain("You've seen the snapshot");
  });
});

describe("in other languages", () => {
  it("Spanish", () => {
    const t = text(render({ kind: "anonymous" }, "es"));
    expect(t).toContain("Puntuación por área");
    expect(t).toContain("Búsqueda con IA");
    expect(t).toContain("Arreglarlo con RepGet");
    expect(t).toContain("Los asistentes de IA están bloqueados");
    expect(t).toContain("La prueba de velocidad aún no está disponible");
    expect(t).not.toContain("Fix it with RepGet");
  });

  it("Romanian, with its plural forms", () => {
    const html = render({ kind: "anonymous" }, "ro");
    const t = text(html);
    expect(t).toContain("Scor pe zone");
    expect(t).toContain("Rezolvați cu RepGet");
    expect(t).toMatch(/Încă \d+ probleme? (este|sunt) blocat/);
    expect(html).toContain('aria-label="Scor general:');
  });

  it("Spanish, Italian and Romanian speak formally, like the rest of the site (live test, 15 Dec)", () => {
    const es = text(render({ kind: "paid", websiteId: null }, "es"));
    expect(es).toContain("Quite del robots.txt");
    expect(es).not.toMatch(/\b(tu|tus|eres)\b/);
    const it = text(render({ kind: "paid", websiteId: null }, "it"));
    expect(it).toContain("Rimuova dal robots.txt");
    expect(it).toContain("Ricerca IA");
    expect(it).not.toMatch(/\b(tuo|tua|tuoi|tue)\b|\bAI\b/);
    const ro = text(render({ kind: "paid", websiteId: null }, "ro"));
    expect(ro).toContain("Eliminați din robots.txt");
    expect(ro).not.toMatch(/\b(tău|tale)\b/);
  });

  it("pluralises the area cards' counts in every language", () => {
    const report = makeReport();
    const ai = report.categories.find((category) => category.category === "ai")!;
    const en = text(render({ kind: "anonymous" }, "en", report));
    expect(en).toContain(`${ai.counts.critical} Critical`);
    expect(en).not.toMatch(/\b[02-9] (Warning|Suggestion)\b/);
    expect(text(render({ kind: "anonymous" }, "de", report))).not.toMatch(/\b[02-9] (Warnung|Vorschlag)\b/);
    expect(text(render({ kind: "anonymous" }, "es", report))).not.toMatch(/\b[02-9] (Aviso|Sugerencia)\b/);
  });

  it("German and Italian findings use the Website health page's words for classic rules", () => {
    expect(text(render({ kind: "paid", websiteId: null }, "de"))).toContain("KI-Assistenten sind blockiert");
    expect(text(render({ kind: "paid", websiteId: null }, "it"))).toContain("Gli assistenti IA sono bloccati");
  });
});

describe("the share page's metadata", () => {
  it("is never indexed and carries the report's own picture", async () => {
    state.report = makeReport();
    const meta = await reportMetadata("en", ID);
    expect(meta.robots).toMatchObject({ index: false, follow: false });
    expect(meta.alternates?.canonical).toBe(`/audit/report/${ID}`);
    expect(JSON.stringify(meta.openGraph)).toContain(`/api/audit/report/${ID}/og`);
    expect(String(meta.title)).toContain("example.com");
  });

  it("an unknown link is still noindex", async () => {
    state.report = null;
    const meta = await reportMetadata("fr", "AAAAAAAAAAAAAAAAAAAAAA");
    expect(meta.robots).toMatchObject({ index: false });
    expect(meta.title).toBeUndefined();
  });
});

describe("numbers and counts in the reader's language", () => {
  it("pluralises by the language's rules: French 0 and 1 are singular, Romanian has three forms", () => {
    expect(countLabel("{count} Warning|{count} Warnings", 1, "en")).toBe("1 Warning");
    expect(countLabel("{count} Warning|{count} Warnings", 2, "en")).toBe("2 Warnings");
    expect(countLabel("{count} Warning|{count} Warnings", 0, "en")).toBe("0 Warnings");
    expect(countLabel("{count} Suggestion|{count} Suggestions", 0, "fr")).toBe("0 Suggestion");
    expect(countLabel("{count} Vorschlag|{count} Vorschläge", 2, "de")).toBe("2 Vorschläge");
    const ro = "{count} Sugestie|{count} Sugestii|{count} de Sugestii";
    expect([1, 2, 20].map((count) => countLabel(ro, count, "ro"))).toEqual(["1 Sugestie", "2 Sugestii", "20 de Sugestii"]);
  });

  it("shows the checks' decimals with the reader's separator, and leaves names alone", () => {
    expect(localiseParams({ seconds: "0.9", cls: "0.12", ms: 1250, name: "1.5 Bar" }, "de")).toEqual({ seconds: "0,9", cls: "0,12", ms: "1.250", name: "1.5 Bar" });
    expect(localiseParams({ seconds: "0.9" }, "en")).toEqual({ seconds: "0.9" });
  });

  it("formats the speed test's values for the reader", () => {
    const report = makeReport();
    report.speed = { available: true, performance: 71, lcpMs: 900, cls: 0.05, tbtMs: 120, inpMs: null, strategy: "mobile", fetchedAt: "2026-12-12T10:00:00Z" };
    expect(text(render({ kind: "paid", websiteId: null }, "it", report))).toContain("0,9 s");
    expect(text(render({ kind: "paid", websiteId: null }, "en", report))).toContain("0.9 s");
  });
});

describe("the share page's languages", () => {
  it("declares the same report in every language, English as x-default", async () => {
    state.report = makeReport();
    const meta = await reportMetadata("ro", ID);
    expect(meta.alternates?.canonical).toBe(`/ro/audit/report/${ID}`);
    expect(meta.alternates?.languages).toEqual({
      en: `/audit/report/${ID}`,
      es: `/es/audit/report/${ID}`,
      fr: `/fr/audit/report/${ID}`,
      it: `/it/audit/report/${ID}`,
      de: `/de/audit/report/${ID}`,
      ro: `/ro/audit/report/${ID}`,
      "x-default": `/audit/report/${ID}`,
    });
  });
});
