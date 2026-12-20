import { anthropic, isAiConfigured, MODELS } from "@/lib/ai/client";
import { QUICK_EFFORT, THINKING_ROOM } from "@/lib/ai/thinking";
import { tokensOf, type OnUsage } from "@/lib/ai/tokens";
import { cleanDashes, dashRuleFor, NO_DASH_RULE } from "@/lib/articles/dashes";
import { articlesOnDay, DAY_MS } from "@/lib/keywords/cadence";
import type { KeywordCluster } from "@/lib/keywords/cluster";
import { safeTitle, titleLanguage, titleVerdict, type TitleVerdict } from "@/lib/keywords/title-language";
import { OTHER_TOPIC } from "@/lib/keywords/topic-fit";
import { normalizeTerm } from "@/lib/keywords/variants";

/**
 * Turns clusters into a dated content plan.
 *
 * This is the screen a customer judges the product on: they see a month of
 * planned articles rather than a spreadsheet of keywords. Everything is a
 * suggestion — titles are editable, items can be rescheduled or removed.
 */

export type PlannedArticle = {
  title: string;
  targetKeyword: string;
  intent: string | null;
  clusterName: string;
  scheduledFor: Date;
};

/** How scheduleDates lays the topics out; see there. */
export type ScheduleOptions = {
  perMonth?: number;
  occupied?: Date[];
  /** Days from one topic to the next: 1, or Free's week. */
  everyDays?: number;
  /** With everyDays above 1: the first day a topic may have. */
  notBefore?: Date;
  /** Starter: the very days its articles come on (cadence.ts spreadDays), in place of one every `everyDays`. */
  onDays?: { days: Date[]; gapDays: number };
  /** The day of the allowance month planning starts on. */
  firstDay?: number;
  /**
   * The website's articles-per-day limit (lib/publishing/daily-cap.ts), when
   * it has one: a day never holds more topics than the scheduler may write.
   * Without it a large allowance with a limit of 1 a day planned a dozen
   * topics a day, three hours apart, that were then written one a day and
   * sat overdue (production, 1 Dec 2026).
   */
  perDay?: number | null;
  /**
   * The Free 3-article flow (lib/plans/free-flow.ts): about thirty titles
   * from Free's ten search terms, so a keyword may be planned again with a
   * different angle (repeatSlots) once every keyword has its first article.
   */
  repeatKeywords?: boolean;
};

const SCHEMA = {
  type: "object",
  properties: {
    articles: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: {
            type: "string",
            description:
              "Article headline a person would click. Includes the target keyword naturally.",
          },
          targetKeyword: {
            type: "string",
            description: "The pillar keyword this article targets, verbatim.",
          },
        },
        required: ["title", "targetKeyword"],
        additionalProperties: false,
      },
    },
  },
  required: ["articles"],
  additionalProperties: false,
} as const;

const SYSTEM = `You write article titles for an SEO content calendar.

Rules:
- Each title targets exactly one supplied keyword, used naturally - never
  stuffed or repeated.
- Titles are specific and useful: "Teeth Whitening in Dublin: Costs and Options"
  rather than "Everything About Teeth Whitening".
- 50-65 characters where possible, so the title is not truncated in results.
- No clickbait, no invented statistics, no year numbers unless the keyword has one.
- Fit each title to what the person searching the keyword wants: a
  collection when it asks for examples, ideas, wishes, quotes or templates
  ("50 Birthday Wishes for a Colleague"), steps for a "how to", a comparison
  for "best" or "vs", a cost guide for "price" or "cost". Vary the format
  across the set only where the keywords allow it.
- Return one article per supplied keyword, in the order given.
- Several keywords may belong to the same topic. When they do, each title must
  answer a DIFFERENT question - a cost guide, a how-to and a comparison, not
  three rewordings of one article. Two titles that would produce the same
  article are a failure.
- ${NO_DASH_RULE}`;

/**
 * Said only when keywords are listed more than once (repeatKeywords): one
 * article per LISTING, each a different angle, so a repeated keyword does
 * not come back as the same article.
 */
const REPEAT_NOTE = `Some keywords are listed more than once. Return one article per listing, in the order given, with the same targetKeyword each time - and give every listing of a keyword a clearly different angle (a how-to, a cost guide, a comparison, mistakes to avoid, a checklist...). Two listings of one keyword must never produce the same article.`;

/**
 * The language the titles are written in, said in so many words.
 *
 * It never was: the planner saw the keywords and guessed, and 5 of 84 titles
 * on websites in other languages came back in English (December 2026). The
 * website's CONTENT language decides, not its country: an English shop in
 * Germany gets English titles, whatever language a keyword is in.
 */
export function languageRule(language: string | null | undefined): string {
  const name = titleLanguage(language);
  if (!name) return "Language: write each title in the language its keyword is written in.";
  return `Language: write every title in ${name}. The website and its articles are in ${name}, whatever country it is in and even where a keyword holds words of another language: keep such a keyword recognisable, and write the rest of the title in ${name}. targetKeyword stays exactly as supplied.`;
}

/** What the language check did with a plan's titles, for the caller's log and cost record. */
export type TitleCheck = {
  language: string;
  titles: number;
  /** Titles asked for again, in one extra call. */
  retried: number;
  /** Titles made from the keyword instead, as none came back in the right language. */
  replaced: number;
  /** Safer rules only (planCalendar `guarded`): topics left out, as no title could be made for them in the language. */
  dropped?: number;
  usage: { inputTokens: number; outputTokens: number };
};

type DraftTitle = { keyword: string; title: string };

const RETRY_SCHEMA = {
  type: "object",
  properties: {
    titles: {
      type: "array",
      items: {
        type: "object",
        properties: { n: { type: "integer", description: "The title's number." }, title: { type: "string" } },
        required: ["n", "title"],
        additionalProperties: false,
      },
    },
  },
  required: ["titles"],
  additionalProperties: false,
} as const;

/** One call for the few titles in doubt. Null when it fails: the plan never does because of it. */
async function askAgain(titles: DraftTitle[], language: string, model: string) {
  try {
    const response = await anthropic.messages
      .stream({
        model,
        max_tokens: 500 + titles.length * 250 + THINKING_ROOM,
        system: `You check the language of article titles for a website written in ${language}. Every title must read as natural ${language}.

- A title that is in another language: write it again in ${language}, with the same angle and its search keyword recognisable in it, 50-65 characters where possible.
- A title that is already in ${language}: return it exactly as it is. Names of places, brands and dishes, and borrowed words ${language} speakers use, do not make it another language.
- Return every title by its number.
- ${NO_DASH_RULE}`,
        output_config: { effort: QUICK_EFFORT, format: { type: "json_schema", schema: RETRY_SCHEMA } },
        messages: [
          {
            role: "user",
            content: [titles.map((item, index) => `${index + 1}. ${item.title} (search keyword: ${item.keyword})`).join("\n"), dashRuleFor(language)].filter(Boolean).join("\n\n"),
          },
        ],
      })
      .finalMessage();
    const usage = { inputTokens: response.usage?.input_tokens ?? 0, outputTokens: response.usage?.output_tokens ?? 0 };
    const block = response.content.find((item) => item.type === "text");
    const answers = new Map<number, string>();
    if (response.stop_reason === "end_turn" && block?.type === "text") {
      const parsed = JSON.parse(block.text) as { titles?: unknown };
      for (const item of Array.isArray(parsed.titles) ? parsed.titles : []) {
        const { n, title } = (item ?? {}) as { n?: unknown; title?: unknown };
        if (typeof n === "number" && typeof title === "string" && title.trim()) answers.set(n - 1, title);
      }
    }
    return { answers, usage };
  } catch {
    return null;
  }
}

/**
 * The title kept, of the planner's first answer and its second.
 *
 * A false alarm must not cost a good title, so the second answer is a vote
 * too: returned unchanged, the title stays, unless the words leave no doubt.
 * With no second answer only a doubt is given the benefit of it.
 */
export function settledTitle(
  first: { title: string; verdict: TitleVerdict },
  second: { title: string; verdict: TitleVerdict } | null,
): string | null {
  if (!second) return first.verdict === "doubt" || first.verdict === "ok" ? first.title : null;
  if (second.verdict === "ok" || second.verdict === "doubt") return second.title;
  return second.verdict === "likely" && second.title === first.title ? first.title : null;
}

/**
 * The plan's titles, every one in the website's language (title-language.ts):
 * the ones in doubt asked for once more, together, and what still is in
 * another language made from its keyword instead. Nothing is asked when all
 * of them pass, which is nearly always.
 */
async function inLanguage(drafts: DraftTitle[], options: { language?: string | null; brandName?: string | null; model: string }): Promise<{ titles: string[]; check: TitleCheck | null }> {
  const titles = drafts.map((draft) => draft.title);
  const language = titleLanguage(options.language);
  if (!language) return { titles, check: null };
  const verdictOf = (draft: DraftTitle) => titleVerdict(draft.title, language, { keyword: draft.keyword, brandName: options.brandName });

  const verdicts = drafts.map(verdictOf);
  const open = drafts.map((_, index) => index).filter((index) => verdicts[index] !== "ok");
  const check: TitleCheck = { language, titles: drafts.length, retried: open.length, replaced: 0, usage: { inputTokens: 0, outputTokens: 0 } };
  if (open.length === 0) return { titles, check };

  const again = await askAgain(open.map((index) => drafts[index]), language, options.model);
  if (again) check.usage = again.usage;
  for (const [position, index] of open.entries()) {
    const answer = again?.answers.get(position);
    const title = answer === undefined ? null : cleanDashes(answer.trim(), { kind: "title", language: options.language }).slice(0, 200);
    const second = title ? { title, verdict: verdictOf({ ...drafts[index], title }) } : null;
    const kept = settledTitle({ title: drafts[index].title, verdict: verdicts[index] }, second);
    if (kept === null) check.replaced += 1;
    titles[index] = kept ?? safeTitle(drafts[index].keyword, language);
  }
  return { titles, check };
}

/**
 * Fills consecutive days, several per day where the plan allows it.
 *
 * This used to spread the month's allowance evenly — `30 / count` days apart —
 * which left a five-article plan showing one article every six days and five
 * empty boxes between each. The calendar is the screen a customer judges the
 * product on, and a mostly empty month reads as a product that is not working.
 *
 * So: start TODAY, fill every day in order, and put more than one on a day
 * only when the monthly allowance is larger than a month - then spread so the
 * month's articles last all 30 days (lib/keywords/cadence.ts: Scale's 100 is
 * 4, 3, 3, 4, ... rather than four a day until day 25). A plan with fewer
 * articles than days simply runs out partway through the month rather than
 * rationing itself across it — an article a day for a fortnight is a better
 * start than one a week forever, and the next month's research refills it.
 *
 * THE FIRST ITEM IS DATED NOW, not tomorrow. It used to start a day out so
 * that nothing was ever "already overdue" — but overdue was the wrong thing
 * to optimise for. The effect was that a customer who paid at 11am had an
 * empty calendar until the 6am cron the following morning: nineteen hours of
 * nothing, on the screen they judge the product by. The client put it
 * plainly: "we want it like instant, in this way people can start using
 * instantly this feature".
 *
 * Dating the first slot now costs nothing downstream. The scheduler already
 * queues anything due inside its look-ahead window, and generate-article
 * already publishes rather than holds an article whose date is today — see
 * its startOfDay comparison. So "due now" simply means the first article is
 * written on the first run instead of the second.
 *
 * A RE-PLAN FILLS AROUND WHAT IT KEEPS. Re-planning mid-month keeps every
 * item that already has an article, and plans only the month's remaining
 * allowance (lib/keywords/replan.ts). Two things follow:
 *
 *  - `perMonth` is the plan's own monthly allowance, passed in. Derived from
 *    `count` it would be the remainder's rate instead, so a Scale site with
 *    40 of its 100 left would drop from three or four a day to one or two.
 *  - `occupied` holds the dates of the kept items. A day already holding its
 *    share of them is skipped, so today's published article and the drafts
 *    written ahead are not doubled up with new topics.
 *
 * ON FREE the topics are a week apart (`everyDays`, cadence.ts
 * FREE_DAYS_PER_ARTICLE), the first on the day the next article may be started
 * (`notBefore`): the calendar shows the pace the articles are written at
 * (client, 2026-11-24). Never closer than that to a kept item either.
 *
 * `firstDay` is the day of the allowance month planning starts on, so a plan
 * above 30 a month has the same share on a day here and in the scheduler.
 */
export function scheduleDates(
  count: number,
  from: Date = new Date(),
  options: ScheduleOptions = {},
): Date[] {
  if (count <= 0) return [];

  const everyDays = options.everyDays ?? 1;
  if (everyDays > 1) return spacedDates(count, from, everyDays, options);

  // Without the plan's allowance, `count` is taken to be the whole month.
  const perMonth = options.perMonth ?? count;

  // Kept items per day, keyed the same local way the dates below are built.
  const dayKey = (date: Date) =>
    `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  const taken = new Map<string, number>();
  for (const date of options.occupied ?? []) {
    taken.set(dayKey(date), (taken.get(dayKey(date)) ?? 0) + 1);
  }

  const dates: Date[] = [];
  // Day 0 is today. See the note above on why this is not `+ 1`.
  for (let day = 0; dates.length < count; day += 1) {
    const base = new Date(from);
    base.setDate(base.getDate() + day);
    const cap = options.perDay && options.perDay > 0 ? options.perDay : Infinity;
    const share = Math.min(articlesOnDay(perMonth, (options.firstDay ?? 0) + day), cap);

    for (
      let position = taken.get(dayKey(base)) ?? 0;
      position < share && dates.length < count;
      position += 1
    ) {
      const date = new Date(base);
      /**
       * Staggered through the working day when several share a date, so the
       * order within a day is stable and a reader can tell them apart.
       */
      /*
        Inside the working day: three hours apart up to five a day (09:00 to
        21:00), evenly over those twelve hours above that. It was always three
        hours apart, so a sixth topic landed after midnight - on the next
        day's date, beside that day's own.
      */
      if (share <= 5) date.setHours(9 + position * 3, 0, 0, 0);
      else date.setHours(9, Math.floor((position * 12 * 60) / share), 0, 0);

      /**
       * Never dated later today than it already is.
       *
       * The stagger puts articles at 09:00, 12:00, 15:00 — so a customer who
       * signs up at 16:00 would have every one of today's slots in the past
       * hours of the same day, and the "instant" first article would sit
       * waiting for a time that had already gone. Pulled back to `from` when
       * that happens, which is the moment they paid.
       *
       * Only ever applies to day 0: tomorrow's 09:00 is always ahead of now.
       */
      dates.push(date.getTime() < from.getTime() ? new Date(from) : date);
    }
  }

  return dates;
}

/** One topic every `everyDays` days: scheduleDates for a plan slower than one a day (Free). */
function spacedDates(count: number, from: Date, everyDays: number, options: ScheduleOptions): Date[] {
  const apart = options.onDays?.gapDays ?? everyDays;
  // The first of the days its articles come on, from `day`; past the list, and on Free, `day` itself.
  const onDay = (day: Date) => options.onDays?.days.find((listed) => daysBetween(listed, day) >= 0) ?? day;
  const startOfDay = (date: Date) => {
    const day = new Date(date);
    day.setHours(0, 0, 0, 0);
    return day;
  };
  const daysBetween = (a: Date, b: Date) => Math.round((startOfDay(a).getTime() - startOfDay(b).getTime()) / DAY_MS);
  const occupied = [...(options.occupied ?? [])].sort((a, b) => a.getTime() - b.getTime());

  const dates: Date[] = [];
  let day = startOfDay(options.notBefore && options.notBefore > from ? options.notBefore : from);
  while (dates.length < count) {
    day = startOfDay(onDay(day));
    const clash = occupied.find((kept) => Math.abs(daysBetween(kept, day)) < apart);
    const base = new Date(clash ?? day);
    if (clash) {
      base.setDate(base.getDate() + apart);
      day = startOfDay(base);
      continue;
    }
    const date = new Date(base);
    date.setHours(9, 0, 0, 0);
    dates.push(date.getTime() < from.getTime() ? new Date(from) : date);
    day = new Date(base);
    // Past the listed days the usual distance, within them the next listed day.
    day.setDate(day.getDate() + (options.onDays && options.onDays.days.some((listed) => daysBetween(listed, base) > 0) ? apart : everyDays));
  }
  return dates;
}

/** The most existing titles shown to the planner: the newest first, enough to know the blog. */
export const EXISTING_TITLES_SHOWN = 80;

/**
 * The articles the site already has, for the planner (client, 2026-10-20:
 * "come with a new article idea"): a new title must not be one of them, or
 * the same article in other words. Wrapped, so text in a title is never read
 * as an instruction.
 */
export function existingSection(titles: string[]): string {
  const unique = [...new Set(titles.map((title) => title.replace(/\s+/g, " ").trim()).filter(Boolean))].slice(0, EXISTING_TITLES_SHOWN);
  if (unique.length === 0) return "";
  return [
    "The website already has these articles. Do not plan any of them again, nor the same article in other words: give each keyword an angle these do not cover.",
    "<existing_articles>",
    ...unique.map((title) => `- ${title.replace(/<\/?existing_articles>/gi, "")}`),
    "</existing_articles>",
  ].join("\n");
}

type Slot = { cluster: KeywordCluster; keyword: string };

/** Of the month's articles, at most one in this many targets a keyword for professionals. */
export const PROFESSIONAL_EVERY = 5;

/**
 * The keywords the month's articles target, in calendar order.
 *
 * Keywords for professionals (quality v2, lib/keywords/topic-fit.ts: about
 * the business's craft, searched by the trade rather than its customers) are
 * kept for expertise but planned sparingly - owner decision 2026-12-01: at
 * most one article in PROFESSIONAL_EVERY, never the first, and only after the
 * buyer topics have had their place. They take every fifth slot (5th, 10th,
 * ...); with too few buyer keywords for that, the plan is shorter rather than
 * fuller of them. A site whose keywords are ALL for professionals still gets
 * a plan of them: no plan at all is worse.
 */
export function dealSlots(clusters: KeywordCluster[], limit: number, professional?: Set<string>): Slot[] {
  const all = roundRobin(clusters, professional?.size ? Number.POSITIVE_INFINITY : limit);
  if (!professional?.size) return all.slice(0, limit);
  const isPro = (slot: Slot) => professional.has(normalizeTerm(slot.keyword));
  const buyer = all.filter((slot) => !isPro(slot));
  const pro = all.filter(isPro);
  if (buyer.length === 0) return pro.slice(0, limit);

  const out: Slot[] = [];
  let b = 0;
  let q = 0;
  while (out.length < limit) {
    const proTurn = (out.length + 1) % PROFESSIONAL_EVERY === 0;
    if (proTurn && q < pro.length) out.push(pro[q++]);
    else if (!proTurn && b < buyer.length) out.push(buyer[b++]);
    else break;
  }
  return out;
}

/** How many titles one keyword may get when keywords are repeated (ScheduleOptions.repeatKeywords). */
export const MAX_ANGLES_PER_KEYWORD = 3;

/**
 * The slots dealt again, in the same order, up to `limit`: each keyword
 * comes back for another angle once every keyword has had its turn, at most
 * MAX_ANGLES_PER_KEYWORD times in all.
 */
export function repeatSlots<T>(slots: readonly T[], limit: number, maxPerKeyword = MAX_ANGLES_PER_KEYWORD): T[] {
  if (slots.length === 0) return [];
  const out = slots.slice(0, limit);
  for (let pass = 1; pass < maxPerKeyword && out.length < limit; pass += 1) {
    for (const slot of slots) {
      if (out.length >= limit) break;
      out.push(slot);
    }
  }
  return out;
}

/** Every cluster's keywords dealt round-robin (see below), up to `max`. */
function roundRobin(clusters: KeywordCluster[], max: number): Slot[] {
  const slots: Slot[] = [];

  for (let depth = 0; slots.length < max; depth += 1) {
    const before = slots.length;

    for (const cluster of clusters) {
      if (slots.length >= max) break;

      /*
        Depth 0 is the pillar. Deeper passes take the cluster's other terms in
        order, so the second article targets its strongest supporting keyword.
        `terms` includes the pillar, so it is filtered out to avoid planning
        the same keyword twice.
      */
      const supporting = cluster.terms.filter(
        (term) => term.toLowerCase() !== cluster.pillarKeyword.toLowerCase(),
      );
      const keyword =
        depth === 0 ? cluster.pillarKeyword : supporting[depth - 1];

      // This cluster has no keyword left at this depth; others may.
      if (!keyword) continue;

      slots.push({ cluster, keyword });
    }

    /*
      A full pass that added nothing means every cluster is exhausted — the
      keywords genuinely do not support a plan this size. Stopping here is
      what prevents an infinite loop, and the shorter calendar is the honest
      outcome: padding it would mean inventing keywords nobody searches for.
    */
    if (slots.length === before) break;
  }

  return slots;
}

export async function planCalendar(
  clusters: KeywordCluster[],
  limit: number,
  intentByTerm: Map<string, string> = new Map(),
  /**
   * The plan's monthly allowance and the kept items' dates (see
   * scheduleDates), and the titles the site and RepGet already have, which
   * the new ones must not repeat (lib/sites/covered.ts).
   */
  schedule: ScheduleOptions & {
    existingTitles?: string[];
    /**
     * The website's content language: every title is written in it (languageRule)
     * and checked (title-language.ts), and its grammatical dashes stay
     * (lib/articles/dashes.ts).
     */
    language?: string | null;
    /** Left out of the language check: a brand's words belong to no language. */
    brandName?: string | null;
    /** Told what the language check did, when the language is known. */
    onTitleCheck?: (check: TitleCheck) => void;
    /** MODELS.GENERATION unless given: Opus 5.5 for a website on the quality switch (QUALITY_WRITER_MODEL). */
    model?: string;
    /** Quality v2: normalised keywords for professionals, planned at most one in PROFESSIONAL_EVERY (dealSlots). */
    professional?: Set<string>;
    /** The safer article rules (lib/articles/article-guard.ts): a bare search term is never a title, and a made-up one is checked too (finalTitles). */
    guarded?: boolean;
    onUsage?: OnUsage;
  } = {},
): Promise<PlannedArticle[]> {
  if (!isAiConfigured()) {
    throw new Error("ANTHROPIC_API_KEY is not set");
  }
  if (clusters.length === 0 || limit <= 0) return [];

  /**
   * One slot per article the plan pays for, spread across the topics.
   *
   * This was `clusters.slice(0, limit)` — one article per topic, so the plan
   * could never be larger than the number of topics research happened to
   * produce. Clustering aims for 5-15, so a Grow customer paying for 30
   * articles got 11, and a Scale customer paying for 100 got the same 11.
   * The allowance was a ceiling that nothing ever reached.
   *
   * Slots are dealt ROUND-ROBIN rather than filling each topic in turn: the
   * clusters arrive ranked, so pass one gives every topic its pillar article,
   * pass two adds a second angle to each, and so on. A plan that runs out
   * partway therefore covers the most topics it can, instead of exhausting
   * the first topic before the second is touched.
   *
   * Each extra slot targets a DIFFERENT supporting keyword from the same
   * cluster, which is what keeps the articles distinct — three articles on
   * three real search terms, not three rewrites of one. A topic is only
   * revisited once every other topic has had a slot at that depth, and never
   * beyond the keywords it actually holds.
   */
  const dealt = dealSlots(clusters, limit, schedule.professional);
  const slots = schedule.repeatKeywords ? repeatSlots(dealt, limit) : dealt;
  const repeated = slots.length > dealt.length;

  if (slots.length === 0) return [];

  /**
   * Room for one title per slot, not a fixed ceiling.
   *
   * THIS IS WHY THE CONTENT CALENDAR WAS EMPTY. max_tokens was a flat 2000,
   * but the output scales with the plan: a Grow customer's 30 real keywords
   * produced 2,799 tokens of JSON, so the response stopped at exactly 2000
   * with stop_reason "max_tokens", mid-string. JSON.parse then threw
   * "Unterminated string in JSON at position 2130", the whole research run
   * failed after its retries, and the customer was left with keywords and
   * clusters stored but nothing on the calendar - hours after signing up.
   *
   * Measured rather than guessed, by sweeping the budget against the exact
   * keywords that failed. 30 slots came back at 3,067 / 3,474 / 3,807 output
   * tokens on budgets of 5k / 6k / 8k - and truncated at 4,000.
   *
   * THE OUTPUT IS NOT A FIXED SIZE. Those numbers are the lesson: given more
   * room the model writes longer titles, so a budget set just above one
   * observed run truncates the next. My first attempt at this fix used 120
   * per slot, which computed 3,600 for the same 30 articles and failed again
   * exactly as before.
   *
   * So 250 per slot is deliberate headroom rather than a fitted estimate -
   * about double the worst run measured. Unused tokens cost nothing; only
   * generated ones are billed, and a truncated response costs the full
   * budget AND produces nothing.
   *
   * The floor covers a small plan, where the per-slot figure alone is too
   * tight for the JSON wrapper. The ceiling is a cost guard: the largest
   * plan lands near it, and anything beyond is a bug rather than a plan.
   */
  // Plus room for the thinking Opus 5.5 always does (lib/ai/client.ts QUICK_EFFORT).
  const maxTokens = Math.min(Math.max(slots.length * 250, 4000), 32000) + THINKING_ROOM;

  /*
    STREAMED, not messages.create. The Anthropic SDK refuses a non-streaming
    request whose max_tokens could take over ten minutes to generate - about
    21,000 tokens - and throws before sending it. With enough keywords the
    budget above reaches its 32,000 cap, so every keyword research run for a
    site with ~90+ keywords failed at this step ("Streaming is required for
    operations that may take longer than 10 minutes"), and no content plan
    was ever built. Streaming lifts that guard; the answer itself is small,
    so it finishes in well under a minute either way. finalMessage() returns
    the same Message that create() did.
  */
  const response = await anthropic.messages
    .stream({
      model: schedule.model ?? MODELS.GENERATION,
      max_tokens: maxTokens,
      /*
        As little thinking as the model allows. Sonnet 5 thinks by default,
        and the thinking counts against max_tokens: on 289 real keywords it
        filled the whole 32,000-token budget and ran 279 seconds without
        ever finishing the answer, which itself is about 4,000 tokens, so it
        ran with thinking off (32 seconds, the terms placed just as well).
        Opus 5.5 (2026-12-01) cannot turn thinking off - a request that
        tries gets a 400 - so it runs at the lowest effort, which keeps the
        thinking short, with THINKING_ROOM added to the budget.
      */
      system: SYSTEM,
      output_config: { effort: QUICK_EFFORT, format: { type: "json_schema", schema: SCHEMA } },
      messages: [
        {
          role: "user",
          content: [
            slots.map((slot) => `${slot.keyword} (topic: ${slot.cluster.name})`).join("\n"),
            repeated ? REPEAT_NOTE : "",
            existingSection(schedule.existingTitles ?? []),
            languageRule(schedule.language),
            dashRuleFor(schedule.language),
          ]
            .filter(Boolean)
            .join("\n\n"),
        },
      ],
    })
    .finalMessage();
  schedule.onUsage?.(tokensOf(response));

  if (response.stop_reason === "refusal") {
    throw new Error("The model declined to plan this calendar");
  }

  /**
   * Truncation, named for what it is.
   *
   * Without this the half-written JSON fell through to JSON.parse below and
   * surfaced as "Unterminated string in JSON at position 2130" - an error
   * that says nothing about the cause and sent me looking at the parser
   * rather than at the token budget. If the budget above is ever wrong again,
   * this is the line that says so.
   */
  if (response.stop_reason === "max_tokens") {
    throw new Error(
      `Calendar planning ran out of room: ${slots.length} articles needed more than ${maxTokens} tokens`,
    );
  }

  const block = response.content.find((item) => item.type === "text");
  if (!block || block.type !== "text") {
    throw new Error("No content returned from calendar planning");
  }

  const parsed = JSON.parse(block.text) as { articles?: unknown };
  const raw = Array.isArray(parsed.articles) ? parsed.articles : [];

  const drafts: DraftTitle[] = [];
  const byKeyword = new Map<string, string>();
  /** With repeated keywords: every title the model gave a keyword, in its order, one per listing. */
  const angles = new Map<string, string[]>();
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const { title, targetKeyword } = item as Record<string, unknown>;
    if (typeof title !== "string" || typeof targetKeyword !== "string")
      continue;
    // Of the model's titles only: a search term keeps its own hyphens.
    const cleaned = cleanDashes(title.trim(), { kind: "title", language: schedule.language }).slice(0, 200);
    if (cleaned) drafts.push({ keyword: targetKeyword.trim(), title: cleaned });
  }

  const checked = await inLanguage(drafts, { language: schedule.language, brandName: schedule.brandName, model: schedule.model ?? MODELS.GENERATION });
  if (checked.check && !schedule.guarded) schedule.onTitleCheck?.(checked.check);
  drafts.forEach(({ keyword }, index) => {
    const key = keyword.toLowerCase();
    const title = checked.titles[index];
    byKeyword.set(key, title);
    // Two listings whose titles were both made from the keyword are one title: withAngles leaves the second out.
    if (repeated && !angles.get(key)?.includes(title)) angles.set(key, [...(angles.get(key) ?? []), title]);
  });

  if (schedule.guarded) {
    const taken = new Map<string, number>();
    const written = slots.map((slot) => {
      const key = slot.keyword.toLowerCase();
      if (!repeated) return byKeyword.get(key);
      const turn = taken.get(key) ?? 0;
      taken.set(key, turn + 1);
      return angles.get(key)?.[turn];
    });
    const final = finalTitles(slots, written, dealt.length, schedule);
    if (checked.check) schedule.onTitleCheck?.({ ...checked.check, dropped: final.dropped });
    const days = scheduleDates(final.kept.length, new Date(), schedule);
    return final.kept.map(({ slot, title }, index) => planned(slot, title, days[index], intentByTerm));
  }

  const dates = scheduleDates(slots.length, new Date(), schedule);

  /**
   * Built from the slots, not from the model's list: a missing or renamed
   * title falls back to the keyword rather than dropping the article, so the
   * calendar always has exactly one entry per slot.
   *
   * The fallback is the KEYWORD, not the cluster name. With several articles
   * per topic, falling back to the topic name would give two entries the same
   * title — a keyword is at least unique to its slot and describes what the
   * article is about.
   */
  if (repeated) return withAngles(slots, dealt.length, angles, intentByTerm, schedule);

  return slots.map((slot, index) => ({
    title: byKeyword.get(slot.keyword.toLowerCase()) ?? untitled(slot.keyword, schedule.language),
    targetKeyword: slot.keyword,
    intent: intentByTerm.get(slot.keyword) ?? null,
    clusterName: slot.cluster.name,
    scheduledFor: dates[index],
  }));
}

const planned = (slot: Slot, title: string, scheduledFor: Date, intentByTerm: Map<string, string>): PlannedArticle => ({
  title,
  targetKeyword: slot.keyword,
  intent: intentByTerm.get(slot.keyword) ?? null,
  clusterName: slot.cluster.name,
  scheduledFor,
});

/**
 * Every slot's title under the safer rules. A title the planner wrote stays:
 * its language was checked, its second answer included. Where there is none -
 * left out, only the search term again, or made from it because both answers
 * were in another language - one is made from the topic's name, which is a
 * phrase rather than a search, else from the keyword, and THAT is checked as
 * well: "How to choose a caterer: ghid practic" is not a Romanian title. With
 * neither in the website's language, or no language to make a headline in, the
 * topic is left out and the plan is shorter; its keyword is there for the
 * next one.
 */
export function finalTitles(
  slots: readonly Slot[],
  /** The checked title of each slot. */
  written: readonly (string | undefined)[],
  /** Slots from here on repeat a keyword for another angle: with no title of their own there is no angle. */
  firstPass: number,
  options: { language?: string | null; brandName?: string | null },
): { kept: { slot: Slot; title: string }[]; dropped: number } {
  const { language, brandName } = options;
  const same = (a: string, b: string) => normalizeTerm(a) === normalizeTerm(b);
  const foreign = (text: string) => ["likely", "sure"].includes(titleVerdict(text, language, { brandName }));
  const own = slots.map((slot, index) => {
    const title = written[index];
    return title && !same(title, slot.keyword) && !same(title, safeTitle(slot.keyword, language)) ? title : null;
  });
  const used = new Set(own.flatMap((title) => (title ? [normalizeTerm(title)] : [])));
  let dropped = 0;
  const kept = slots.flatMap((slot, index) => {
    const title = own[index];
    if (title) return [{ slot, title }];
    if (index >= firstPass) return [];
    const { name } = slot.cluster;
    const candidates = [...(name === OTHER_TOPIC || same(name, slot.keyword) ? [] : [name]), slot.keyword];
    const made = candidates.filter((text) => !foreign(text)).map((text) => safeTitle(text, language)).find((text) => !used.has(normalizeTerm(text)) && !same(text, slot.keyword));
    if (!made) {
      dropped += 1;
      return [];
    }
    used.add(normalizeTerm(made));
    return [{ slot, title: made }];
  });
  return { kept, dropped };
}

/** The title of an article the planner named none for: its keyword, unless that is itself in another language. */
function untitled(keyword: string, language: string | null | undefined): string {
  const verdict = titleVerdict(keyword, language);
  return verdict === "likely" || verdict === "sure" ? safeTitle(keyword, language) : keyword;
}

/**
 * The plan when keywords repeat (ScheduleOptions.repeatKeywords): each
 * listing of a keyword takes the next of the titles the model gave it. A
 * keyword's first listing falls back to the keyword as always; a repeat with
 * no title of its own is left out, rather than planned twice under one name.
 * Dates are laid out over what is kept.
 */
export function withAngles(
  slots: readonly Slot[],
  firstPass: number,
  angles: Map<string, string[]>,
  intentByTerm: Map<string, string>,
  schedule: ScheduleOptions & { language?: string | null },
  from: Date = new Date(),
): PlannedArticle[] {
  const taken = new Map<string, number>();
  const kept: { slot: Slot; title: string }[] = [];
  slots.forEach((slot, index) => {
    const key = slot.keyword.toLowerCase();
    const turn = taken.get(key) ?? 0;
    taken.set(key, turn + 1);
    const title = angles.get(key)?.[turn];
    if (title) kept.push({ slot, title });
    else if (index < firstPass) kept.push({ slot, title: untitled(slot.keyword, schedule.language) });
  });
  const dates = scheduleDates(kept.length, from, schedule);
  return kept.map(({ slot, title }, index) => ({
    title,
    targetKeyword: slot.keyword,
    intent: intentByTerm.get(slot.keyword) ?? null,
    clusterName: slot.cluster.name,
    scheduledFor: dates[index],
  }));
}
