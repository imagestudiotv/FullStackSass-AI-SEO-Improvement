import type { Finding, SiteSnapshot } from "../detect/rules";

import { deepMeta } from "./kinds";
import { STEP1_JUDGE, STEP1_NOTES, STEP1_RULES } from "./step1/rules";
import { STEP2_JUDGE, STEP2_NOTES, STEP2_RULES } from "./step2/rules";
import { STEP3_JUDGE, STEP3_NOTES, STEP3_RULES } from "./step3/rules";
import type { Step1Data } from "./step1/collect";
import type { Step2Data } from "./step2/collect";
import type { Step3Data } from "./step3/collect";
import type { DeepNotes, Judge } from "./evidence";
import type { PageFacts } from "./types";

/** Everything the deeper rules look at. `pages[0]` is always the homepage. */
export type DeepSite = { pages: PageFacts[]; complete: boolean } & Step1Data & Step2Data & Step3Data;

const JUDGE: Judge = { ...STEP1_JUDGE, ...STEP2_JUDGE, ...STEP3_JUDGE };
export const DEEP_NOTES: DeepNotes = { ...STEP1_NOTES, ...STEP2_NOTES, ...STEP3_NOTES };

export function deepFindings(site: SiteSnapshot): Finding[] {
  const { deep } = site;
  if (!deep || deep.pages.length === 0) return [];
  const input = { ...site, deep };
  return [...STEP1_RULES, ...STEP2_RULES, ...STEP3_RULES].map((rule) => rule(input)).filter((finding): finding is Finding => finding !== null);
}

/** Enough was read to say the problem is gone. */
export function canJudgeDeep(kind: string, site: SiteSnapshot): boolean {
  const { deep } = site;
  if (deepMeta(kind) === null || !deep || deep.pages.length === 0) return false;
  return JUDGE[kind]?.({ ...site, deep }) ?? deep.pages.length >= 3;
}
