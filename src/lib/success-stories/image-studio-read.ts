import "server-only";

import { and, desc, eq } from "drizzle-orm";
import { cache } from "react";

import { db, isDatabaseConfigured } from "@/lib/db";
import { caseStudies, caseStudyUpdates } from "@/lib/db/schema";
import { localePath, type Locale } from "@/lib/i18n/config";
import { CASE_STUDY_PATH } from "@/lib/marketing/case-study-image-studio";

import { imageStudioDefaults } from "./image-studio-defaults";
import { IMAGE_STUDIO_KEY, inLocale, type CaseStudySettings, type ImageStudioStory, type MonthlyUpdate } from "./image-studio-fields";

/**
 * Reads the editable parts of the Image Studio case study (image-studio-
 * fields.ts) for the public pages and the admin editor.
 *
 * No database (a build without one) or no table yet (before migration 0113
 * is applied) shows what the page showed in code (image-studio-defaults.ts);
 * any other database error is thrown, so a cached page keeps its last good
 * version rather than being rebuilt with stale numbers.
 */

/** True for Postgres's "relation/column does not exist", however the driver wraps it. */
function isMissingSchema(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } } | null;
  const code = e?.code ?? e?.cause?.code;
  return code === "42P01" || code === "42703";
}

function toUpdate(row: typeof caseStudyUpdates.$inferSelect): MonthlyUpdate {
  return {
    id: row.id,
    month: row.month,
    title: row.title ?? {},
    body: row.body ?? {},
    figures: row.figures ?? [],
    published: row.published,
    updatedAt: row.updatedAt,
  };
}

/** The figures, the card's note and the dates: the saved row, or the October defaults. */
export async function readImageStudioSettings(): Promise<CaseStudySettings> {
  if (!isDatabaseConfigured()) return imageStudioDefaults();
  try {
    const [row] = await db.select().from(caseStudies).where(eq(caseStudies.key, IMAGE_STUDIO_KEY)).limit(1);
    if (!row || row.figures.length === 0) return imageStudioDefaults();
    return { figures: row.figures, cardNote: row.cardNote ?? {}, updatedOn: row.updatedOn, nextUpdate: row.nextUpdate };
  } catch (error) {
    if (!isMissingSchema(error)) throw error;
    console.warn("[case-study] the case_studies table does not exist yet (migration 0113): showing the built-in figures");
    return imageStudioDefaults();
  }
}

/** The monthly updates, newest month first; drafts only when asked (the admin editor and preview). */
export async function readImageStudioUpdates({ drafts = false }: { drafts?: boolean } = {}): Promise<MonthlyUpdate[]> {
  if (!isDatabaseConfigured()) return [];
  try {
    const rows = await db
      .select()
      .from(caseStudyUpdates)
      .where(drafts ? eq(caseStudyUpdates.caseStudy, IMAGE_STUDIO_KEY) : and(eq(caseStudyUpdates.caseStudy, IMAGE_STUDIO_KEY), eq(caseStudyUpdates.published, true)))
      .orderBy(desc(caseStudyUpdates.month));
    return rows.map(toUpdate);
  } catch (error) {
    if (!isMissingSchema(error)) throw error;
    return [];
  }
}

/** The public page's data: published updates only. Once per request. */
export const readImageStudioStory = cache(async (): Promise<ImageStudioStory> => {
  const [settings, updates] = await Promise.all([readImageStudioSettings(), readImageStudioUpdates()]);
  return { settings, updates };
});

/** The homepage's Image Studio card, in one language (getImageStudioCard). */
export type ImageStudioCardData = {
  /** The figures ticked "on the homepage card", in their order: value as typed, the card label (or the page label) in `locale`. */
  figures: { value: string; label: string }[];
  /** "Published baseline, October 2026. Not a forecast or growth guarantee." in `locale`; empty when none is written. */
  note: string;
  /** The case study's address in `locale`: /success-stories/image-studio, /it/success-stories/image-studio... */
  href: string;
  /** YYYY-MM-DD: the page's last update. */
  updatedOn: string;
};

/**
 * FOR THE HOMEPAGE: the Image Studio card's figures and note, as edited in
 * Admin -> Success stories -> Image Studio, in the visitor's language (an
 * empty language shows English). Call it from a server component:
 *
 *   const card = await getImageStudioCard(locale);
 *   card.figures  // [{ value: "291", label: "Keywords researched" }, { value: "16", ... }, { value: "≈ 71", ... }]
 *   card.note     // "Published baseline, October 2026. Not a forecast or growth guarantee."
 *
 * Never throws for a missing table or database (the built-in October figures
 * instead). Saving in the admin refreshes every homepage (localePath(locale,
 * "/")), so a page that calls this needs no other revalidation.
 */
export async function getImageStudioCard(locale: Locale): Promise<ImageStudioCardData> {
  const settings = await readImageStudioSettings();
  return {
    figures: settings.figures
      .filter((figure) => figure.onCard)
      .map((figure) => ({ value: figure.value, label: inLocale(figure.cardLabel, locale) || inLocale(figure.label, locale) })),
    note: inLocale(settings.cardNote, locale),
    href: localePath(locale, CASE_STUDY_PATH),
    updatedOn: settings.updatedOn,
  };
}
