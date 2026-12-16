import { eq } from "drizzle-orm";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { adminAuditLog, caseStudies, caseStudyUpdates } from "@/lib/db/schema";
import { CASE_STUDY_COPY, DEFAULT_REPORT } from "@/lib/marketing/case-study-image-studio";
import { createTestDb, type TestDb } from "@/test/db";

import { imageStudioDefaults } from "./image-studio-defaults";
import { cleanMonthlyUpdate, CaseStudyError, lastAllowedMonth, type CaseStudySettings, type MonthlyUpdateInput } from "./image-studio-fields";

/**
 * The Image Studio case study, editable in Admin (client, 2026-12-08: "I need
 * to be able to edit also image studio success story, I want to upload the
 * info after 1 month of using repget"): the migration seeds what the page
 * showed in code, only a verified listed administrator can change it, every
 * save is validated, the public page shows the published monthly updates
 * newest first, and the homepage can read the card's figures in any language.
 */

const state = vi.hoisted(() => ({ db: null as unknown, session: null as unknown, configured: true }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => state.configured,
}));
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => state.session }));
const cache = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => cache);

import {
  deleteImageStudioUpdate,
  getImageStudioStoryAdmin,
  saveImageStudioCopy,
  saveImageStudioReport,
  saveImageStudioSettings,
  saveImageStudioUpdate,
} from "@/lib/admin/image-studio-story";
import ImageStudioCaseStudyPage from "@/app/(marketing)/success-stories/image-studio/page";

import { readCopy } from "./image-studio-copy";
import { getImageStudioCard, readImageStudioCopy, readImageStudioReport, readImageStudioSettings, readImageStudioStory, readImageStudioUpdates } from "./image-studio-read";
import { cleanReport, readReport, type CaseStudyReportInput } from "./image-studio-report";

let test: TestDb;
const ADMIN = "admin@repget.test";
const adminSession = { user: { id: "admin_user", email: ADMIN, emailVerified: true }, session: { id: "s", activeOrganizationId: null } };

beforeAll(async () => {
  vi.stubEnv("ADMIN_EMAILS", ADMIN);
  test = await createTestDb();
  state.db = test.db;
});

let seeded: typeof caseStudies.$inferSelect;
beforeEach(async () => {
  state.session = adminSession;
  state.configured = true;
  cache.revalidatePath.mockReset();
  await test.db.delete(caseStudyUpdates);
  // Back to the migration's seed before every test.
  seeded ??= (await test.db.select().from(caseStudies).where(eq(caseStudies.key, "image-studio")))[0];
  await test.db.delete(caseStudies);
  await test.db.insert(caseStudies).values(seeded);
});

const update = (over: Partial<MonthlyUpdateInput> = {}): MonthlyUpdateInput => ({
  month: "2026-11",
  title: { en: "November: the first full month", it: "Novembre: il primo mese completo" },
  body: { en: "Clicks went up.\n\nPositions held.", it: "I clic sono saliti." },
  figures: [{ value: "412", label: { en: "clicks from Google in November" } }],
  published: true,
  ...over,
});

/** A report as the admin form sends it. */
const typed = (over: Partial<CaseStudyReportInput> = {}): CaseStudyReportInput => ({
  published: "2026-12-10",
  days: "28",
  clicks: "710",
  impressions: "60100",
  position: "13.9",
  auditScore: "96",
  ...over,
});
const savedReport = { published: "2026-12-10", days: 28, clicks: 710, impressions: 60100, position: 13.9, auditScore: 96 };

async function added(over: Partial<MonthlyUpdateInput> = {}) {
  const result = await saveImageStudioUpdate({ id: null, update: update(over) });
  if (!result.ok) throw new Error(result.error);
  return result.data;
}

describe("the migration's seed", () => {
  it("is exactly what the page showed in code, so nothing changes on the day it ships", async () => {
    const defaults = imageStudioDefaults();
    expect(seeded).toMatchObject({ key: "image-studio", figures: defaults.figures, cardNote: defaults.cardNote, updatedOn: "2026-10-15", nextUpdate: "2026-11-01" });
    expect(await readImageStudioSettings()).toEqual(defaults);
    // The six figures under the title, and the homepage mockup's three (291 / 16 / ≈71).
    expect(defaults.figures.map((figure) => figure.value)).toEqual(["291", "35", "16", "20", "≈ 71", "≈ 15"]);
    expect(defaults.figures[2].label.en).toBe("articles written in two weeks (2 live, 14 scheduled)");
    expect(defaults.figures[2].label.it).toBe("articoli scritti in due settimane (2 pubblicati, 14 in programma)");
  });

  it("is read as the defaults when the table is not there yet, or there is no database", async () => {
    const before = await createTestDb({ through: "0112_generation_run" });
    state.db = before.db;
    try {
      expect(await readImageStudioSettings()).toEqual(imageStudioDefaults());
      expect(await readImageStudioUpdates()).toEqual([]);
      expect(await readImageStudioCopy()).toEqual({});
    } finally {
      state.db = test.db;
    }
    // Before 0116 (the page text): the figures still come from the row.
    const before0116 = await createTestDb({ through: "0115_website_project_workspace" });
    state.db = before0116.db;
    try {
      expect((await readImageStudioSettings()).updatedOn).toBe("2026-10-15");
      expect(await readImageStudioCopy()).toEqual({});
    } finally {
      state.db = test.db;
    }
    state.configured = false;
    expect(await readImageStudioSettings()).toEqual(imageStudioDefaults());
    expect((await getImageStudioCard("en")).figures).toHaveLength(3);
  });
});

describe("the homepage card (getImageStudioCard)", () => {
  it("gives the ticked figures with the card's labels, and the note, in the visitor's language", async () => {
    expect(await getImageStudioCard("en")).toEqual({
      figures: [
        { value: "291", label: "Keywords researched" },
        { value: "16", label: "Articles written in two weeks" },
        { value: "≈ 71", label: "Weekly Google clicks at baseline" },
      ],
      note: "Published baseline, October 2026. Not a forecast or growth guarantee.",
      href: "/success-stories/image-studio",
      updatedOn: "2026-10-15",
    });
    const it = await getImageStudioCard("it");
    expect(it.figures[0]).toEqual({ value: "291", label: "Parole chiave analizzate" });
    expect(it.href).toBe("/it/success-stories/image-studio");
  });

  it("shows English where a language was left empty, and the page's label where no card label was written", async () => {
    const settings: CaseStudySettings = {
      figures: [
        { value: "412", label: { en: "clicks in November", ro: "clicuri în noiembrie" }, cardLabel: { en: "Clicks in November" }, onCard: true },
        { value: "40", label: { en: "articles live", de: "Artikel online" }, cardLabel: {}, onCard: true },
        { value: "9", label: { en: "not on the card" }, cardLabel: {}, onCard: false },
      ],
      cardNote: { en: "December 2026 reading." },
      updatedOn: "2026-12-01",
      nextUpdate: null,
    };
    expect(await saveImageStudioSettings(settings)).toMatchObject({ ok: true });
    expect(await getImageStudioCard("ro")).toMatchObject({
      figures: [
        { value: "412", label: "Clicks in November" },
        { value: "40", label: "articles live" },
      ],
      note: "December 2026 reading.",
      updatedOn: "2026-12-01",
    });
    expect((await getImageStudioCard("de")).figures[1].label).toBe("Artikel online");
  });
});

describe("the guard", () => {
  it.each([
    ["signed out", null],
    ["not on the list", { user: { id: "u", email: "someone@repget.test", emailVerified: true }, session: { id: "s" } }],
    ["listed but unverified", { user: { id: "u", email: ADMIN, emailVerified: false }, session: { id: "s" } }],
  ])("refuses every action %s, and writes nothing", async (_label, session) => {
    state.session = session;
    const refused = session === null ? "NEXT_REDIRECT" : "Not found";
    await expect(getImageStudioStoryAdmin()).rejects.toThrow(refused);
    await expect(saveImageStudioSettings({ ...imageStudioDefaults(), updatedOn: "2026-12-01", nextUpdate: null })).rejects.toThrow(refused);
    await expect(saveImageStudioUpdate({ id: null, update: update() })).rejects.toThrow(refused);
    await expect(deleteImageStudioUpdate("00000000-0000-4000-8000-000000000001")).rejects.toThrow(refused);
    await expect(saveImageStudioCopy({ en: { title: "Hacked" } })).rejects.toThrow(refused);
    await expect(saveImageStudioReport(typed())).rejects.toThrow(refused);
    expect((await test.db.select().from(caseStudies))[0].copy).toEqual({});
    expect(await test.db.select().from(caseStudyUpdates)).toEqual([]);
    expect((await test.db.select().from(caseStudies))[0].updatedOn).toBe("2026-10-15");
    expect(cache.revalidatePath).not.toHaveBeenCalled();
  });
});

describe("saving the figures", () => {
  it("stores them cleaned, records who did it, and refreshes the pages that show them in every language", async () => {
    const defaults = imageStudioDefaults();
    const sent = {
      ...defaults,
      figures: [
        { ...defaults.figures[0], value: "  412 ", label: { ...defaults.figures[0].label, fr: "  ", it: "  parole   chiave " } },
        // A row left completely empty is dropped.
        { value: "", label: { en: "", it: "" }, cardLabel: {}, onCard: false },
      ],
      updatedOn: "2026-12-01",
      nextUpdate: "2027-01-01",
    };
    const result = await saveImageStudioSettings(sent);
    expect(result).toMatchObject({ ok: true });
    const [row] = await test.db.select().from(caseStudies);
    expect(row.figures).toHaveLength(1);
    expect(row.figures[0].value).toBe("412");
    expect(row.figures[0].label.fr).toBeUndefined();
    expect(row.figures[0].label.it).toBe("parole chiave");
    expect(row).toMatchObject({ updatedOn: "2026-12-01", nextUpdate: "2027-01-01", updatedBy: ADMIN });
    const [audit] = await test.db.select().from(adminAuditLog).where(eq(adminAuditLog.action, "success_story.image_studio_saved"));
    expect(audit).toMatchObject({ actorEmail: ADMIN, targetType: "case_study", targetId: "image-studio" });
    const paths = cache.revalidatePath.mock.calls.map(([path]) => path);
    expect(paths).toEqual(
      expect.arrayContaining(["/success-stories/image-studio", "/it/success-stories/image-studio", "/ro/success-stories/image-studio", "/success-stories", "/de/success-stories", "/", "/es", "/about", "/fr/about"]),
    );
  });

  const figure = { value: "1", label: { en: "one" }, cardLabel: {}, onCard: false };
  it.each([
    ["no figure", { figures: [] }, /at least one/],
    ["7 figures", { figures: Array.from({ length: 7 }, () => figure) }, /Up to 6/],
    ["no English label", { figures: [{ ...figure, label: { it: "solo italiano" } }] }, /English text is required/],
    ["no value", { figures: [{ ...figure, value: "" }] }, /type the value/],
    ["a long value", { figures: [{ ...figure, value: "x".repeat(25) }] }, /under 24/],
    ["a long label", { figures: [{ ...figure, label: { en: "x".repeat(121) } }] }, /under 120/],
    ["4 on the card", { figures: Array.from({ length: 4 }, () => ({ ...figure, onCard: true })) }, /room for 3/],
    ["an impossible date", { updatedOn: "2026-02-30" }, /Updated on/],
    ["a next update before the update", { nextUpdate: "2026-10-01" }, /after the update date/],
    ["a long card note", { cardNote: { en: "x".repeat(201) } }, /under 200/],
  ] as [string, Partial<CaseStudySettings>, RegExp][])("refuses %s", async (_name, over, error) => {
    expect(await saveImageStudioSettings({ ...imageStudioDefaults(), ...over })).toEqual({ ok: false, error: expect.stringMatching(error) });
    expect((await test.db.select().from(caseStudies))[0]).toEqual(seeded);
  });

  it("refuses a form that is not one", async () => {
    expect(await saveImageStudioSettings(null as unknown as CaseStudySettings)).toMatchObject({ ok: false });
  });
});

describe("the monthly updates", () => {
  it("adds, edits and deletes them, one per month, newest first, drafts only for the admin", async () => {
    const november = await added();
    const december = await added({ month: "2026-12", title: { en: "December" }, body: { en: "Draft words." }, figures: [], published: false });
    // Same month twice.
    expect(await saveImageStudioUpdate({ id: null, update: update() })).toEqual({ ok: false, error: "There is already an update for 2026-11 - edit that one instead" });

    expect((await readImageStudioUpdates()).map((row) => row.month)).toEqual(["2026-11"]);
    expect((await readImageStudioUpdates({ drafts: true })).map((row) => row.month)).toEqual(["2026-12", "2026-11"]);
    expect((await getImageStudioStoryAdmin()).updates.map((row) => row.id)).toEqual([december.id, november.id]);
    expect(november).toMatchObject({ body: { en: "Clicks went up.\n\nPositions held.", it: "I clic sono saliti." }, figures: [{ value: "412", label: { en: "clicks from Google in November" } }] });

    // Publishing December by editing it.
    const saved = await saveImageStudioUpdate({ id: december.id, update: update({ month: "2026-12", title: { en: "December" }, body: { en: "Final words." }, published: true }) });
    expect(saved).toMatchObject({ ok: true, data: { id: december.id, published: true, body: { en: "Final words." } } });
    expect((await readImageStudioUpdates()).map((row) => row.month)).toEqual(["2026-12", "2026-11"]);

    expect(await deleteImageStudioUpdate(november.id)).toEqual({ ok: true, data: null });
    expect(await deleteImageStudioUpdate(november.id)).toEqual({ ok: false, error: "Monthly update not found" });
    expect((await readImageStudioUpdates()).map((row) => row.month)).toEqual(["2026-12"]);

    const actions = (await test.db.select({ action: adminAuditLog.action }).from(adminAuditLog)).map((row) => row.action);
    expect(actions).toEqual(expect.arrayContaining(["success_story.update_created", "success_story.update_saved", "success_story.update_deleted"]));
    expect(cache.revalidatePath.mock.calls.map(([path]) => path)).toEqual(expect.arrayContaining(["/fr/success-stories/image-studio", "/admin/success-stories/image-studio"]));
  });

  it("refuses an id that is not an update's", async () => {
    expect(await saveImageStudioUpdate({ id: "not-a-uuid", update: update() })).toEqual({ ok: false, error: "Monthly update not found" });
    expect(await saveImageStudioUpdate({ id: "00000000-0000-4000-8000-000000000001", update: update() })).toEqual({ ok: false, error: "Monthly update not found" });
    expect(await deleteImageStudioUpdate("nope")).toEqual({ ok: false, error: "Monthly update not found" });
  });

  it("creates the settings row first when it is missing, keeping the October figures", async () => {
    await test.db.delete(caseStudies);
    await added();
    expect(await readImageStudioSettings()).toEqual(imageStudioDefaults());
  });

  it.each([
    ["month 13", { month: "2026-13" }, /choose the month/],
    ["a month before RepGet", { month: "2026-09" }, /October 2026/],
    ["no English title", { title: { it: "solo italiano" } }, /Title: the English text is required/],
    ["a blank English text", { body: { en: "  " } }, /Text: the English text is required/],
    ["a text over 5000 characters", { body: { en: "x".repeat(5001) } }, /under 5000/],
    ["7 figures", { figures: Array.from({ length: 7 }, () => ({ value: "1", label: { en: "one" } })) }, /Up to 6 figures/],
    ["a figure without a label", { figures: [{ value: "1", label: {} }] }, /Figure 1 label/],
  ] as [string, Partial<MonthlyUpdateInput>, RegExp][])("refuses %s", async (_name, over, error) => {
    expect(await saveImageStudioUpdate({ id: null, update: update(over) })).toEqual({ ok: false, error: expect.stringMatching(error) });
    expect(await test.db.select().from(caseStudyUpdates)).toEqual([]);
  });

  it("allows a month ahead at most, and keeps paragraphs but not extra blank lines", () => {
    const now = new Date("2026-12-08T10:00:00Z");
    expect(lastAllowedMonth(now)).toBe("2027-01");
    expect(cleanMonthlyUpdate(update({ month: "2027-01" }), now).month).toBe("2027-01");
    expect(() => cleanMonthlyUpdate(update({ month: "2027-02" }), now)).toThrow(CaseStudyError);
    expect(cleanMonthlyUpdate(update({ body: { en: "One.\r\n\r\n\r\n\r\nTwo.\u0007" } }), now).body.en).toBe("One.\n\nTwo.");
  });
});

describe("the public page, from the database", () => {
  it("shows the saved figures and dates, and the published updates newest first in the visitor's language", async () => {
    await added();
    await added({ month: "2026-12", title: { en: "December, a draft" }, body: { en: "Not yet." }, figures: [], published: false });
    await saveImageStudioSettings({ ...imageStudioDefaults(), figures: [{ value: "412", label: { en: "clicks in November" }, cardLabel: {}, onCard: true }], updatedOn: "2026-12-15", nextUpdate: "2027-01-01" });

    const html = renderToStaticMarkup(await ImageStudioCaseStudyPage());
    expect(html).toContain("Updated 15 December 2026 · next update 1 January 2027");
    expect(html).toContain(">412<");
    expect(html).toContain(">clicks in November<");
    expect(html).toContain("November: the first full month");
    expect(html).not.toContain("December, a draft");
    expect(html).toMatch(/"dateModified":"2026-12-15"/);

    // The same data, read once for the localised pages.
    const story = await readImageStudioStory();
    expect(story.updates.map((row) => row.month)).toEqual(["2026-11"]);
  });
});

describe("the page text (Daniel, 2026-12-11: the full edit)", () => {
  it("keeps only the changes, audits them, and the page and its card show them", async () => {
    const result = await saveImageStudioCopy({
      en: { title: "Image Studio, two months in", lede: "", faq: [{ q: "Is it real?", a: "Yes, every number." }] },
      it: { ctaTitle: "Provalo anche tu" },
    });
    expect(result).toEqual({
      ok: true,
      data: { en: { title: "Image Studio, two months in", faq: [{ q: "Is it real?", a: "Yes, every number." }] }, it: { ctaTitle: "Provalo anche tu" } },
    });
    expect((await test.db.select().from(caseStudies))[0].copy).toEqual(result.ok ? result.data : null);
    const [audit] = await test.db.select().from(adminAuditLog).where(eq(adminAuditLog.action, "success_story.image_studio_text_saved"));
    expect(audit).toMatchObject({ actorEmail: ADMIN, targetId: "image-studio" });
    expect(cache.revalidatePath).toHaveBeenCalledWith("/it/success-stories/image-studio");

    const html = renderToStaticMarkup(await ImageStudioCaseStudyPage());
    expect(html).toContain("Image Studio, two months in");
    expect(html).toContain("Is it real?");
    expect(html).not.toContain("Provalo anche tu");

    // Saving the original text again clears it.
    expect(await saveImageStudioCopy({ en: { title: CASE_STUDY_COPY.en.title }, it: {} })).toEqual({ ok: true, data: {} });
    expect(renderToStaticMarkup(await ImageStudioCaseStudyPage())).not.toContain("two months in");
  });

  it("refuses a marker the field cannot fill, and saves nothing", async () => {
    const result = await saveImageStudioCopy({ en: { title: "Since {date}" } });
    expect(result.ok).toBe(false);
    expect((await test.db.select().from(caseStudies))[0].copy).toEqual({});
  });
});

describe("the search report", () => {
  it("is the one written in code until one is saved, then the saved one, recorded and on the page at once", async () => {
    expect(await readImageStudioReport()).toEqual(DEFAULT_REPORT);
    expect((await getImageStudioStoryAdmin()).report).toEqual(DEFAULT_REPORT);

    expect(await saveImageStudioReport(typed())).toEqual({ ok: true, data: savedReport });
    expect(await readImageStudioReport()).toEqual(savedReport);
    expect((await readImageStudioStory()).report).toEqual(savedReport);
    const [audit] = await test.db.select().from(adminAuditLog).where(eq(adminAuditLog.action, "success_story.image_studio_report_saved"));
    expect(audit).toMatchObject({ actorEmail: ADMIN, targetType: "case_study", targetId: "image-studio", detail: { before: DEFAULT_REPORT, after: savedReport } });
    expect(cache.revalidatePath.mock.calls.map(([path]) => path)).toEqual(expect.arrayContaining(["/success-stories/image-studio", "/ro/success-stories/image-studio", "/admin/success-stories/image-studio"]));

    const html = renderToStaticMarkup(await ImageStudioCaseStudyPage());
    expect(html).toContain(">710<");
    expect(html).toContain(">2.50×<");
    expect(html).toContain(">96/100<");
    expect(html).not.toContain(">665<");
  });

  it("and the page text never wipe each other, and text code that knows no report ignores it", async () => {
    await saveImageStudioCopy({ it: { ctaTitle: "Provalo anche tu" } });
    await saveImageStudioReport(typed());
    expect(await readImageStudioCopy()).toEqual({ it: { ctaTitle: "Provalo anche tu" } });

    await saveImageStudioCopy({ en: { title: "Image Studio, two months in" } });
    expect(await readImageStudioReport()).toEqual(savedReport);
    expect(await readImageStudioCopy()).toEqual({ en: { title: "Image Studio, two months in" } });
    const [{ copy }] = await test.db.select({ copy: caseStudies.copy }).from(caseStudies);
    expect(copy).toEqual({ en: { title: "Image Studio, two months in" }, report: savedReport });
    expect(readCopy(copy)).toEqual({ en: { title: "Image Studio, two months in" } });

    // All text back to the original, and the figures saved: the report stays.
    await saveImageStudioCopy({});
    await saveImageStudioSettings({ ...imageStudioDefaults(), updatedOn: "2026-12-11", nextUpdate: null });
    expect(await readImageStudioReport()).toEqual(savedReport);
  });

  it("creates the settings row first when it is missing", async () => {
    await test.db.delete(caseStudies);
    expect(await saveImageStudioReport(typed())).toMatchObject({ ok: true });
    expect(await readImageStudioSettings()).toEqual(imageStudioDefaults());
    expect(await readImageStudioReport()).toEqual(savedReport);
  });

  it.each([
    ["no clicks", { clicks: "" }, /Clicks: type the number/],
    ["zero clicks", { clicks: "0" }, /Clicks: a number from 1/],
    ["a negative number", { clicks: "-5" }, /Clicks: a whole number/],
    ["a shortened number", { impressions: "56.8K" }, /Impressions: a whole number/],
    ["an exponent", { impressions: "1e5" }, /Impressions: a whole number/],
    ["more clicks than impressions", { clicks: "900", impressions: "800" }, /more clicks than impressions/],
    ["a position under 1", { position: "0.4" }, /Average position: a number from 1 to 100/],
    ["two decimals", { position: "14.42" }, /one decimal/],
    ["a week", { days: "7" }, /Days: a number from 20 to 100/],
    ["an audit score over 100", { auditScore: "101" }, /Audit score: a number from 0 to 100/],
    ["no date", { published: "" }, /Report date: choose a date/],
    ["an impossible date", { published: "2026-11-31" }, /Report date: choose a date/],
    ["a date before RepGet", { published: "2026-09-30" }, /1 October 2026/],
    ["a date in the future", { published: "2099-01-01" }, /today or an earlier day/],
  ] as [string, Partial<CaseStudyReportInput>, RegExp][])("refuses %s, and saves nothing", async (_name, over, error) => {
    expect(await saveImageStudioReport(typed(over))).toEqual({ ok: false, error: expect.stringMatching(error) });
    expect((await test.db.select().from(caseStudies))[0]).toEqual(seeded);
  });

  it("refuses a form that is not one, and reads a damaged saved report as the one written in code", async () => {
    expect(await saveImageStudioReport(null as unknown as CaseStudyReportInput)).toMatchObject({ ok: false });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const report of [null, "665", {}, { ...savedReport, clicks: "many" }, { ...savedReport, position: undefined }]) expect(readReport({ report })).toEqual(DEFAULT_REPORT);
    warn.mockRestore();
    expect(readReport({ en: { title: "Text only" } })).toEqual(DEFAULT_REPORT);
    // Numbers as stored are read back as they are; tomorrow's date is fine, the day after is not.
    const now = new Date("2026-12-09T22:00:00Z");
    expect(cleanReport(savedReport, now)).toEqual(savedReport);
    expect(() => cleanReport({ ...savedReport, published: "2026-12-11" }, now)).toThrow(CaseStudyError);
  });
});
