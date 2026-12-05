import type { EngageCopy } from "@/lib/i18n/network-engage";

/**
 * The words the reputation emblem's levels modal needs (RankButton). Kept out
 * of rank-button.tsx ("use client") so server code - post-engage.ts builds it
 * for every post card - can call it: a function exported from a client file
 * is a client reference on the server and cannot be invoked there.
 */
export type RankCopy = {
  levels: EngageCopy["levels"];
  title: string;
  currentLevel: string;
  thresholdPlus: string;
  earnedTotal: string;
  badgeLabel: string;
  close: string;
};

export function rankCopy(copy: EngageCopy): RankCopy {
  return {
    levels: copy.levels,
    title: copy.rp.rankModalTitle,
    currentLevel: copy.rp.currentLevelSmall,
    thresholdPlus: copy.rp.thresholdPlus,
    earnedTotal: copy.rp.earnedTotal,
    badgeLabel: copy.rp.badgeLabel,
    close: copy.common.close,
  };
}
