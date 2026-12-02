"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/lib/db";
import { businessSheets, websites } from "@/lib/db/schema";
import { planFirstIfDue } from "@/lib/keywords/first-plan";
import { readMarket } from "@/lib/quality/facts";
import { openQuestions, type OpenQuestions } from "@/lib/quality/questions";
import { parseWhere } from "@/lib/quality/where";
import type { ActionResult } from "@/lib/websites/actions";
import { requireEditor } from "@/lib/websites/require-editor";

/**
 * The two short questions' answers (lib/quality/questions.ts). Each answer
 * fills only what is still unknown - a customer who corrected the profile by
 * hand meanwhile keeps their own words - and either way the first content
 * plan starts straight after, as it would have without the questions.
 */

export type BusinessAnswers = { sells?: string; where?: string };

async function closeAndPlan(websiteId: string, status: "answered" | "skipped"): Promise<void> {
  await db.update(businessSheets).set({ questionsStatus: status, updatedAt: new Date() }).where(eq(businessSheets.websiteId, websiteId));
  // Never fails the answer: the sweep starts the plan if this call cannot.
  await planFirstIfDue(websiteId).catch((error) => console.error("[quality] first content plan not started after the questions", error));
  revalidatePath("/dashboard");
  revalidatePath(`/websites/${websiteId}/profile`);
}

export async function answerBusinessQuestions(websiteId: string, answers: BusinessAnswers): Promise<ActionResult<null>> {
  const guard = await requireEditor(websiteId);
  if (!guard.ok) return { ok: false, error: guard.error };
  const { site } = guard.context;

  const sells = answers.sells?.trim().slice(0, 120) || null;
  const where = answers.where?.trim().slice(0, 120) || null;

  const [row] = await db
    .select({ industry: websites.industry, country: websites.country, market: businessSheets.market })
    .from(websites)
    .leftJoin(businessSheets, eq(businessSheets.websiteId, websites.id))
    .where(eq(websites.id, site.id))
    .limit(1);

  const profile: { industry?: string; country?: string; updatedAt?: Date } = {};
  if (sells && !row?.industry?.trim()) profile.industry = sells;

  const market = readMarket(row?.market) ?? { country: row?.country ?? null, area: null, language: null, servesWidely: false };
  if (where) {
    const parsed = parseWhere(where);
    if (parsed.country && !row?.country?.trim()) {
      profile.country = parsed.country;
      market.country = parsed.country;
    }
    if (parsed.area && !market.area) market.area = parsed.area;
    if (parsed.servesWidely) market.servesWidely = true;
  }

  if (profile.industry || profile.country) {
    await db.update(websites).set({ ...profile, updatedAt: new Date() }).where(eq(websites.id, site.id));
  }
  await db
    .insert(businessSheets)
    .values({ websiteId: site.id, market })
    .onConflictDoUpdate({ target: businessSheets.websiteId, set: { market, updatedAt: new Date() } });

  await closeAndPlan(site.id, "answered");
  return { ok: true, data: null };
}

export async function skipBusinessQuestions(websiteId: string): Promise<ActionResult<null>> {
  const guard = await requireEditor(websiteId);
  if (!guard.ok) return { ok: false, error: guard.error };
  await closeAndPlan(guard.context.site.id, "skipped");
  return { ok: true, data: null };
}

export type SignUpQuestionsState =
  /** The website is still being read: ask again in a moment. */
  | { state: "analysing" }
  /** The analysis could not tell these: ask them now. */
  | { state: "ask"; open: OpenQuestions }
  /** Nothing to ask (known, answered, skipped, switched off, or the analysis failed). */
  | { state: "done" };

/**
 * What the plan step's questions card shows (components/onboarding/
 * onboarding-questions.tsx), asked every few seconds right after the website
 * is added: the analysis runs meanwhile, and the questions are only known
 * once it has finished. Reads only; the editor check as for the answers.
 */
export async function signUpQuestionsState(websiteId: string): Promise<SignUpQuestionsState> {
  const guard = await requireEditor(websiteId);
  if (!guard.ok) return { state: "done" };
  const [site] = await db.select({ status: websites.status }).from(websites).where(eq(websites.id, guard.context.site.id)).limit(1);
  if (!site) return { state: "done" };
  if (site.status === "pending" || site.status === "crawling") return { state: "analysing" };
  const open = await openQuestions(guard.context.site.id);
  return open ? { state: "ask", open } : { state: "done" };
}
