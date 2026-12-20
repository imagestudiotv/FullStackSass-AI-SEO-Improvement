import { dayOf, shiftDay } from "@/lib/club/engage-rules";

import { CONTRIBUTION_MIN_LENGTH, REWARDS, VISIT_POINTS, type RewardId } from "./config";

/** The points' pure rules (docs/points.md). Days are UTC days, "YYYY-MM-DD". */

/** Which day of the seven a visit today is (1-7), from the last visit before it. */
export function visitPosition(last: { day: string; position: number } | null, today: string): number {
  if (!last || shiftDay(last.day, 1) !== today) return 1;
  return last.position >= VISIT_POINTS.length ? 1 : last.position + 1;
}

export type WeekDay = { day: number; points: number; state: "done" | "today" | "next" };

/**
 * The seven-day row: the days done in this run, today (done or not), the
 * ones to come. Without a visit yesterday or today it is day 1 again.
 */
export function weekRow(last: { day: string; position: number } | null, today: string): { days: WeekDay[]; todayDone: boolean; position: number } {
  const todayDone = last?.day === today;
  const position = todayDone ? last!.position : visitPosition(last, today);
  return {
    position,
    todayDone,
    days: VISIT_POINTS.map((points, index) => ({ day: index + 1, points, state: index + 1 < position ? "done" : index + 1 === position ? "today" : "next" })),
  };
}

/** A text as compared for "the same thing again": letters and digits, lower case. */
export function plainText(body: string | null | undefined): string {
  return String(body ?? "")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Whether a post's or comment's text is a real contribution: a short sentence, not letters held down. Links alone are not. */
export function isContribution(body: string | null | undefined): boolean {
  const text = plainText(body);
  return text.length >= CONTRIBUTION_MIN_LENGTH && new Set(text.split(" ")).size >= 3;
}

export function rewardOf(id: unknown) {
  return REWARDS.find((reward) => reward.id === id) ?? null;
}

/** The bar: how far the balance is to the next reward, and which it is. Past the last reward it is full. */
export function rewardProgress(balance: number): { target: RewardId; points: number; missing: number; percent: number; reached: RewardId[] } {
  const clean = Math.max(0, balance);
  const next = REWARDS.find((reward) => clean < reward.points) ?? REWARDS[REWARDS.length - 1];
  return {
    target: next.id,
    points: next.points,
    missing: Math.max(0, next.points - clean),
    percent: Math.min(100, Math.floor((clean / next.points) * 100)),
    reached: REWARDS.filter((reward) => clean >= reward.points).map((reward) => reward.id),
  };
}

/** An address as compared for "the same person": without a "+tag", and without dots where the provider ignores them. */
export function mailboxOf(email: string | null | undefined): string {
  const [local = "", domain = ""] = String(email ?? "").trim().toLowerCase().split("@");
  const name = local.split("+")[0];
  const host = domain === "googlemail.com" ? "gmail.com" : domain;
  return `${host === "gmail.com" ? name.replace(/\./g, "") : name}@${host}`;
}

export const startOfDay = (day: string) => new Date(`${day}T00:00:00Z`);
export const endOfDay = (day: string) => startOfDay(shiftDay(day, 1));
export { dayOf, shiftDay };
