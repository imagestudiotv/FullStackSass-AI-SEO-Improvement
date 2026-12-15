import type { DeepMeta } from "../types";

export const STEP2_KINDS = [] as const;
export type Step2Kind = (typeof STEP2_KINDS)[number];

export const STEP2_META: Record<Step2Kind, DeepMeta> = {};
