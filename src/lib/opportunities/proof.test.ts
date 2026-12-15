import { describe, expect, it } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { pluralForm } from "@/lib/i18n/format";
import { IMPROVEMENT_PROOF_COPY, improvementProofCopy } from "@/lib/i18n/improvement-proof";

import { isDeepKind, type DeepKind } from "./deep/kinds";
import { CHECK_IDS, GOOD_SECONDS, PHONE_PROBLEMS, proofOf, proofText, type Proof } from "./proof";
import { OPPORTUNITY_KINDS, type OpportunityKind } from "./shared";

/** The proof of a problem (15 Dec): read from stored evidence, said in six languages. */

/** The basic kinds; a deeper check proves its own in its step's tests. */
type BasicKind = Exclude<OpportunityKind, DeepKind>;
const BASIC_KINDS = OPPORTUNITY_KINDS.filter((kind): kind is BasicKind => !isDeepKind(kind));

const EVIDENCE: Record<BasicKind, Record<string, unknown>> = {
  no_blog: { blogLink: false, posts: 0, blogPagesCrawled: 0 },
  stale_blog: { lastPostAt: "2026-03-12T00:00:00.000Z", daysSinceLastPost: 275, posts: 4 },
  no_contact: { contactForm: false, phoneLinks: 0, whatsapp: false, emailLinks: 0, contactPage: null },
  no_booking: { niche: "dentist", bookingTool: null },
  no_testimonials: { reviewsOnHomepage: false },
  no_faq: { faqSection: false, faqPage: false },
  single_language: { siteLanguage: "it", suggestedLanguage: "en" },
  mobile_issues: { problems: ["no_viewport", "tiny_text"], viewport: null },
  slow_mobile: { appearsInSeconds: 3.1, mainContentInSeconds: 6.4, cls: 0.1, blockingMs: 500 },
  broken_pages: { brokenPages: ["https://a.test/prices", "https://a.test/team"], statuses: { "https://a.test/prices": 404 }, count: 2 },
  missing_service_pages: { services: ["Implants", "Crowns"], servicesWithPage: ["Whitening"], offered: 3 },
  no_lead_capture: { newsletter: false, forms: 0 },
  no_cta: { decidedFrom: "screenshot" },
};

describe("proofOf", () => {
  it("has a proof for every kind, said in plain sentences in every language", () => {
    for (const kind of BASIC_KINDS) {
      const proof = proofOf(kind, EVIDENCE[kind]);
      expect(proof, kind).not.toBeNull();
      for (const locale of LOCALES) {
        const lines = proofText(proof as Proof, improvementProofCopy(locale), locale);
        expect(lines.length, `${kind} ${locale}`).toBeGreaterThan(0);
        for (const line of lines) expect(line, `${kind} ${locale}`).not.toMatch(/\{\w+\}|undefined|\|/);
      }
    }
  });

  it("shows the measured time beside Google's limit", () => {
    const proof = proofOf("slow_mobile", EVIDENCE.slow_mobile);
    expect(proof).toEqual({ type: "speed", seconds: 6.4, goodSeconds: GOOD_SECONDS });
    expect(proofText(proof!, improvementProofCopy("en"), "en")[0]).toBe("On a phone, the main part of your page appears after 6.4 seconds.");
    expect(proofText(proof!, improvementProofCopy("de"), "de")[0]).toContain("6,4 Sekunden");
  });

  it("claims no slowness it did not measure", () => {
    expect(proofOf("slow_mobile", { appearsInSeconds: 3.4, mainContentInSeconds: null })).toBeNull();
    expect(proofOf("slow_mobile", { mainContentInSeconds: 2.1 })).toBeNull();
  });

  it("names each broken page with the server's answer; an older row without answers still lists them", () => {
    const proof = proofOf("broken_pages", EVIDENCE.broken_pages);
    expect(proof).toEqual({ type: "pages", pages: [{ path: "/prices", status: 404 }, { path: "/team", status: null }], total: 2 });
    expect(proofText(proof!, improvementProofCopy("en"), "en")).toEqual(["/prices does not open (error 404)", "/team does not open"]);
    expect(proofOf("broken_pages", { brokenPages: ["https://a.test/x"], count: 12 })).toEqual({ type: "pages", pages: [{ path: "/x", status: null }], total: 12 });
  });

  it("shows readable paths, also for an odd or very long address", () => {
    const paths = (url: string) => (proofOf("broken_pages", { brokenPages: [url] }) as Extract<Proof, { type: "pages" }>).pages[0].path;
    expect(paths("https://a.test/pre%C8%9Buri")).toBe("/prețuri");
    expect(paths("https://a.test/%E0%A4%A")).toBe("/%E0%A4%A");
    expect(paths("not an address")).toBe("not an address");
    expect(paths(`https://a.test/${"x".repeat(300)}`).length).toBe(80);
  });

  it("lists services without a page, and those with one when the scan stored them", () => {
    expect(proofOf("missing_service_pages", EVIDENCE.missing_service_pages)).toEqual({ type: "services", missing: ["Implants", "Crowns"], have: ["Whitening"] });
    expect(proofOf("missing_service_pages", { services: ["Implants"], offered: 3 })).toEqual({ type: "services", missing: ["Implants"], have: [] });
  });

  it("says there is no email address only when none was found", () => {
    expect(proofOf("no_contact", { emailLinks: 0 })).toMatchObject({ checks: ["contact_form", "phone_link", "whatsapp", "email_link"] });
    expect(proofOf("no_contact", { emailLinks: 2 })).toMatchObject({ checks: ["contact_form", "phone_link", "whatsapp"] });
    expect(proofOf("no_contact", {})).toMatchObject({ checks: ["contact_form", "phone_link", "whatsapp"] });
    // The shared list is not changed by it.
    expect(proofOf("no_contact", { emailLinks: 2 })).toMatchObject({ checks: ["contact_form", "phone_link", "whatsapp"] });
  });

  it("never breaks over odd evidence", () => {
    const odd: unknown[] = [null, undefined, "text", 7, [], {}, { brokenPages: "x", services: { a: 1 }, problems: [1, null, "<script>"], lastPostAt: "never", daysSinceLastPost: "9", mainContentInSeconds: Infinity, statuses: "no", count: -4 }];
    for (const kind of OPPORTUNITY_KINDS) {
      for (const evidence of odd) {
        const proof = proofOf(kind, evidence);
        if (proof) expect(proofText(proof, improvementProofCopy("en"), "en").length, kind).toBeGreaterThan(0);
      }
    }
    for (const kind of ["slow_mobile", "broken_pages", "missing_service_pages", "stale_blog", "mobile_issues"] as const) expect(proofOf(kind, odd[6]), kind).toBeNull();
  });
});

describe("the words of the proof", () => {
  const strings = (value: unknown, path = ""): [string, string][] =>
    typeof value === "string" ? [[path, value]] : Object.entries(value as Record<string, unknown>).flatMap(([key, inner]) => strings(inner, path ? `${path}.${key}` : key));
  const placeholders = (text: string) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();
  const english = new Map(strings(IMPROVEMENT_PROOF_COPY.en));

  it.each(LOCALES)("%s has every key with the English placeholders", (locale) => {
    const theirs = new Map(strings(IMPROVEMENT_PROOF_COPY[locale]));
    expect([...theirs.keys()].sort()).toEqual([...english.keys()].sort());
    for (const [path, text] of english) {
      const translated = theirs.get(path) ?? "";
      expect(translated.trim(), `${locale} ${path}`).not.toBe("");
      expect(placeholders(translated), `${locale} ${path}`).toEqual(placeholders(text));
      // Every form of a plural carries them, not only one.
      for (const form of translated.split("|")) expect(placeholders(form), `${locale} ${path}`).toEqual(placeholders(text));
    }
    if (locale !== "en") expect(theirs.get("title")).not.toBe(english.get("title"));
  });

  it("covers every check and every phone problem, and speaks of no score", () => {
    for (const locale of LOCALES) {
      for (const id of CHECK_IDS) expect(IMPROVEMENT_PROOF_COPY[locale].checks[id], `${locale} ${id}`).toBeTruthy();
      for (const id of PHONE_PROBLEMS) expect(IMPROVEMENT_PROOF_COPY[locale].phone[id], `${locale} ${id}`).toBeTruthy();
    }
    expect(JSON.stringify(IMPROVEMENT_PROOF_COPY)).not.toMatch(/\b(audit|score|punteggio|puntuación|punctaj)\b/i);
    expect(JSON.stringify(IMPROVEMENT_PROOF_COPY.ro)).not.toMatch(/[şţŞŢ]/);
    expect(pluralForm(IMPROVEMENT_PROOF_COPY.ro.blogDays, 101)).toBe("{days} zile fără un articol nou");
    expect(pluralForm(IMPROVEMENT_PROOF_COPY.ro.blogDays, 275)).toBe("{days} de zile fără un articol nou");
  });
});
