import type { PromotionLabel } from "./pay-config";

/**
 * Where paid placements go (pure; lib/club/promotions.ts reads them).
 * Sponsored items are NOT ranked with the organic ones: they take fixed
 * slots (SPONSORED_SLOTS), at most one per slot, so a page never shows more
 * of them than it has slots, and each carries its label ("Sponsored" /
 * "Featured"). An item that is both sponsored and in the organic list on
 * the same page is shown once, in its sponsored slot.
 */

export type Placed<T> = { item: T; label: PromotionLabel | null };

export function placeSponsored<T>(
  organic: readonly T[],
  sponsored: readonly { item: T; label: PromotionLabel }[],
  slots: readonly number[],
  keyOf: (item: T) => string,
): Placed<T>[] {
  const chosen = sponsored.slice(0, slots.length);
  const taken = new Set(chosen.map((entry) => keyOf(entry.item)));
  const rest: Placed<T>[] = organic.filter((item) => !taken.has(keyOf(item))).map((item) => ({ item, label: null }));
  const out: Placed<T>[] = [...rest];
  // Insert in slot order; a slot past the end of a short list is the end.
  [...slots]
    .sort((a, b) => a - b)
    .slice(0, chosen.length)
    .forEach((slot, index) => {
      out.splice(Math.min(slot, out.length), 0, { item: chosen[index].item, label: chosen[index].label });
    });
  return out;
}

/** A promotion is running: started, not over, not cancelled. */
export function promotionLive(row: { startsAt: Date; endsAt: Date; cancelledAt: Date | null }, now: Date): boolean {
  return row.cancelledAt === null && row.startsAt.getTime() <= now.getTime() && row.endsAt.getTime() > now.getTime();
}

/**
 * When a new promotion starts and ends: now, or - when the same target
 * already has the same kind running or queued - right after the latest one
 * ends, so buying twice extends rather than overlaps.
 */
export function promotionWindow(days: number, latestEnd: Date | null, now: Date): { startsAt: Date; endsAt: Date } {
  const startsAt = latestEnd && latestEnd.getTime() > now.getTime() ? latestEnd : now;
  return { startsAt, endsAt: new Date(startsAt.getTime() + days * 24 * 60 * 60 * 1000) };
}
