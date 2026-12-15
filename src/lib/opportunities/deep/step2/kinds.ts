import type { DeepMeta } from "../types";

export const STEP2_KINDS = ["thin_pages", "unfinished_translation", "slow_pages", "service_page_gaps", "unclear_first_screen"] as const;
export type Step2Kind = (typeof STEP2_KINDS)[number];

/**
 * No picture for the lists: the AI step may drop the page the picture would
 * show, and a screenshot of a page's top proves neither a missing thing
 * further down nor a waiting time.
 */
export const STEP2_META: Record<Step2Kind, DeepMeta> = {
  thin_pages: { focus: "seo", picture: "none" },
  unfinished_translation: { focus: "functionality", picture: "none" },
  slow_pages: { focus: "performance", picture: "none" },
  service_page_gaps: { focus: "conversion", picture: "none" },
  unclear_first_screen: { focus: "conversion", picture: "home_desktop" },
};
