import "server-only";

import { and, asc, desc, eq, inArray, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

import { db } from "@/lib/db";
import { clubOpportunities, clubPosts, clubProfiles, clubRpEvents, clubShowcaseItems } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { listedProfileSql } from "./listing";
import { FOLD_FROM, FOLD_TO, fold, foldedWords, SCOPE_FILTERS, SEARCH_PREVIEW, SEARCH_SCOPES, type ResultScope, type SearchScope, type SearchState } from "./network-search-rules";
import { isPostKind, OPEN_TO_KEYS, type OpenToKey, type OpportunityCategory, type PostKind } from "./post-kinds";
import { card, cardColumns, directoryCategories, type ClubCard } from "./profiles";
import { mentionsToPlain } from "./mention-rules";
import { postTitle } from "./shell-rules";
import { showcaseIcon } from "./showcase";

/**
 * Search Network (16 Dec 2026 design, #search): businesses, posts, open
 * opportunities, growth stories, polls and the products and services members
 * show on their profile, each holding every word of the query. Only visible,
 * listed profiles and live posts; an opportunity its author closed and a
 * showcase that is not shown on the profile are left out. Words compare
 * without accents or capitals (network-search-rules.ts fold). Every list is
 * limited, and a query is at most 80 characters and 6 words.
 */

/** Words of the page a result also answers to ("Partnerships" finds the partnership requests), by key. */
export type SearchLabels = { kinds: Partial<Record<PostKind, string>>; categories: Record<OpportunityCategory, string>; intents: Record<OpenToKey, string> };

export type SearchAuthor = { id: string; handle: string; businessName: string; logoUrl: string | null };
export type PostResult = { id: string; kind: PostKind; title: string; body: string; createdAt: Date; author: SearchAuthor; category: OpportunityCategory | null; location: string | null };
export type ServiceResult = { id: string; title: string; description: string | null; icon: ReturnType<typeof showcaseIcon>; author: SearchAuthor; category: string | null };

export type SearchFound = {
  /** Matches of the query per tab, before the tab's filters. */
  counts: Record<SearchScope, number>;
  /** Results of the current tab with its filters. */
  total: number;
  businesses: ClubCard[];
  posts: PostResult[];
  opportunities: PostResult[];
  growth: PostResult[];
  polls: PostResult[];
  services: ServiceResult[];
  /** What the current tab's filters can choose from. */
  options: { countries: string[]; industries: string[]; authors: { handle: string; name: string }[] };
};

const KINDS: Record<Exclude<ResultScope, "businesses" | "services">, PostKind[]> = { posts: ["post", "intro", "launch"], opportunities: ["opportunity"], growth: ["growth"], polls: ["poll"] };
const POST_SCOPES = ["posts", "opportunities", "growth", "polls"] as const;

const visible = and(eq(clubProfiles.visibility, "visible"), listedProfileSql);
const livePost = and(visible, isNull(clubPosts.removedAt), isNull(clubPosts.deletedAt), sql`(${clubPosts.kind} <> 'opportunity' or ${clubOpportunities.status} = 'open')`);
/** lib/club/showcase.ts showcaseActive, as a condition: the items the profile really shows. */
const shownShowcase = sql`("club_profiles"."blog_profile_id" is not null or exists (select 1 from club_purchases p where p.profile_id = "club_profiles"."id" and p.product = 'showcase' and p.status = 'paid'))`;

const rpOf = sql<number>`coalesce((select sum(e.amount) from ${clubRpEvents} e where e.profile_id = "club_profiles"."id"), 0)`;
const postHeadline = sql`coalesce(${clubPosts.title}, split_part(${clubPosts.body}, ${"\n"}, 1))`;

// The two lists hold letters only (network-search-rules.ts).
const folded = (text: SQL | AnyPgColumn) => sql`translate(lower(coalesce(${text}, '')), ${sql.raw(`'${FOLD_FROM}'`)}, ${sql.raw(`'${FOLD_TO}'`)})`;
const holds = (text: SQL, word: string) => sql`position(${word}::text in ${text}) > 0`;

const businessText = folded(
  sql`concat_ws(' ', ${clubProfiles.businessName}, ${clubProfiles.handle}, ${clubProfiles.category}, ${clubProfiles.description}, ${clubProfiles.country}, ${clubProfiles.websiteUrl},
    (select string_agg(concat_ws(' ', s.title, s.description), ' ') from ${clubShowcaseItems} s where s.profile_id = "club_profiles"."id" and ${shownShowcase}))`,
);
const postText = folded(
  sql`concat_ws(' ', ${clubPosts.title}, ${clubPosts.body}, ${clubOpportunities.location}, ${clubProfiles.businessName}, ${clubProfiles.handle}, ${clubProfiles.category},
    (select pl.options::text from club_polls pl where pl.post_id = "club_posts"."id"))`,
);
const serviceText = folded(sql`concat_ws(' ', ${clubShowcaseItems.title}, ${clubShowcaseItems.description}, ${clubProfiles.businessName}, ${clubProfiles.handle}, ${clubProfiles.category}, ${clubProfiles.country})`);

/** The keys whose label holds the word. */
function keysWith<K extends string>(labels: Partial<Record<K, string>>, word: string): K[] {
  return (Object.entries(labels) as [K, string][]).filter(([, label]) => fold(label).includes(word)).map(([key]) => key);
}

const opensTo = (keys: readonly string[]) =>
  sql`exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(${clubProfiles.openTo}) = 'array' then ${clubProfiles.openTo} else '[]'::jsonb end) as o(value) where o.value in (${sql.join(
    keys.map((key) => sql`${key}`),
    sql`, `,
  )}))`;

function businessMatch(words: string[], labels: SearchLabels): SQL[] {
  return words.map((word) => {
    const intents = keysWith(labels.intents, word);
    return intents.length ? sql`(${holds(businessText, word)} or ${opensTo(intents)})` : holds(businessText, word);
  });
}

function postMatch(words: string[], labels: SearchLabels): SQL[] {
  return words.map((word) => {
    const kinds = keysWith(labels.kinds, word);
    const categories = keysWith(labels.categories, word);
    return or(holds(postText, word), kinds.length ? inArray(clubPosts.kind, kinds) : undefined, categories.length ? inArray(clubOpportunities.category, categories) : undefined)!;
  });
}

/** Design nsRank: the headline first (exact, holding the phrase, each word), then the business's name. */
function rankOf(title: SQL, name: SQL, words: string[]): SQL<number> {
  const phrase = words.join(" ");
  const each = words.map((word) => sql`(case when ${holds(title, word)} then 5 else 0 end)`);
  return sql<number>`((case when ${title} = ${phrase}::text then 100 when ${holds(title, phrase)} then 40 else 0 end) + (case when ${name} = ${phrase}::text then 30 when ${holds(name, phrase)} then 15 else 0 end) + ${sql.join(each, sql` + `)})`;
}

const authorColumns = { authorId: clubProfiles.id, handle: clubProfiles.handle, businessName: clubProfiles.businessName, logoUrl: clubProfiles.logoUrl };
const n = sql<number>`count(*)::int`;

export async function searchEverything(state: SearchState, labels: SearchLabels, executor: Executor = db): Promise<SearchFound> {
  const words = foldedWords(state.q);
  const { scope, filters } = state;
  const asks = (one: ResultScope) => scope === "all" || scope === one;
  const limit = scope === "all" ? SEARCH_PREVIEW : state.limit;

  const businessWhere = and(visible, ...businessMatch(words, labels));
  const postWhere = and(livePost, ...postMatch(words, labels));
  const serviceWhere = and(visible, shownShowcase, ...words.map((word) => holds(serviceText, word)));

  const [[businessCount], kindCounts, [serviceCount]] = await Promise.all([
    executor.select({ n }).from(clubProfiles).where(businessWhere),
    executor
      .select({ kind: clubPosts.kind, n })
      .from(clubPosts)
      .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
      .leftJoin(clubOpportunities, eq(clubOpportunities.postId, clubPosts.id))
      .where(postWhere)
      .groupBy(clubPosts.kind),
    executor.select({ n }).from(clubShowcaseItems).innerJoin(clubProfiles, eq(clubProfiles.id, clubShowcaseItems.profileId)).where(serviceWhere),
  ]);
  const counts = Object.fromEntries(SEARCH_SCOPES.map((one) => [one, 0])) as Record<SearchScope, number>;
  counts.businesses = Number(businessCount?.n ?? 0);
  counts.services = Number(serviceCount?.n ?? 0);
  for (const row of kindCounts) {
    const one = POST_SCOPES.find((name) => (KINDS[name] as string[]).includes(row.kind));
    if (one) counts[one] += Number(row.n);
  }
  counts.all = SEARCH_SCOPES.reduce((sum, one) => (one === "all" ? sum : sum + counts[one]), 0);

  const businesses = async (): Promise<ClubCard[]> => {
    if (!asks("businesses") || counts.businesses === 0) return [];
    const rows = await executor
      .select(cardColumns)
      .from(clubProfiles)
      .where(and(businessWhere, ...businessFilters(filters)))
      .orderBy(...(words.length ? [desc(rankOf(folded(clubProfiles.businessName), folded(clubProfiles.handle), words))] : []), desc(rpOf), asc(clubProfiles.businessName), asc(clubProfiles.id))
      .limit(limit);
    return rows.map(card);
  };

  const posts = async (one: (typeof POST_SCOPES)[number]): Promise<PostResult[]> => {
    if (!asks(one) || counts[one] === 0) return [];
    const rows = await executor
      .select({ id: clubPosts.id, kind: clubPosts.kind, title: clubPosts.title, body: clubPosts.body, createdAt: clubPosts.createdAt, ...authorColumns, category: clubOpportunities.category, location: clubOpportunities.location })
      .from(clubPosts)
      .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
      .leftJoin(clubOpportunities, eq(clubOpportunities.postId, clubPosts.id))
      .where(and(postWhere, inArray(clubPosts.kind, KINDS[one]), ...postFilters(filters)))
      .orderBy(...(words.length ? [desc(rankOf(folded(postHeadline), folded(clubProfiles.businessName), words))] : []), desc(clubPosts.createdAt), desc(clubPosts.id))
      .limit(limit);
    return rows.map((row) => ({
      id: row.id,
      kind: isPostKind(row.kind) ? row.kind : "post",
      // A picture alone has no words: its author names it.
      title: row.title || postTitle(row.body) || row.businessName,
      // A post without a headline shows its first line as one, so only what follows is its text.
      body: mentionsToPlain(row.title ? row.body : row.body.trim().split("\n").slice(1).join("\n").trim()),
      createdAt: row.createdAt,
      author: { id: row.authorId, handle: row.handle, businessName: row.businessName, logoUrl: row.logoUrl },
      category: (row.category as OpportunityCategory | null) ?? null,
      location: row.location,
    }));
  };

  const services = async (): Promise<ServiceResult[]> => {
    if (!asks("services") || counts.services === 0) return [];
    const rows = await executor
      .select({ id: clubShowcaseItems.id, title: clubShowcaseItems.title, description: clubShowcaseItems.description, icon: clubShowcaseItems.icon, ...authorColumns, category: clubProfiles.category })
      .from(clubShowcaseItems)
      .innerJoin(clubProfiles, eq(clubProfiles.id, clubShowcaseItems.profileId))
      .where(and(serviceWhere, ...authorFilter(filters)))
      .orderBy(...(words.length ? [desc(rankOf(folded(clubShowcaseItems.title), folded(clubProfiles.businessName), words))] : []), asc(clubProfiles.businessName), asc(clubShowcaseItems.position), asc(clubShowcaseItems.id))
      .limit(limit);
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      description: row.description,
      icon: showcaseIcon(row.icon),
      author: { id: row.authorId, handle: row.handle, businessName: row.businessName, logoUrl: row.logoUrl },
      category: row.category,
    }));
  };

  /** With filters on, the tab's total is counted again; without, it is the tab's count. */
  const total = async (): Promise<number> => {
    if (!SCOPE_FILTERS[scope].some((name) => filters[name]) || counts[scope] === 0) return counts[scope];
    const [row] =
      scope === "businesses"
        ? await executor.select({ n }).from(clubProfiles).where(and(businessWhere, ...businessFilters(filters)))
        : scope === "services"
          ? await executor.select({ n }).from(clubShowcaseItems).innerJoin(clubProfiles, eq(clubProfiles.id, clubShowcaseItems.profileId)).where(and(serviceWhere, ...authorFilter(filters)))
          : await executor
              .select({ n })
              .from(clubPosts)
              .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
              .leftJoin(clubOpportunities, eq(clubOpportunities.postId, clubPosts.id))
              .where(and(postWhere, inArray(clubPosts.kind, KINDS[scope as (typeof POST_SCOPES)[number]]), ...postFilters(filters)));
    return Number(row?.n ?? 0);
  };

  const [found, foundPosts, opportunities, growth, polls, foundServices, all, options] = await Promise.all([
    businesses(),
    posts("posts"),
    posts("opportunities"),
    posts("growth"),
    posts("polls"),
    services(),
    total(),
    filterOptions(scope, executor),
  ]);
  return { counts, total: all, businesses: found, posts: foundPosts, opportunities, growth, polls, services: foundServices, options };
}

function authorFilter(filters: SearchState["filters"]): SQL[] {
  return filters.author ? [eq(clubProfiles.handle, filters.author.toLowerCase())] : [];
}

function businessFilters(filters: SearchState["filters"]): SQL[] {
  return [
    ...(filters.country ? [eq(clubProfiles.country, filters.country)] : []),
    ...(filters.industry ? [eq(clubProfiles.category, filters.industry)] : []),
    ...((OPEN_TO_KEYS as readonly string[]).includes(filters.intent ?? "") ? [opensTo([filters.intent!])] : []),
  ];
}

function postFilters(filters: SearchState["filters"]): SQL[] {
  return [...authorFilter(filters), ...(filters.format ? [eq(clubPosts.kind, filters.format)] : []), ...(filters.category ? [eq(clubOpportunities.category, filters.category)] : [])];
}

/** What the tab's filters offer: only countries, industries and authors that have something to show. */
async function filterOptions(scope: SearchScope, executor: Executor): Promise<SearchFound["options"]> {
  const none = { countries: [], industries: [], authors: [] };
  if (scope === "businesses") {
    const [countries, industries] = await Promise.all([
      executor
        .selectDistinct({ country: clubProfiles.country })
        .from(clubProfiles)
        .where(and(visible, isNotNull(clubProfiles.country), sql`btrim(${clubProfiles.country}) <> ''`))
        .orderBy(asc(clubProfiles.country))
        .limit(200),
      directoryCategories(executor),
    ]);
    return { ...none, countries: countries.map((row) => row.country).filter((value): value is string => Boolean(value)), industries: industries.sort((a, b) => a.localeCompare(b)) };
  }
  if (!SCOPE_FILTERS[scope].includes("author")) return none;
  const author = { handle: clubProfiles.handle, name: clubProfiles.businessName };
  const authors =
    scope === "services"
      ? await executor.selectDistinct(author).from(clubShowcaseItems).innerJoin(clubProfiles, eq(clubProfiles.id, clubShowcaseItems.profileId)).where(and(visible, shownShowcase)).orderBy(asc(clubProfiles.businessName)).limit(200)
      : await executor
          .selectDistinct(author)
          .from(clubPosts)
          .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
          .leftJoin(clubOpportunities, eq(clubOpportunities.postId, clubPosts.id))
          .where(and(livePost, inArray(clubPosts.kind, KINDS[scope as (typeof POST_SCOPES)[number]])))
          .orderBy(asc(clubProfiles.businessName))
          .limit(200);
  return { ...none, authors };
}
