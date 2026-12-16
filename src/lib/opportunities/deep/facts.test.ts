import { describe, expect, it, vi } from "vitest";

/** How a deeper check's facts travel: from a rule, through the AI step's check, to the proof the customer reads. */

vi.mock("server-only", () => ({}));
vi.mock("./kinds", () => {
  const META: Record<string, object> = { checked_kind: { focus: "seo", picture: "none", minRows: 2 }, measured_kind: { focus: "seo", picture: "none" } };
  return { DEEP_KINDS: Object.keys(META), DEEP_META: META, isDeepKind: (kind: string) => kind in META, deepMeta: (kind: string) => META[kind] ?? null };
});

import { improvementProofCopy } from "@/lib/i18n/improvement-proof";

import { buildPitchPrompt, heldFinding, schemaFor, type PitchInput } from "../ai";
import type { Finding } from "../detect/rules";
import { factNote, proofOf, proofText } from "../proof";
import { factsEvidence, MAX_ROWS } from "./evidence";

const finding = (kind: string, confirm: boolean, count = 3) =>
  ({ kind, pageUrl: "https://a.test/", weight: 50, evidenceKey: kind, evidence: factsEvidence({ rows: Array.from({ length: count }, (_, i) => ({ text: `/page-${i + 1}`, mono: true })), confirm }) }) as unknown as Finding;

describe("factsEvidence", () => {
  it("keeps the strongest rows, cut to the screen's size, and says how many there are", () => {
    const evidence = factsEvidence({ rows: Array.from({ length: 12 }, () => ({ text: "x".repeat(300) })), confirm: false });
    expect(evidence.rows).toHaveLength(MAX_ROWS);
    expect(evidence.total).toBe(12);
    expect(evidence.rows[0].text).toHaveLength(140);
  });
});

describe("the AI step's check", () => {
  it("keeps only the rows it confirmed", () => {
    const held = heldFinding(finding("checked_kind", true), { checked_kind: [1, 3] });
    expect(held?.evidence).toMatchObject({ total: 2, rows: [{ text: "/page-1" }, { text: "/page-3" }] });
  });
  it("drops the finding when too few are left, or when the answer says nothing about it", () => {
    expect(heldFinding(finding("checked_kind", true), { checked_kind: [2] })).toBeNull();
    expect(heldFinding(finding("checked_kind", true), {})).toBeNull();
    expect(heldFinding(finding("checked_kind", true), undefined)).toBeNull();
  });
  it("takes a measured finding, and every basic one, as it is", () => {
    const measured = finding("measured_kind", false);
    expect(heldFinding(measured, undefined)).toBe(measured);
    const basic = finding("no_faq", true);
    expect(heldFinding(basic, undefined)).toBe(basic);
  });
  it("asks for the row numbers only where a check is needed", () => {
    const input = { locale: "en", website: { name: "A", url: "https://a.test", industry: null, description: null, country: null, services: [] }, homepage: { title: null, headings: [], text: "" }, brand: { primary: "#000000", accent: "#000000" }, findings: [finding("checked_kind", true), finding("measured_kind", false)], allowedKinds: [], screenshots: { desktop: null, mobile: null } } as unknown as PitchInput;
    const prompt = buildPitchPrompt(input);
    expect(prompt).toContain("CHECK checked_kind");
    expect(prompt).toContain('{"row":1,"text":"/page-1","mono":true}');
    expect(prompt).not.toContain("CHECK measured_kind");
    expect(schemaFor(["checked_kind"], { checked: ["checked_kind"] }).required).toContain("rows_that_hold");
    expect(schemaFor(["measured_kind"]).required).toEqual(["problems"]);
  });
});

describe("the proof", () => {
  const copy = { ...improvementProofCopy("de"), facts: { titles: {}, notes: { links: "{count} Link|{count} Links", plain: "Nur {words} Wörter" } } };
  it("reads stored facts field by field and leaves out what is not one", () => {
    const proof = proofOf("measured_kind" as never, { style: "google", total: 5, rows: [{ text: "Title", url: "https://a.test/x", note: "links", values: { count: 2, bad: {} } }, { text: "" }, null, 7] });
    expect(proof).toEqual({ type: "facts", kind: "measured_kind", style: "google", total: 5, rows: [{ text: "Title", url: "https://a.test/x", note: "links", values: { count: 2 } }] });
    expect(proofOf("measured_kind" as never, { rows: [] })).toBeNull();
  });
  it("writes the note in the customer's language, with its numbers and plural", () => {
    expect(factNote({ text: "/x", note: "links", values: { count: 1 } }, copy, "de")).toBe("1 Link");
    expect(factNote({ text: "/x", note: "plain", values: { words: 1200 } }, copy, "de")).toBe("Nur 1.200 Wörter");
    expect(factNote({ text: "/x", note: "unknown" }, copy, "de")).toBeNull();
    expect(proofText({ type: "facts", kind: "measured_kind", style: "list", total: 1, rows: [{ text: "/x", note: "links", values: { count: 2 } }] }, copy, "de")).toEqual(["/x: 2 Links"]);
  });
  it("says a broken link in one short line, with its page only when there are several (Daniel's email)", () => {
    const real = improvementProofCopy("en");
    const row = (text: string, page: string, note = "broken_link") => ({ text, note, values: { page, target: "/es/contact/" } });
    const lines = (...rows: ReturnType<typeof row>[]) => proofText(proofOf("measured_kind" as never, { rows })!, real, "en");
    expect(lines(row("Consultas de proyectos →", "/es/ia/"), row("publicidad", "/es/ia/", "broken_link_more"))).toEqual(["“Consultas de proyectos” leads to /es/contact/", "“publicidad” leads to /es/contact/"]);
    expect(lines(row("Contacto", "/es/ia/"), row("Contacto", "/es/"))).toEqual(["“Contacto” on /es/ia/ leads to /es/contact/", "“Contacto” on /es/ leads to /es/contact/"]);
    expect(factsEvidence({ rows: [{ text: "Project enquiries →" }, { text: "→" }, { text: "A → B" }], confirm: false }).rows.map((item) => item.text)).toEqual(["Project enquiries", "→", "A → B"]);
  });
});
