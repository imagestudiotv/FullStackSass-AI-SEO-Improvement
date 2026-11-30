import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { brandVoice } from "@/lib/db/schema";

/**
 * Filling the brand voice from the site (quality v2, REPORT.md Step 1.2):
 * the writer only uses the voice settings a customer fills in, and almost
 * nobody does. So what the site itself says - how it writes, what it says
 * sets it apart, its facts - goes into the fields that are EMPTY, and the
 * Article Settings form marks each one "From your site, please check" while
 * it still holds exactly what was put there (brand_voice.prefilled).
 *
 * NEVER OVER THE CUSTOMER'S WORDS: a field with anything in it is left as it
 * is, checked under a row lock, so a save landing at the same moment wins.
 * Limits match the form's (lib/brand/actions.ts): 12 facts and 8
 * differences of 200 characters, a tone of 500.
 */

export type VoicePrefill = { tone: string | null; usps: string[]; facts: string[] };

export type Prefilled = { tone?: string; usps?: string[]; facts?: string[]; at: string };

const list = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.trim() !== "") : []);
const cap = (values: string[], max: number) => [...new Set(values.map((v) => v.trim().slice(0, 200)).filter(Boolean))].slice(0, max);

/** Fills the empty voice fields from the site. Returns the fields it filled (none when everything was already set). */
export async function prefillBrandVoice(websiteId: string, from: VoicePrefill, now: Date = new Date()): Promise<(keyof VoicePrefill)[]> {
  const tone = from.tone?.trim().slice(0, 500) || null;
  const usps = cap(from.usps, 8);
  const facts = cap(from.facts, 12);
  if (!tone && usps.length === 0 && facts.length === 0) return [];

  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(brandVoice).where(eq(brandVoice.websiteId, websiteId)).for("update").limit(1);
    const filled: Prefilled = { at: now.toISOString() };
    const changes: Partial<typeof brandVoice.$inferInsert> = {};
    if (tone && !row?.tone?.trim()) {
      changes.tone = tone;
      filled.tone = tone;
    }
    if (usps.length && list(row?.usps).length === 0) {
      changes.usps = usps;
      filled.usps = usps;
    }
    if (facts.length && list(row?.facts).length === 0) {
      changes.facts = facts;
      filled.facts = facts;
    }
    const fields = (["tone", "usps", "facts"] as const).filter((key) => filled[key] !== undefined);
    if (fields.length === 0) return [];

    // Earlier marks on fields filled again now are replaced; marks on other fields stay.
    const previous = (row?.prefilled && typeof row.prefilled === "object" ? row.prefilled : {}) as Prefilled;
    const prefilled = { ...previous, ...filled };
    if (row) {
      await tx.update(brandVoice).set({ ...changes, prefilled, updatedAt: now }).where(eq(brandVoice.websiteId, websiteId));
    } else {
      // createdAt = updatedAt: the launch checklist does not count a row only the analysis wrote (lib/onboarding/launch.ts).
      await tx.insert(brandVoice).values({ websiteId, ...changes, prefilled, createdAt: now, updatedAt: now });
    }
    return fields;
  });
}

/**
 * The facts the article writer may state as owner-confirmed: the brand voice
 * facts, minus any still exactly as the site reader prefilled them. Those are
 * "From your site, please check" until the customer changes them; the writer
 * still gets them through the facts sheet (lib/articles/business-facts.ts),
 * with their source page, where the evidence check treats them as a source,
 * not as the owner's word.
 */
export function ownerConfirmedFacts(facts: unknown, prefilled: unknown): string[] {
  const all = list(facts);
  const unchecked = new Set(
    prefilled && typeof prefilled === "object" ? list((prefilled as Prefilled).facts).map((f) => f.trim()) : [],
  );
  return unchecked.size ? all.filter((fact) => !unchecked.has(fact.trim())) : all;
}

/** The prefilled values of a website's brand voice, as the Article Settings form edits them. */
export async function voicePrefilledFor(websiteId: string): Promise<{ tone?: string; usps?: string; facts?: string }> {
  const [row] = await db.select({ prefilled: brandVoice.prefilled }).from(brandVoice).where(eq(brandVoice.websiteId, websiteId)).limit(1);
  return prefilledForForm(row?.prefilled);
}

/** What the form compares against to show "From your site, please check": the prefilled values, as the form edits them. */
export function prefilledForForm(value: unknown): { tone?: string; usps?: string; facts?: string } {
  if (!value || typeof value !== "object") return {};
  const p = value as Prefilled;
  const NEWLINE = String.fromCharCode(10);
  return {
    ...(typeof p.tone === "string" ? { tone: p.tone } : {}),
    ...(Array.isArray(p.usps) ? { usps: list(p.usps).join(NEWLINE) } : {}),
    ...(Array.isArray(p.facts) ? { facts: list(p.facts).join(NEWLINE) } : {}),
  };
}
