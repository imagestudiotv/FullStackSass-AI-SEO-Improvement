import type { DeepMeta } from "../types";

/** Google Search Console: only for customers who connected it. */
export const STEP3_KINDS = ["losing_visitors", "search_not_clicked", "almost_first_page", "unanswered_searches", "competing_pages"] as const;
export type Step3Kind = (typeof STEP3_KINDS)[number];

/** The searches and their numbers are the proof: a picture of a page would show nothing of it. */
export const STEP3_META: Record<Step3Kind, DeepMeta> = {
  losing_visitors: { focus: "seo", picture: "none" },
  search_not_clicked: { focus: "seo", picture: "none" },
  almost_first_page: { focus: "seo", picture: "none" },
  unanswered_searches: { focus: "seo", picture: "none" },
  competing_pages: { focus: "seo", picture: "none" },
};
