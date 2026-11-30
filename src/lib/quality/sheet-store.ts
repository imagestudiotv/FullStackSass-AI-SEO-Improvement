import { and, asc, eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { businessFacts, businessSheets } from "@/lib/db/schema";
import { factKind, type BusinessFact, type BusinessMarket } from "@/lib/quality/facts";
import type { GoogleView } from "@/lib/quality/google-view";

/**
 * Writing the business facts sheet (quality v2). The reading half, shared
 * with the topic check and the writer, is businessFactsFor() in ./facts.ts.
 */

export type SiteSheetInput = {
  /** The facts the analysis read from the site (origin "site"). */
  facts: BusinessFact[];
  market: BusinessMarket | null;
  /** Real local competitors from Google's view; [] without it. */
  competitors: { name: string; url: string | null }[];
  google: Omit<GoogleView, "competitors" | "usage"> | null;
  pagesRead: string[];
  profileModel: string;
  /** Ask the two short questions (lib/quality/questions.ts). */
  askQuestions: boolean;
};

/**
 * Stores what one analysis read. The site's facts are REPLACED (a re-read
 * describes the site as it is now); the customer's own facts are never
 * touched. Questions already answered or skipped are not asked again.
 */
/** How a fact's text is compared with the customer's removed or changed ones: case, spacing and end punctuation ignored. */
export function dismissKey(text: string): string {
  return text.replace(/\s+/g, " ").trim().replace(/[.!;:]+$/, "").toLowerCase();
}

export async function saveSiteSheet(websiteId: string, input: SiteSheetInput, now: Date = new Date()): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(businessFacts).where(and(eq(businessFacts.websiteId, websiteId), eq(businessFacts.origin, "site")));
    const [existing] = await tx.select({ dismissed: businessSheets.dismissedFacts }).from(businessSheets).where(eq(businessSheets.websiteId, websiteId)).limit(1);
    const dismissed = new Set(Array.isArray(existing?.dismissed) ? (existing.dismissed as unknown[]).filter((v): v is string => typeof v === "string") : []);
    const facts = input.facts.filter((fact) => !dismissed.has(dismissKey(fact.text)));
    if (facts.length > 0) {
      await tx.insert(businessFacts).values(
        facts.map((fact, index) => ({
          websiteId,
          kind: fact.kind,
          text: fact.text,
          sourceUrl: fact.sourceUrl,
          origin: "site",
          position: index,
          createdAt: now,
          updatedAt: now,
        })),
      );
    }

    const values = {
      market: input.market,
      competitors: input.competitors,
      google: input.google,
      pagesRead: input.pagesRead,
      profileModel: input.profileModel,
      updatedAt: now,
    };
    await tx
      .insert(businessSheets)
      .values({
        websiteId,
        ...values,
        questionsStatus: input.askQuestions ? "asked" : null,
        questionsAskedAt: input.askQuestions ? now : null,
        createdAt: now,
      })
      .onConflictDoUpdate({
        target: businessSheets.websiteId,
        set: {
          ...values,
          // Answered or skipped stays so; otherwise this read decides.
          questionsStatus: sql`case when ${businessSheets.questionsStatus} in ('answered', 'skipped') then ${businessSheets.questionsStatus} else ${input.askQuestions ? "asked" : null}::text end`,
          questionsAskedAt: sql`case when ${businessSheets.questionsStatus} in ('answered', 'skipped') then ${businessSheets.questionsAskedAt} else ${input.askQuestions ? now.toISOString() : null}::timestamp end`,
        },
      });
  });
}

/** The Google Maps listing's rating, review count and link, when Google's view found them. */
export async function googleListingFor(
  websiteId: string,
): Promise<{ rating: number | null; reviewCount: number | null; mapsUrl: string | null } | null> {
  const [row] = await db.select({ google: businessSheets.google }).from(businessSheets).where(eq(businessSheets.websiteId, websiteId)).limit(1);
  const listing = (row?.google as { listing?: Record<string, unknown> | null } | null)?.listing;
  if (!listing || typeof listing !== "object") return null;
  const rating = typeof listing.rating === "number" ? listing.rating : null;
  const reviewCount = typeof listing.reviewCount === "number" ? listing.reviewCount : null;
  const mapsUrl = typeof listing.mapsUrl === "string" && /^https?:\/\//i.test(listing.mapsUrl) ? listing.mapsUrl : null;
  return rating === null && reviewCount === null && !mapsUrl ? null : { rating, reviewCount, mapsUrl };
}

export type StoredFact = BusinessFact & { id: string };

/** The sheet's facts with their ids, for the Profile page's edit and delete. */
export async function listBusinessFacts(websiteId: string): Promise<StoredFact[]> {
  const rows = await db
    .select({ id: businessFacts.id, kind: businessFacts.kind, text: businessFacts.text, sourceUrl: businessFacts.sourceUrl, origin: businessFacts.origin })
    .from(businessFacts)
    .where(eq(businessFacts.websiteId, websiteId))
    .orderBy(asc(businessFacts.position), asc(businessFacts.createdAt));
  return rows.map((row) => ({ ...row, kind: factKind(row.kind), origin: row.origin === "customer" ? "customer" : "site" }));
}
