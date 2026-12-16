"use server";

import { and, eq, like, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/lib/db";
import { businessFacts, businessSheets, websites } from "@/lib/db/schema";
import { factKind, type BusinessFactKind } from "@/lib/quality/facts";
import { dismissKey } from "@/lib/quality/sheet-store";
import type { ActionResult } from "@/lib/websites/actions";
import { requireEditor } from "@/lib/websites/require-editor";

/**
 * The customer's edits to the business facts sheet (Profile page). A fact
 * the customer adds or edits becomes origin "customer": a person stands
 * behind it, and a re-analysis never replaces it. Deleting removes it.
 *
 * Every action checks the caller may edit this website, and every write is
 * scoped to that website, so a fact id from another website does nothing.
 */

/** One short sentence, as the analysis writes them. */
const MAX_CHARS = 200;
/** A sheet the customer keeps by hand stays readable. */
const MAX_FACTS = 60;

export type FactInput = { kind: BusinessFactKind; text: string };

function clean(input: FactInput): { kind: BusinessFactKind; text: string } | null {
  const text = input.text?.replace(/\s+/g, " ").trim().slice(0, MAX_CHARS);
  return text ? { kind: factKind(input.kind), text } : null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const done = (websiteId: string) => revalidatePath(`/websites/${websiteId}/profile`);

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Remembers a site fact the customer removed or changed, so the next read of the site does not add it back. */
async function dismissSiteFact(tx: Tx, websiteId: string, text: string): Promise<void> {
  const key = JSON.stringify([dismissKey(text)]);
  await tx
    .insert(businessSheets)
    .values({ websiteId, dismissedFacts: sql`${key}::jsonb` })
    .onConflictDoUpdate({
      target: businessSheets.websiteId,
      set: {
        dismissedFacts: sql`case when ${businessSheets.dismissedFacts} @> ${key}::jsonb then ${businessSheets.dismissedFacts} else ${businessSheets.dismissedFacts} || ${key}::jsonb end`,
      },
    });
}

export async function addBusinessFact(websiteId: string, input: FactInput): Promise<ActionResult<{ id: string }>> {
  const guard = await requireEditor(websiteId);
  if (!guard.ok) return { ok: false, error: guard.error };
  const fact = clean(input);
  if (!fact) return { ok: false, error: "empty" };
  const { site } = guard.context;

  const [count] = await db
    .select({ n: sql<number>`count(*)::int`, last: sql<number>`coalesce(max(${businessFacts.position}), -1)::int` })
    .from(businessFacts)
    .where(eq(businessFacts.websiteId, site.id));
  if (Number(count?.n ?? 0) >= MAX_FACTS) return { ok: false, error: "full" };

  const [row] = await db
    .insert(businessFacts)
    .values({ websiteId: site.id, ...fact, sourceUrl: null, origin: "customer", position: Number(count?.last ?? -1) + 1 })
    .returning({ id: businessFacts.id });
  done(site.id);
  return { ok: true, data: { id: row.id } };
}

export async function updateBusinessFact(websiteId: string, factId: string, input: FactInput): Promise<ActionResult<null>> {
  if (!UUID.test(factId)) return { ok: false, error: "missing" };
  const guard = await requireEditor(websiteId);
  if (!guard.ok) return { ok: false, error: guard.error };
  const fact = clean(input);
  if (!fact) return { ok: false, error: "empty" };
  const { site } = guard.context;
  // The page it came from stays with it: an edited fact still says where it was read.
  const updated = await db.transaction(async (tx) => {
    const [before] = await tx
      .select({ text: businessFacts.text, origin: businessFacts.origin })
      .from(businessFacts)
      .where(and(eq(businessFacts.id, factId), eq(businessFacts.websiteId, site.id)))
      .for("update")
      .limit(1);
    if (!before) return false;
    await tx.update(businessFacts).set({ ...fact, origin: "customer", updatedAt: new Date() }).where(eq(businessFacts.id, factId));
    if (before.origin === "site") await dismissSiteFact(tx, site.id, before.text);
    return true;
  });
  if (!updated) return { ok: false, error: "missing" };
  done(site.id);
  return { ok: true, data: null };
}

/** What the customer sells: short names, a handful. */
const MAX_SERVICES = 20;
const SERVICE_CHARS = 120;

/**
 * "What you sell" on the Profile page. Saving it is also the customer's word
 * that a guessed profile (lib/keywords/fallback-profile.ts) is right: it ends
 * the guess even when they changed nothing.
 */
export async function saveMainOffers(websiteId: string, services: string[]): Promise<ActionResult<null>> {
  const guard = await requireEditor(websiteId);
  if (!guard.ok) return { ok: false, error: guard.error };
  const { site } = guard.context;
  const seen = new Set<string>();
  const cleaned = (Array.isArray(services) ? services : [])
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.replace(/\s+/g, " ").trim().slice(0, SERVICE_CHARS))
    .filter((value) => value !== "" && !seen.has(value.toLowerCase()) && seen.add(value.toLowerCase()))
    .slice(0, MAX_SERVICES);
  if (cleaned.length === 0) return { ok: false, error: "empty" };
  await db.transaction(async (tx) => {
    await tx.update(websites).set({ services: cleaned, updatedAt: new Date() }).where(eq(websites.id, site.id));
    await tx
      .update(businessSheets)
      .set({ profileModel: "customer", updatedAt: new Date() })
      .where(and(eq(businessSheets.websiteId, site.id), like(businessSheets.profileModel, "guess:%")));
  });
  done(site.id);
  return { ok: true, data: null };
}

export async function deleteBusinessFact(websiteId: string, factId: string): Promise<ActionResult<null>> {
  if (!UUID.test(factId)) return { ok: false, error: "missing" };
  const guard = await requireEditor(websiteId);
  if (!guard.ok) return { ok: false, error: guard.error };
  const { site } = guard.context;
  await db.transaction(async (tx) => {
    const [removed] = await tx
      .delete(businessFacts)
      .where(and(eq(businessFacts.id, factId), eq(businessFacts.websiteId, site.id)))
      .returning({ text: businessFacts.text, origin: businessFacts.origin });
    if (removed?.origin === "site") await dismissSiteFact(tx, site.id, removed.text);
  });
  done(site.id);
  return { ok: true, data: null };
}
