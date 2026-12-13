/**
 * Backlink matching v2: the score's weights (Daniel's ticket 2026-12-12).
 * Their own module, with no imports, so the admin screens can show them
 * without bundling the scoring code. The formulas are in score.ts.
 */
export const WEIGHTS = {
  topic: 0.35,
  editorial: 0.25,
  siteQuality: 0.15,
  language: 0.1,
  placementFit: 0.1,
  reliability: 0.05,
} as const;

export type ScoreParts = Record<keyof typeof WEIGHTS, number>;

const LABEL: Record<keyof ScoreParts, string> = {
  topic: "Topic",
  editorial: "Editorial",
  siteQuality: "Site quality",
  language: "Language",
  placementFit: "Placement fit",
  reliability: "Reliability",
};

/** The parts as chips ("Topic 82 · 35%"), in the weights' order, values 0-100. */
export function partChips(parts: ScoreParts): { key: keyof ScoreParts; label: string; value: number; weight: number }[] {
  return (Object.keys(WEIGHTS) as (keyof ScoreParts)[]).map((key) => ({
    key,
    label: LABEL[key],
    value: Math.round((parts[key] ?? 0) * 100),
    weight: Math.round(WEIGHTS[key] * 100),
  }));
}
