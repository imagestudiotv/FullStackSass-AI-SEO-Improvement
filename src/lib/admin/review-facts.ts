import { z } from "zod";

import { planBadge } from "@/lib/admin/customer-activity-rules";
import { assessmentCheckSchema, MANDATORY_COMPONENTS } from "@/lib/articles/guard-types";

/**
 * Facts the Partner Network review shows about an article (client,
 * 2026-12-12): which of its website's articles it is and how many of them are
 * published ("3rd article · 2 published"), the website's plan ("Free",
 * "Trial · Grow", "Grow + Visibility"...), when it is due to be delivered, and
 * who approved it. The pure half; the SQL columns are in review-facts-sql.ts.
 */

/** 1st, 2nd, 3rd, 4th ... 11th, 12th, 13th, 21st. */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/** "3rd article · 2 published". */
export function sequenceLabel(sequence: number, published: number): string {
  return `${ordinal(Math.max(1, sequence))} article · ${published} published`;
}

/** The website's plan in a word or two: Free, Trial · Grow, Grow, Grow + Visibility · past due, No plan. */
export function websitePlanLabel(facts: { subscriptionStatus: string | null; planName: string | null; onFree: boolean }): string {
  return planBadge({
    agency: false,
    onFree: facts.onFree,
    subscription: facts.subscriptionStatus ? { status: facts.subscriptionStatus, planName: facts.planName, tier: null } : null,
  }).label;
}

/**
 * Who approved, as the review page says it: an administrator by name (their
 * address when no name is known), and the first-article rule's older
 * approvals as "RepGet (automatic checks)", which is what they were.
 */
export function approverLabel(approvedBy: string | null, names: Map<string, string>, automaticActor: string): string | null {
  if (!approvedBy) return null;
  if (approvedBy === automaticActor) return automaticActor;
  return names.get(approvedBy.toLowerCase())?.trim() || approvedBy;
}

/** Within this many hours of its planned delivery (or past it), an article waiting for review is urgent. */
export const DUE_SOON_HOURS = 6;

/** Hours until delivery (negative: overdue), or null with no planned moment. */
export function hoursUntil(dueAt: Date | string | null, now: Date = new Date()): number | null {
  if (!dueAt) return null;
  const at = new Date(dueAt).getTime();
  if (!Number.isFinite(at)) return null;
  return (at - now.getTime()) / 3600_000;
}

/** The red marker on a waiting article: "due in 3h", "due now", "overdue 5h"; null when not within 6 hours. */
export function dueMarker(dueAt: Date | string | null, now: Date = new Date()): string | null {
  const hours = hoursUntil(dueAt, now);
  if (hours === null || hours > DUE_SOON_HOURS) return null;
  if (hours < -1) return `overdue ${Math.floor(-hours)}h`;
  if (hours < 1) return "due now";
  return `due in ${Math.floor(hours)}h`;
}

/** A trial that ends within this many hours puts its articles first in the queue: a trial is three days long. */
export const TRIAL_NEAR_HOURS = 48;

/** "trial ends in 20h"; null when no trial ends within TRIAL_NEAR_HOURS. */
export function trialMarker(endsAt: Date | string | null, now: Date = new Date()): string | null {
  const hours = hoursUntil(endsAt, now);
  if (hours === null || hours < 0 || hours > TRIAL_NEAR_HOURS) return null;
  return hours < 1 ? "trial ends now" : `trial ends in ${Math.floor(hours)}h`;
}

/** How long ago the article was started: "new", "5h old", "1 day old", "12 days old". */
export function ageLabel(createdAt: Date | string, now: Date = new Date()): string {
  const hours = -(hoursUntil(createdAt, now) ?? 0);
  if (hours < 1) return "new";
  if (hours < 24) return `${Math.floor(hours)}h old`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} old`;
}

/** Why an article with automatic checks waits, and what to do about it. */
export type WaitingReason = { tone: "danger" | "warning" | "success"; label: string; next: string };

const storedChecks = z.array(assessmentCheckSchema);

/**
 * Why a waiting article with automatic checks waits (articles.assessment), in
 * a few words; the findings themselves are on its review page. Null for an
 * article without them: the queue says about it what it always said.
 */
export function waitingReason(row: { assessed: boolean; checks: unknown; checksCurrent: boolean }): WaitingReason | null {
  if (!row.assessed) return null;
  const parsed = storedChecks.safeParse(row.checks);
  if (!parsed.success) return { tone: "warning", label: "Checks unreadable", next: "Read the whole article yourself before approving." };
  if (!row.checksCurrent) return { tone: "warning", label: "Changed since the checks", next: "Open it and press Check again: it is free." };

  const having = (status: string) => parsed.data.filter((check) => check.status === status).length;
  const present = new Set(parsed.data.map((check) => check.component));
  const serious = having("block");
  const others = having("warning") + having("unavailable") + MANDATORY_COMPONENTS.filter((component) => !present.has(component)).length;
  if (serious > 0) {
    return {
      tone: "danger",
      label: `${serious} serious finding${serious === 1 ? "" : "s"}${others > 0 ? `, ${others} to check` : ""}`,
      next: "Correct the text, or accept the findings with a reason.",
    };
  }
  if (others > 0) return { tone: "warning", label: `${others} point${others === 1 ? "" : "s"} to check`, next: "Read these parts, then approve or correct them." };
  return { tone: "success", label: "Checks passed", next: "Read it, then approve." };
}

/** What the queue shows about a waiting article beside its place, plan and delivery. */
export type QueueFacts = { age: string; trial: string | null; waiting: WaitingReason | null };

/** The facts of one row selected with queueFactColumns (review-facts-sql.ts). */
export function queueFacts(
  row: { createdAt: Date; trialEndsAt: Date | null; assessed: boolean; checks: unknown; checksCurrent: boolean },
  now: Date = new Date(),
): QueueFacts {
  return { age: ageLabel(row.createdAt, now), trial: trialMarker(row.trialEndsAt, now), waiting: waitingReason(row) };
}
