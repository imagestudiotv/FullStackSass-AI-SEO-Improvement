import type { Locale } from "@/lib/i18n/config";
import type { Step3Kind } from "@/lib/opportunities/deep/step3/kinds";

import type { StepCopy } from "./types";

/** Step 3 of the deeper checks, six languages, formal address. */
export const STEP3_COPY: Record<Locale, StepCopy<Step3Kind>> = {
  en: { kinds: {}, titles: {}, notes: {} },
  es: { kinds: {}, titles: {}, notes: {} },
  fr: { kinds: {}, titles: {}, notes: {} },
  it: { kinds: {}, titles: {}, notes: {} },
  de: { kinds: {}, titles: {}, notes: {} },
  ro: { kinds: {}, titles: {}, notes: {} },
};
