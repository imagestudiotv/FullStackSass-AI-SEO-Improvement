import type { Locale } from "@/lib/i18n/config";
import type { DeepKind } from "@/lib/opportunities/deep/kinds";

import { STEP1_COPY } from "./step1";
import { STEP2_COPY } from "./step2";
import { STEP3_COPY } from "./step3";
import type { ChecksCopy } from "./types";

/** The short names of the deeper checks' kinds, beside the basic ones (dec12-s4.ts). */
export function deepKindNames(locale: Locale): Record<DeepKind, string> {
  return { ...STEP1_COPY[locale].kinds, ...STEP2_COPY[locale].kinds, ...STEP3_COPY[locale].kinds };
}

export function checksCopy(locale: Locale): ChecksCopy {
  const steps = [STEP1_COPY[locale], STEP2_COPY[locale], STEP3_COPY[locale]];
  return { titles: Object.assign({}, ...steps.map((step) => step.titles)), notes: Object.assign({}, ...steps.map((step) => step.notes)), brief: Object.assign({}, ...steps.map((step) => step.brief)) };
}
