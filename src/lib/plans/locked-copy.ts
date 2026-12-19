import type { FeatureClipKey } from "@/lib/marketing/product-tools";
import type { NavKey } from "@/lib/nav-items";

import type { LockedTool } from "./locked-tools";

/**
 * What a locked view shows for a tool: its name as the menu writes it, and
 * the recording and words of the features page (lib/i18n/features-page.ts),
 * which says only what the product does.
 */
export const LOCKED_VIEW: Record<LockedTool, { name: NavKey; feature: FeatureClipKey }> = {
  copilot: { name: "growthCopilot", feature: "growthCopilot" },
  tasks: { name: "tasks", feature: "tasks" },
  articles: { name: "plannedArticles", feature: "plannedArticles" },
  backlinks: { name: "backlinkExchange", feature: "backlinks" },
  social: { name: "opportunities", feature: "opportunities" },
  videos: { name: "socialContent", feature: "socialContent" },
  health: { name: "websiteHealth", feature: "websiteHealth" },
  google: { name: "googleConnect", feature: "googleSearch" },
  "ai-visibility": { name: "aiVisibility", feature: "aiVisibility" },
  traffic: { name: "losingTraffic", feature: "losingTraffic" },
};
