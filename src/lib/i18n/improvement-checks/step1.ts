import type { Locale } from "@/lib/i18n/config";
import type { Step1Kind } from "@/lib/opportunities/deep/step1/kinds";

import type { StepCopy } from "./types";

/** Step 1 of the deeper checks, six languages, formal address. */
export const STEP1_COPY: Record<Locale, StepCopy<Step1Kind>> = {
  en: { kinds: {}, titles: {}, notes: {} },
  es: { kinds: {}, titles: {}, notes: {} },
  fr: { kinds: {}, titles: {}, notes: {} },
  it: { kinds: {}, titles: {}, notes: {} },
  de: { kinds: {}, titles: {}, notes: {} },
  ro: { kinds: {}, titles: {}, notes: {} },
};
