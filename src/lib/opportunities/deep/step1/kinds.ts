import type { DeepMeta } from "../types";

export const STEP1_KINDS = [] as const;
export type Step1Kind = (typeof STEP1_KINDS)[number];

export const STEP1_META: Record<Step1Kind, DeepMeta> = {};
