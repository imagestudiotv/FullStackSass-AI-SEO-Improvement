import type { DeepMeta } from "../types";

export const STEP1_KINDS = ["weak_titles", "hidden_pages", "broken_links"] as const;
export type Step1Kind = (typeof STEP1_KINDS)[number];

export const STEP1_META: Record<Step1Kind, DeepMeta> = {
  // One plain title on a whole website is no problem to sell; a pair of pages with the same title is two rows.
  weak_titles: { focus: "seo", picture: "none", minRows: 2 },
  hidden_pages: { focus: "experience", picture: "none" },
  broken_links: { focus: "technical", picture: "none" },
};
