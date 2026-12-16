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

import { freeFindingIndexes } from "@/lib/audit/interactive/categories";
import { LOCALES } from "@/lib/i18n/config";

import { buildReportView, countedNumber, countLabel, localiseParams, TEASERS, unlockHref, type ReportView } from "./report-model";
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
    const locked = [...html.matchAll(/data-locked-count="(\d+)"/g)].reduce((sum, match) => sum + Number(match[1]), 0);
    expect(locked).toBe(report.findings.length - 5);
    expect(html).toContain(`data-locked-total="${locked}"`);
    expect((html.match(/data-finding=/g) ?? []).length).toBe(5);
    expect(html).toMatch(/<button[^>]*aria-label="Unlock: [A-Z]/);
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
  });

  it("says the speed was not measured instead of inventing a number", () => {
    expect(html).toContain('data-speed="unavailable"');
    expect(text(html)).toContain("Speed not measured");
    expect(text(html)).toContain("Not scored");
  });

  it("is laid out for a 390px screen first: one column, widening at sm and lg", () => {
    expect(html).toContain("grid gap-3 sm:grid-cols-2 lg:grid-cols-3");
    expect(html).toContain("flex flex-col items-center gap-6 lg:flex-row");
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
    expect(t).toContain("Velocidad sin medir");
    expect(t).not.toContain("Fix it with RepGet");
  });

  it("Romanian, with its plural forms", () => {
    const html = render({ kind: "anonymous" }, "ro");
    const t = text(html);
    expect(t).toContain("Scor pe zone");
    expect(t).toContain("Rezolvați cu RepGet");
    expect(t).toMatch(/Încă \d+ (problemă|probleme|de probleme) pe acest site/);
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

/** Every prop the server hands to the browser's components: what the page source (the RSC payload) holds besides the HTML. */
function payloadOf(viewer: AuditViewer, locale: Locale, report: InteractiveReport): string {
  const props: unknown[] = [];
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== "object" || !("props" in node)) return;
    const element = node as { type: unknown; props: Record<string, unknown> & { children?: unknown } };
    const { children, ...own } = element.props;
    props.push(own);
    walk(children);
  };
  walk(ReportBody({ report, viewer, locale, offer: OFFER }));
  return JSON.stringify(props);
}

describe("what the page source holds for someone without a plan", () => {
  const lockedOf = (report: InteractiveReport) => {
    const free = freeFindingIndexes(report.findings, 5);
    return report.findings.filter((_, index) => !free.has(index));
  };

  it("no locked finding: not its name, its text, its fix, its steps, its type or its page - in any language", () => {
    const report = makeReport();
    const locked = lockedOf(report);
    expect(locked.length).toBeGreaterThan(4);
    for (const locale of LOCALES) {
      const everything = buildReportView({ report, viewer: { kind: "paid", websiteId: null }, locale, freeLimit: 5 });
      const texts = everything.categories.flatMap((category) => category.findings).filter((finding) => locked.some((own) => own.type === finding.key));
      expect(texts).toHaveLength(locked.length);
      // What the visible findings say themselves ("Every page has a title now." follows more than one fix).
      const open = JSON.stringify(everything.categories.flatMap((category) => category.findings).filter((finding) => !texts.includes(finding)));
      let checked = 0;
      for (const viewer of [{ kind: "anonymous" }, { kind: "free", websiteId: null }] as AuditViewer[]) {
        const sources = [payloadOf(viewer, locale, report), render(viewer, locale, report)];
        for (const source of sources) {
          expect(source).not.toContain("very-secret-landing-page");
          for (const finding of texts) {
            // As the payload writes it (JSON) and as the HTML writes it.
            const forms = (value: string) => [JSON.stringify(value).slice(1, -1), value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;")];
            for (const secret of [finding.label, finding.detail, finding.fix, finding.check, ...finding.steps]) {
              if (!secret) continue;
              if (open.includes(JSON.stringify(secret).slice(1, -1))) continue;
              checked += 1;
              for (const form of forms(secret)) expect(source, `${locale} ${finding.key}: ${secret}`).not.toContain(form);
            }
            expect(source, finding.key).not.toContain(`"${finding.key}"`);
          }
        }
      }
      // Most of a locked finding's words are its own: the check above really looked.
      expect(checked).toBeGreaterThan(locked.length * 4 * 4);
    }
  });

  it("only what is meant to be told: severities, counts per part of the plan, and at most three counted facts", () => {
    const report = makeReport();
    const view = buildReportView({ report, viewer: { kind: "anonymous" }, locale: "en", freeLimit: 5 });
    const locked = lockedOf(report);
    for (const category of view.categories) for (const row of category.locked) expect(Object.keys(row).sort()).toEqual(["key", "severity"]);
    expect(Object.values(view.lockedPlan).reduce((sum, count) => sum + count, 0)).toBe(locked.length);
    expect(view.teasers.length).toBeGreaterThan(0);
    expect(view.teasers.length).toBeLessThanOrEqual(TEASERS);
    for (const teaser of view.teasers) expect(Object.keys(teaser).sort()).toEqual(["count", "label", "severity"]);
  });

  it("the teasers' numbers are the report's own", () => {
    const report = makeReport();
    const view = buildReportView({ report, viewer: { kind: "anonymous" }, locale: "en", freeLimit: 5 });
    const numbers = lockedOf(report).map(countedNumber);
    for (const teaser of view.teasers) expect(numbers).toContain(Number(teaser.count));
    // The biggest first.
    expect(view.teasers.map((teaser) => Number(teaser.count))).toEqual(view.teasers.map((teaser) => Number(teaser.count)).sort((a, b) => b - a));
    const pictures = report.findings.find((finding) => finding.type === "images_missing_alt")!;
    expect(countedNumber(pictures)).toBe(1);
    // Stored before the total was kept: the detail's own number, for one page only.
    expect(countedNumber({ ...pictures, total: undefined, detail: "14 of 20 images have no alt text, which hurts accessibility and image search." })).toBe(14);
    expect(countedNumber({ ...pictures, total: undefined, pageCount: 3 })).toBeNull();
    expect(view.teasers.every((teaser) => !/\{|\|/.test(teaser.label))).toBe(true);
  });

  it("a paid viewer has no teasers and nothing to unlock", () => {
    const view = buildReportView({ report: makeReport(), viewer: { kind: "paid", websiteId: null }, locale: "en", freeLimit: 5 });
    expect(view.teasers).toEqual([]);
    expect(view.unlock).toBeNull();
    expect(Object.values(view.lockedPlan)).toEqual([0, 0, 0, 0]);
  });
});

describe("each kind of account gets the right words and a way that really unlocks", () => {
  const view = (viewer: AuditViewer, locale: Locale = "en", trialDays = 3): ReportView => buildReportView({ report: makeReport(), viewer, locale, freeLimit: 5, trialDays });

  it("visitor: what a free account gives beside what the trial or a plan opens", () => {
    const { unlock } = view({ kind: "anonymous" });
    expect(unlock?.account?.points.join(" ")).toContain("This report as you see it now");
    expect(unlock?.account?.points.join(" ")).toContain("up to 10 pages");
    expect(unlock?.trial.points.join(" ")).toContain("Every finding in this report");
    expect(unlock?.trial.points.join(" ")).toContain("3 days free");
    expect(unlock?.body).toMatch(/^\d+ more findings about example\.com are ready\. The free trial or any paid plan/);
    expect(unlock?.trial.href).toBe(`/sign-up?next=${encodeURIComponent("/onboarding/website?domain=example.com")}`);
  });

  it("free account: told that its account shows the same, and sent to the plans", () => {
    const { unlock } = view({ kind: "free", websiteId: "w1", hasWebsite: true });
    expect(unlock?.account).toBeNull();
    expect(unlock?.body).toContain("Your free account shows the same findings as this page.");
    expect(unlock?.trial.href).toBe("/billing?site=w1#plan");
    expect(unlockHref({ kind: "free", websiteId: null, hasWebsite: true }, "example.com", "en")).toBe("/billing#plan");
    // Nothing to buy a plan for yet: the website first.
    expect(unlockHref({ kind: "free", websiteId: null, hasWebsite: false }, "example.com", "en")).toBe("/onboarding/website?next=1&domain=example.com");
  });

  it("no trial is offered to an account that has had one", () => {
    const used: AuditViewer = { kind: "free", websiteId: "w1", hasWebsite: true, trialUsed: true };
    expect(view(used).unlock?.trial.points).toHaveLength(2);
    expect(view(used).unlock?.body).not.toContain("trial");
    expect(view({ kind: "free", websiteId: "w1", hasWebsite: true }).unlock?.body).toContain("the free trial or a paid plan");
    // No trial on offer at all: none is mentioned either.
    expect(view({ kind: "free", websiteId: "w1" }, "en", 0).unlock).toMatchObject({ canTry: false });
    expect(text(render(used))).not.toContain("free trial and your first");
    expect(text(render(used))).not.toContain("You've seen the snapshot");
    const fresh = render({ kind: "free", websiteId: "w1", hasWebsite: true });
    expect(text(fresh)).toContain("You've seen the snapshot");
    expect(fresh).not.toContain('href="/sign-up');
  });

  it("no language promises the full report with a free account", () => {
    for (const locale of LOCALES) {
      const said = JSON.stringify(view({ kind: "anonymous" }, locale).unlock);
      expect(said, locale).not.toMatch(/See every finding, free|unlock the full report for|todos los hallazgos, gratis|tous les constats, gratuitement|tutti i problemi, gratis|Alle Ergebnisse sehen – kostenlos|toate problemele, gratuit/i);
      expect(said, locale).not.toMatch(/\{\w+\}/);
    }
  });
});

describe("the score now and after the first fixes", () => {
  it("draws two dials, the second labelled as an estimate, above the first", () => {
    const html = render({ kind: "anonymous" });
    expect(html).toContain('data-dials="2"');
    const estimate = Number(/aria-label="Estimated score: (\d+) out of 100/.exec(html)?.[1]);
    expect(estimate).toBeGreaterThan(makeReport().overall);
    expect(text(html)).toContain("after 5 fixes");
    expect(text(html)).toContain("It is not a promise about your place in Google.");
  });

  it("a report whose stored score today's rules do not give shows one dial", () => {
    const report = makeReport();
    report.overall = Math.max(0, report.overall - 7);
    const html = render({ kind: "anonymous" }, "en", report);
    expect(html).toContain('data-dials="1"');
    expect(html).not.toContain('data-dial="estimate"');
  });
});

describe("a report stored before 16 Dec", () => {
  /** As it lies in the database: JSON, without what was added since. */
  const old = (): InteractiveReport => {
    const report = JSON.parse(JSON.stringify(makeReport())) as InteractiveReport;
    delete report.home;
    delete report.speedDesktop;
    report.findings = report.findings.map((finding) => {
      const copy = { ...finding };
      delete copy.total;
      return copy;
    });
    return report;
  };

  it("opens for every viewer, without the previews it has no data for", () => {
    for (const viewer of [{ kind: "anonymous" }, { kind: "free", websiteId: null }, { kind: "paid", websiteId: null }] as AuditViewer[]) {
      const html = render(viewer, "en", old());
      expect(html).not.toContain("data-google");
      expect(html).not.toContain("data-share=");
      expect(html).not.toContain("#report-google");
      expect(html).toContain('data-dials="2"');
      expect(html).toContain('data-bucket="week"');
    }
  });

  it("with only the phone's speed, shows one column", () => {
    const report = old();
    report.speed = { available: true, performance: 71, lcpMs: 900, cls: 0.05, tbtMs: 120, inpMs: null, strategy: "mobile", fetchedAt: "2026-12-12T10:00:00Z" };
    const html = render({ kind: "paid", websiteId: null }, "en", report);
    expect(html).toContain('data-speed-column="phone"');
    expect(html).not.toContain('data-speed-column="computer"');
  });
});

describe("the parts added on 16 Dec", () => {
  it("shows phone and computer speed side by side", () => {
    const report = makeReport();
    report.speed = { available: true, performance: 41, lcpMs: 4900, cls: 0.05, tbtMs: 620, inpMs: null, strategy: "mobile", fetchedAt: "2026-12-12T10:00:00Z" };
    report.speedDesktop = { available: true, performance: 93, lcpMs: 1100, cls: 0.01, tbtMs: 40, inpMs: null, strategy: "desktop", fetchedAt: "2026-12-12T10:00:00Z" };
    const t = text(render({ kind: "anonymous" }, "en", report));
    expect(t).toMatch(/Phone[\s\S]*Computer[\s\S]*41\/100[\s\S]*93\/100[\s\S]*4\.9 s[\s\S]*1\.1 s/);
  });

  it("previews the homepage in Google and shared, from its own tags", () => {
    const html = render({ kind: "anonymous" });
    expect(html).toContain('data-google="computer"');
    expect(html).toContain('data-share="chat"');
    expect(text(html)).toContain("No picture is set (og:image)");
    expect(html.match(/role="tablist"/g)).toHaveLength(2);
  });

  it("gives every finding shown its steps and how to see that it worked", () => {
    const report = makeReport();
    const html = render({ kind: "paid", websiteId: null }, "en", report);
    expect(html.match(/How you will know it worked/g)).toHaveLength(report.findings.length);
    expect(html.match(/This is intentional/g)!.length).toBe(report.findings.length);
  });

  it("offers the PDF to everyone, and prints the report alone", () => {
    for (const viewer of [{ kind: "anonymous" }, { kind: "paid", websiteId: null }] as AuditViewer[]) {
      const html = render(viewer);
      expect(text(html)).toContain("Save as PDF");
      expect(html).toContain('media="print"');
    }
    // On paper a visitor's locked findings are a number.
    expect(text(render({ kind: "anonymous" }))).toMatch(/\d+ more findings are locked\./);
  });

  it("renders in every language without a placeholder left over", () => {
    for (const locale of LOCALES) {
      for (const viewer of [{ kind: "anonymous" }, { kind: "paid", websiteId: null }] as AuditViewer[]) {
        expect(text(render(viewer, locale)), locale).not.toMatch(/\{(count|name|score|max|days|domain|date|pages|freePages|area)\}/);
      }
    }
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
