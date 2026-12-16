import { and, asc, eq, inArray, notInArray, sql } from "drizzle-orm";

import { offerKey } from "@/lib/articles/business-facts";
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
  /** The pages could not be turned into a facts sheet this time (lib/quality/analysis.ts, fellBack): nothing read says what the site states now. */
  incomplete?: boolean;
};

/** How a fact's text is compared with the customer's removed or changed ones: case, spacing and end punctuation ignored. */
export function dismissKey(text: string): string {
  return text.replace(/\s+/g, " ").trim().replace(/[.!;:]+$/, "").toLowerCase();
}

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);

/** The most site facts a sheet holds when an earlier read's are kept beside the new ones. */
const MAX_SITE_FACTS = 40;

/**
 * Which facts of the last read stay beside the new ones.
 *
 * All of them when this read gave none: a read that failed, or fell back to
 * the homepage, says nothing about what the site states, and the last good
 * sheet must not be replaced with an empty one. When this read reached FEWER
 * pages than the last one (a page timed out), the facts of the pages it did
 * not reach, unless a fact read now is about the same offer: the newest price
 * counts. A read as full as the last one replaces everything, as always, so a
 * fact the site took down goes with the next full read.
 */
export function factsToKeep<T extends { text: string; sourceUrl: string | null }>(
  previous: T[],
  read: { facts: { text: string }[]; pagesRead: string[]; previousPages: string[]; incomplete?: boolean },
): T[] {
  if (read.incomplete || read.facts.length === 0) return previous;
  if (read.pagesRead.length === 0 || read.pagesRead.length >= read.previousPages.length) return [];
  const reached = new Set(read.pagesRead);
  const told = new Set(read.facts.flatMap((fact) => [dismissKey(fact.text), offerKey(fact.text)]).filter(Boolean));
  return previous
    .filter((fact) => fact.sourceUrl !== null && !reached.has(fact.sourceUrl) && !told.has(dismissKey(fact.text)) && !told.has(offerKey(fact.text)))
    .slice(0, Math.max(0, MAX_SITE_FACTS - read.facts.length));
}

/**
 * Stores what one analysis read. The site's facts are REPLACED (a re-read
 * describes the site as it is now), except by a failed or partial read (see
 * factsToKeep); the customer's own facts are never touched. Google's view and
 * the market stay when this read has none. Questions already answered or
 * skipped are not asked again.
 */
export async function saveSiteSheet(websiteId: string, input: SiteSheetInput, now: Date = new Date()): Promise<void> {
  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ dismissed: businessSheets.dismissedFacts, pagesRead: businessSheets.pagesRead, market: businessSheets.market })
      .from(businessSheets)
      .where(eq(businessSheets.websiteId, websiteId))
      .limit(1);
    const dismissed = new Set(strings(existing?.dismissed));
    const facts = input.incomplete ? [] : input.facts.filter((fact) => !dismissed.has(dismissKey(fact.text)));

    const previous = await tx
      .select({ id: businessFacts.id, text: businessFacts.text, sourceUrl: businessFacts.sourceUrl })
      .from(businessFacts)
      .where(and(eq(businessFacts.websiteId, websiteId), eq(businessFacts.origin, "site")))
      .orderBy(asc(businessFacts.position));
    const kept = factsToKeep(previous, { facts: input.facts, pagesRead: input.pagesRead, previousPages: strings(existing?.pagesRead), incomplete: input.incomplete }).map((fact) => fact.id);
    await tx
      .delete(businessFacts)
      .where(and(eq(businessFacts.websiteId, websiteId), eq(businessFacts.origin, "site"), kept.length > 0 ? notInArray(businessFacts.id, kept) : undefined));
    // After the new ones on the sheet.
    if (kept.length > 0 && facts.length > 0) {
      await tx.update(businessFacts).set({ position: sql`${businessFacts.position} + ${facts.length}` }).where(inArray(businessFacts.id, kept));
    }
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

    const failed = input.incomplete && existing !== undefined;
    const site = {
      // The homepage alone does not know the area the full read found.
      market: (failed ? (existing.market ?? input.market) : input.market) as BusinessMarket | null,
      // A failed read does not count as a smaller site for the next one.
      pagesRead: failed && strings(existing.pagesRead).length > 0 ? strings(existing.pagesRead) : input.pagesRead,
      profileModel: input.profileModel,
      updatedAt: now,
    };
    const view = { competitors: input.competitors, google: input.google };
    const noView = input.google === null && input.competitors.length === 0;
    await tx
      .insert(businessSheets)
      .values({
        websiteId,
        ...site,
        ...view,
        questionsStatus: input.askQuestions ? "asked" : null,
        questionsAskedAt: input.askQuestions ? now : null,
        createdAt: now,
      })
      .onConflictDoUpdate({
        target: businessSheets.websiteId,
        set: {
          ...site,
          // No answer from Google this time: the listing and the local competitors found before still hold.
          ...(noView ? {} : view),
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
