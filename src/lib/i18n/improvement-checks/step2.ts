import type { Locale } from "@/lib/i18n/config";
import type { Step2Kind } from "@/lib/opportunities/deep/step2/kinds";

import type { StepCopy } from "./types";

/** Step 2 of the deeper checks, six languages, formal address. */
export const STEP2_COPY: Record<Locale, StepCopy<Step2Kind>> = {
  en: { kinds: {}, titles: {}, notes: {} },
  es: { kinds: {}, titles: {}, notes: {} },
  fr: { kinds: {}, titles: {}, notes: {} },
  it: { kinds: {}, titles: {}, notes: {} },
  de: { kinds: {}, titles: {}, notes: {} },
  ro: { kinds: {}, titles: {}, notes: {} },
};
