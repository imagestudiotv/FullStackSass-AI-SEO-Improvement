import type { DeepMeta } from "../types";

export const STEP3_KINDS = [] as const;
export type Step3Kind = (typeof STEP3_KINDS)[number];

export const STEP3_META: Record<Step3Kind, DeepMeta> = {};
