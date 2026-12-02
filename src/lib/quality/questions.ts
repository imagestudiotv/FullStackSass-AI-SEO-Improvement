import { and, eq, gt } from "drizzle-orm";

import { db } from "@/lib/db";
import { businessSheets, websites } from "@/lib/db/schema";
import { readMarket, type BusinessMarket } from "@/lib/quality/facts";
import { isQualityV2 } from "@/lib/quality/switch";

/**
 * Asking when unsure (quality v2, REPORT.md Step 1.4): when the analysis
 * still does not know what the business sells or where its customers are,
 * the sign-up asks two short, optional questions - "What do you sell?" and
 * "Where are your customers?" - before the first content plan is built from
 * a guess: on the plan step, right after the analysis (components/onboarding/
 * onboarding-questions.tsx), and on the dashboard for whoever went past it.
 * Otherwise nothing changes.
 *
 * WAITING DOES NOT BLOCK. While the questions are open the first plan waits
 * (planFirstIfDue answers "awaiting_answers"), for QUESTIONS_WAIT_MS at most,
 * and then the analysis job starts it by itself (analyze-website.ts): the
 * first article must come in minutes (owner, 2026-12-02 - it was three hours
 * until then). Answering or skipping starts it at once.
 *
 * ITS OWN SWITCH, OFF UNLESS SET: the owner decided (2026-12-02) to ask, and
 * switches it on with the rest of quality v2 at release, so it runs only with
 * QUALITY_V2_QUESTIONS=on, on top of the quality v2 switch. Turning it off
 * releases every waiting plan on the next sweep.
 */

/** How long the first content plan waits for the answers. */
export const QUESTIONS_WAIT_MS = 5 * 60 * 1000;

type Env = Record<string, string | undefined>;

export function questionsEnabled(env: Env = process.env): boolean {
  return env.QUALITY_V2_QUESTIONS?.trim() === "on";
}

/** What is still unknown after the analysis: what it sells, where its customers are. */
export function unknowns(profile: { industry: string | null; country: string | null }, market: BusinessMarket | null): { sells: boolean; where: boolean } {
  return {
    sells: !profile.industry?.trim(),
    where: !profile.country?.trim() && !market?.area && !market?.servesWidely,
  };
}

export function shouldAsk(profile: { industry: string | null; country: string | null }, market: BusinessMarket | null, env: Env = process.env): boolean {
  if (!questionsEnabled(env)) return false;
  const open = unknowns(profile, market);
  return open.sells || open.where;
}

/** True while the first content plan should wait for the answers. */
export async function awaitingAnswers(websiteId: string, now: Date = new Date(), env: Env = process.env): Promise<boolean> {
  if (!questionsEnabled(env)) return false;
  const [row] = await db
    .select({ websiteId: businessSheets.websiteId })
    .from(businessSheets)
    .where(
      and(
        eq(businessSheets.websiteId, websiteId),
        eq(businessSheets.questionsStatus, "asked"),
        gt(businessSheets.questionsAskedAt, new Date(now.getTime() - QUESTIONS_WAIT_MS)),
      ),
    )
    .limit(1);
  return Boolean(row);
}

export type OpenQuestions = { sells: boolean; where: boolean };

/** The questions to show on this website's dashboard, or null when there is nothing to ask. */
export async function openQuestions(websiteId: string, env: Env = process.env): Promise<OpenQuestions | null> {
  if (!questionsEnabled(env)) return null;
  const [row] = await db
    .select({
      id: websites.id,
      createdAt: websites.createdAt,
      industry: websites.industry,
      country: websites.country,
      status: businessSheets.questionsStatus,
      market: businessSheets.market,
    })
    .from(businessSheets)
    .innerJoin(websites, eq(websites.id, businessSheets.websiteId))
    .where(eq(businessSheets.websiteId, websiteId))
    .limit(1);
  if (!row || row.status !== "asked" || !isQualityV2(row, env)) return null;
  const open = unknowns(row, readMarket(row.market));
  return open.sells || open.where ? open : null;
}
