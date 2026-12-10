import { FREE_PLAN_LOCKED, FREE_PLAN_PAUSED, FREE_PLAN_PAUSED_TODAY } from "@/lib/plans/free-plan";

/**
 * Why an article failed, in one short line for Admin -> Articles (Daniel,
 * 10 Dec 2026: a Free website's article showed only "Failed", and the stored
 * reason said "subscription is not active" although the cause was Free's
 * monthly AI budget). Admins only, so an unknown stored error is shown
 * shortened rather than hidden.
 */
export function adminFailureReason(error: string | null | undefined): string | null {
  const stored = error?.trim();
  if (!stored) return null;
  if (stored === FREE_PLAN_PAUSED) return "Free monthly AI limit reached";
  if (stored === FREE_PLAN_PAUSED_TODAY) return "Free daily AI budget used (all Free websites)";
  if (stored === FREE_PLAN_LOCKED) return "Needs a paid plan";
  if (/subscription is not active/i.test(stored)) return "No active subscription";
  const line = stored.split("\n")[0];
  return line.length > 90 ? `${line.slice(0, 89)}…` : line;
}
