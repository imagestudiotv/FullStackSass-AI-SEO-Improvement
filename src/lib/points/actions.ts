"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { after } from "next/server";

import { getSession } from "@/lib/auth-guard";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n/config";
import { planFirstIfDue } from "@/lib/keywords/first-plan";
import { clientAddress, visitorKey } from "@/lib/visitor-key";

import { proBenefits, type ProBenefitsView } from "./benefits";
import { recordVisit } from "./earn";
import { redeemPoints, type RedeemError } from "./redeem";
import { pointsSummary, type PointsSummary } from "./summary";
import { readPointsSwitch } from "./switch";

/**
 * The points box's calls from the browser (docs/points.md). The account is
 * always the signed-in one; nothing here takes an amount, a day or somebody
 * else's id from the caller.
 */

/** The box was opened: today's visit, then the numbers as they are now. Null: signed out, or points are off. */
export async function visitAction(): Promise<{ summary: PointsSummary; earned: number } | null> {
  const userId = (await getSession())?.user?.id;
  if (!userId) return null;
  const head = await headers();
  let earned = 0;
  try {
    earned = (await recordVisit(userId, clientAddress(head) ? visitorKey(head) : null))?.earned ?? 0;
  } catch (error) {
    console.error("[points] the visit could not be recorded", error);
  }
  const summary = await pointsSummary(userId);
  return summary && { summary, earned };
}

export async function redeemAction(reward: string, websiteId: string): Promise<{ ok: true; summary: PointsSummary | null; endsAt: string } | { ok: false; error: RedeemError | "signin" | "generic"; summary: PointsSummary | null }> {
  const userId = (await getSession())?.user?.id;
  if (!userId) return { ok: false, error: "signin", summary: null };
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(String(websiteId))) return { ok: false, error: "not_found", summary: null };
  try {
    const result = await redeemPoints({ userId, websiteId, reward: String(reward) });
    const summary = await pointsSummary(userId);
    if (!result.ok) return { ok: false, error: result.error, summary };
    // The first content plan of a website that never had one starts now, as after a purchase; the jobs would find it within minutes.
    after(async () => {
      await planFirstIfDue(websiteId).catch((error: unknown) => console.error("[points] the content plan could not be started", error));
    });
    revalidatePath("/", "layout");
    return { ok: true, summary, endsAt: result.endsAt.toISOString() };
  } catch (error) {
    console.error("[points] the period could not be started", error);
    return { ok: false, error: "generic", summary: null };
  }
}

/** "What Pro gives" was opened: its facts for the signed-in member. Null: signed out, or points are off. */
export async function benefitsAction(locale: string): Promise<ProBenefitsView | null> {
  const userId = (await getSession())?.user?.id;
  if (!userId || !(await readPointsSwitch())) return null;
  return proBenefits(userId, isLocale(locale) ? locale : DEFAULT_LOCALE);
}
