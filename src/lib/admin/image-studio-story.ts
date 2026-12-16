"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { isUniqueViolation } from "@/lib/blog/post-fields";
import { db } from "@/lib/db";
import { caseStudies, caseStudyUpdates } from "@/lib/db/schema";
import { LOCALES, localePath } from "@/lib/i18n/config";
import { CASE_STUDY_COPY, CASE_STUDY_PATH, type CaseStudyReportNumbers } from "@/lib/marketing/case-study-image-studio";
import { cleanCopy, readCopy, type CaseStudyCopyChanges } from "@/lib/success-stories/image-studio-copy";
import {
  CaseStudyError,
  cleanMonthlyUpdate,
  cleanSettings,
  IMAGE_STUDIO_KEY,
  type CaseStudySettings,
  type MonthlyUpdate,
  type MonthlyUpdateInput,
} from "@/lib/success-stories/image-studio-fields";
import { readImageStudioCopy, readImageStudioReport, readImageStudioSettings, readImageStudioUpdates } from "@/lib/success-stories/image-studio-read";
import { cleanReport, readReport, type CaseStudyReportInput, type StoredCaseStudyCopy } from "@/lib/success-stories/image-studio-report";
import { imageStudioDefaults } from "@/lib/success-stories/image-studio-defaults";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Admin -> Success stories -> Image Studio (client, 2026-12-08: "I need to be
 * able to edit also image studio success story, I want to upload the info
 * after 1 month of using repget"). The owner updates it himself, monthly, in
 * every language (no machine translation; an empty language shows English):
 * the headline figures and the homepage card's note and figures, the latest
 * search report's numbers, the page's dates, and the monthly updates. Every change is checked on the server
 * (requireAdmin, then lib/success-stories/image-studio-fields.ts) and
 * recorded in the admin audit log; the pages that show it are refreshed at
 * once.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOT_FOUND = "Monthly update not found";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** The pages that show the case study's figures or updates, in every language, and the editor. */
function refresh() {
  for (const locale of LOCALES) {
    revalidatePath(localePath(locale, CASE_STUDY_PATH));
    revalidatePath(localePath(locale, "/success-stories"));
    // The homepage's Image Studio card (getImageStudioCard).
    revalidatePath(localePath(locale, "/"));
    // The About page's two figures.
    revalidatePath(localePath(locale, "/about"));
  }
  revalidatePath("/admin/success-stories");
  revalidatePath("/admin/success-stories/image-studio");
}

export type ImageStudioStoryAdmin = { settings: CaseStudySettings; updates: MonthlyUpdate[]; copy: CaseStudyCopyChanges; report: CaseStudyReportNumbers };

/** The editor's data: the settings (or the October defaults) and every update, drafts included, newest first. */
export async function getImageStudioStoryAdmin(): Promise<ImageStudioStoryAdmin> {
  await requireAdmin();
  const [settings, updates, copy, report] = await Promise.all([
    readImageStudioSettings(),
    readImageStudioUpdates({ drafts: true }),
    readImageStudioCopy(),
    readImageStudioReport(),
  ]);
  return { settings, updates, copy, report };
}

/** Saves the headline figures, the homepage card's note and the page's dates. */
export async function saveImageStudioSettings(input: CaseStudySettings): Promise<ActionResult<CaseStudySettings>> {
  const admin = await requireAdmin();
  let settings: CaseStudySettings;
  try {
    settings = cleanSettings(input);
  } catch (error) {
    if (error instanceof CaseStudyError) return { ok: false, error: error.message };
    throw error;
  }
  const before = await readImageStudioSettings();
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .insert(caseStudies)
      .values({ key: IMAGE_STUDIO_KEY, ...settings, updatedBy: admin.email, updatedAt: now })
      .onConflictDoUpdate({ target: caseStudies.key, set: { ...settings, updatedBy: admin.email, updatedAt: now } });
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "success_story.image_studio_saved",
        targetType: "case_study",
        targetId: IMAGE_STUDIO_KEY,
        summary: `Saved Image Studio's figures: ${settings.figures.map((figure) => figure.value).join(" / ")}, updated ${settings.updatedOn}`,
        detail: { before, after: settings },
      },
      tx,
    );
  });
  refresh();
  return { ok: true, data: settings };
}

/**
 * Saves the page text (Daniel, 2026-12-11: "the full edit, replacing text and
 * everything is present on that page"), every language at once: only what
 * differs from the text written in code is kept (image-studio-copy.ts).
 */
export async function saveImageStudioCopy(input: CaseStudyCopyChanges): Promise<ActionResult<CaseStudyCopyChanges>> {
  const admin = await requireAdmin();
  let copy: CaseStudyCopyChanges;
  try {
    copy = cleanCopy(input, CASE_STUDY_COPY);
  } catch (error) {
    if (error instanceof CaseStudyError) return { ok: false, error: error.message };
    throw error;
  }
  const changed = Object.values(copy).reduce((sum, entry) => sum + Object.keys(entry ?? {}).length, 0);
  const now = new Date();
  await db.transaction(async (tx) => {
    const stored = await lockStoredCopy(tx, admin.email);
    // The search report lives in the same column: it stays as it is.
    const next: StoredCaseStudyCopy = stored.report === undefined ? copy : { ...copy, report: stored.report };
    await tx.update(caseStudies).set({ copy: next, updatedBy: admin.email, updatedAt: now }).where(eq(caseStudies.key, IMAGE_STUDIO_KEY));
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "success_story.image_studio_text_saved",
        targetType: "case_study",
        targetId: IMAGE_STUDIO_KEY,
        summary: `Saved Image Studio's page text: ${changed} field${changed === 1 ? "" : "s"} changed from the original`,
        detail: { before: readCopy(stored), after: copy },
      },
      tx,
    );
  });
  refresh();
  return { ok: true, data: copy };
}

/**
 * Saves the latest search report's numbers and the audit score (image-studio-
 * report.ts): the page works out every percentage, bar and sentence from them.
 */
export async function saveImageStudioReport(input: CaseStudyReportInput): Promise<ActionResult<CaseStudyReportNumbers>> {
  const admin = await requireAdmin();
  let report: CaseStudyReportNumbers;
  try {
    report = cleanReport(input);
  } catch (error) {
    if (error instanceof CaseStudyError) return { ok: false, error: error.message };
    throw error;
  }
  const now = new Date();
  await db.transaction(async (tx) => {
    const stored = await lockStoredCopy(tx, admin.email);
    // Beside the page text, which stays as it is.
    const next: StoredCaseStudyCopy = { ...stored, report };
    await tx.update(caseStudies).set({ copy: next, updatedBy: admin.email, updatedAt: now }).where(eq(caseStudies.key, IMAGE_STUDIO_KEY));
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "success_story.image_studio_report_saved",
        targetType: "case_study",
        targetId: IMAGE_STUDIO_KEY,
        summary: `Saved Image Studio's search report of ${report.published}: ${report.clicks} clicks, ${report.impressions} impressions, position ${report.position}, ${report.days} days, audit score ${report.auditScore}`,
        detail: { before: readReport(stored), after: report },
      },
      tx,
    );
  });
  refresh();
  return { ok: true, data: report };
}

/** case_studies.copy as stored, locked until the transaction ends: two saves at once cannot drop each other's part. */
async function lockStoredCopy(tx: Tx, email: string): Promise<StoredCaseStudyCopy> {
  await ensureCaseStudy(tx, email);
  const [row] = await tx.select({ copy: caseStudies.copy }).from(caseStudies).where(eq(caseStudies.key, IMAGE_STUDIO_KEY)).for("update");
  return (row?.copy ?? {}) as StoredCaseStudyCopy;
}

/**
 * The settings row the updates hang on, created with the October figures when
 * it is not there yet (migration 0113 seeds it; this covers a deleted row).
 * Inside the transaction only: no read through `db` here.
 */
async function ensureCaseStudy(tx: Tx, email: string) {
  const [row] = await tx.select({ key: caseStudies.key }).from(caseStudies).where(eq(caseStudies.key, IMAGE_STUDIO_KEY)).limit(1);
  if (row) return;
  const settings = imageStudioDefaults();
  await tx.insert(caseStudies).values({ key: IMAGE_STUDIO_KEY, ...settings, updatedBy: email }).onConflictDoNothing();
}

/** Adds a monthly update (id null) or saves one. One update per month. */
export async function saveImageStudioUpdate(input: { id: string | null; update: MonthlyUpdateInput }): Promise<ActionResult<MonthlyUpdate>> {
  const admin = await requireAdmin();
  if (input?.id !== null && !UUID.test(String(input?.id))) return { ok: false, error: NOT_FOUND };
  let update: MonthlyUpdateInput;
  try {
    update = cleanMonthlyUpdate(input.update);
  } catch (error) {
    if (error instanceof CaseStudyError) return { ok: false, error: error.message };
    throw error;
  }

  try {
    const row = await db.transaction(async (tx) => {
      const now = new Date();
      if (input.id === null) {
        await ensureCaseStudy(tx, admin.email);
        const [created] = await tx
          .insert(caseStudyUpdates)
          .values({ caseStudy: IMAGE_STUDIO_KEY, ...update, createdBy: admin.email, updatedBy: admin.email, createdAt: now, updatedAt: now })
          .returning();
        await recordAdminAction(
          {
            actorEmail: admin.email,
            action: "success_story.update_created",
            targetType: "case_study_update",
            targetId: created.id,
            summary: `Added Image Studio's ${update.month} update "${update.title.en}"${update.published ? " (published)" : " (draft)"}`,
            detail: { month: update.month, published: update.published },
          },
          tx,
        );
        return created;
      }
      const [current] = await tx
        .select()
        .from(caseStudyUpdates)
        .where(and(eq(caseStudyUpdates.id, input.id), eq(caseStudyUpdates.caseStudy, IMAGE_STUDIO_KEY)))
        .for("update");
      if (!current) throw new CaseStudyError(NOT_FOUND);
      const [saved] = await tx
        .update(caseStudyUpdates)
        .set({ ...update, updatedBy: admin.email, updatedAt: now })
        .where(eq(caseStudyUpdates.id, current.id))
        .returning();
      await recordAdminAction(
        {
          actorEmail: admin.email,
          action: "success_story.update_saved",
          targetType: "case_study_update",
          targetId: current.id,
          summary: `Saved Image Studio's ${update.month} update "${update.title.en}"${update.published ? " (published)" : " (draft)"}`,
          detail: { month: update.month, published: update.published, wasPublished: current.published, ...(current.month !== update.month ? { previousMonth: current.month } : {}) },
        },
        tx,
      );
      return saved;
    });
    refresh();
    return {
      ok: true,
      data: { id: row.id, month: row.month, title: row.title, body: row.body, figures: row.figures, published: row.published, updatedAt: row.updatedAt },
    };
  } catch (error) {
    if (error instanceof CaseStudyError) return { ok: false, error: error.message };
    if (isUniqueViolation(error)) return { ok: false, error: `There is already an update for ${update.month} - edit that one instead` };
    throw error;
  }
}

/** Deletes a monthly update for good. A published one disappears from the page at once. */
export async function deleteImageStudioUpdate(id: string): Promise<ActionResult<null>> {
  const admin = await requireAdmin();
  if (!UUID.test(String(id))) return { ok: false, error: NOT_FOUND };
  const [row] = await db
    .delete(caseStudyUpdates)
    .where(and(eq(caseStudyUpdates.id, id), eq(caseStudyUpdates.caseStudy, IMAGE_STUDIO_KEY)))
    .returning();
  if (!row) return { ok: false, error: NOT_FOUND };
  await recordAdminAction({
    actorEmail: admin.email,
    action: "success_story.update_deleted",
    targetType: "case_study_update",
    targetId: row.id,
    summary: `Deleted Image Studio's ${row.month} update "${row.title.en ?? ""}"`,
    detail: { month: row.month, wasPublished: row.published },
  });
  refresh();
  return { ok: true, data: null };
}
