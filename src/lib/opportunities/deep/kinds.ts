import { STEP1_KINDS, STEP1_META } from "./step1/kinds";
import { STEP2_KINDS, STEP2_META } from "./step2/kinds";
import { STEP3_KINDS, STEP3_META } from "./step3/kinds";
import type { DeepMeta } from "./types";

/**
 * The kinds of the deeper checks, all steps together. Plain values, client
 * components included. A new kind is switched OFF until an administrator
 * turns it on (settings.ts): it is tried with test scans first.
 */
export const DEEP_KINDS = [...STEP1_KINDS, ...STEP2_KINDS, ...STEP3_KINDS] as const;
export type DeepKind = (typeof DEEP_KINDS)[number];

export const DEEP_META: Record<DeepKind, DeepMeta> = { ...STEP1_META, ...STEP2_META, ...STEP3_META };

export function isDeepKind(value: unknown): value is DeepKind {
  return typeof value === "string" && (DEEP_KINDS as readonly string[]).includes(value);
}

export function deepMeta(kind: string): DeepMeta | null {
  return isDeepKind(kind) ? (DEEP_META as Record<string, DeepMeta>)[kind] : null;
}
