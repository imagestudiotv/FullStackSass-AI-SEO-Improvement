import { anthropic, isAiConfigured, MODELS } from "@/lib/ai/client";
import { QUICK_EFFORT, THINKING_ROOM } from "@/lib/ai/thinking";
import { tokensOf, type OnUsage } from "@/lib/ai/tokens";
import { dataBlock, dataRule } from "@/lib/ai/untrusted";
import { titleLanguage } from "./title-language";
import { OTHER_TOPIC } from "./topic-fit";

/**
 * Groups keywords into topics, one article per topic.
 *
 * Without this, "teeth whitening dublin", "professional teeth whitening cost"
 * and "how long does teeth whitening last" become three articles that answer
 * the same question and compete with each other for the same results — keyword
 * cannibalisation, where the site's own pages split their ranking signal.
 * One article covering all three ranks better than three thin ones.
 *
 * Runs on Sonnet rather than Haiku: judging which phrases are genuinely the
 * same search need is the reasoning step that decides the content plan.
 */

export type ClusterInput = {
  term: string;
  volume: number | null;
  priorityScore: number;
};

export type KeywordCluster = {
  name: string;
  /** The keyword the article primarily targets. */
  pillarKeyword: string;
  /** Every keyword in this group, including the pillar. */
  terms: string[];
  /**
   * Terms of this group the model named as what the business sells. Asked only
   * for a website's first articles (clusterKeywords `business`), and only ever
   * a hint for lib/keywords/first-topics.ts.
   */
  offers?: string[];
};

const SCHEMA = {
  type: "object",
  properties: {
    clusters: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "Short topic name, 2-5 words, e.g. 'Teeth Whitening'.",
          },
          pillarKeyword: {
            type: "string",
            description:
              "The single keyword the article targets. Must be one of the supplied terms.",
          },
          terms: {
            type: "array",
            items: { type: "string" },
            description:
              "All supplied terms belonging to this topic, including the pillar.",
          },
        },
        required: ["name", "pillarKeyword", "terms"],
        additionalProperties: false,
      },
    },
  },
  required: ["clusters"],
  additionalProperties: false,
} as const;

/** The same answer plus the business's own offer, for a website's first articles. */
const SCHEMA_WITH_OFFERS = {
  ...SCHEMA,
  properties: {
    ...SCHEMA.properties,
    offers: {
      type: "array",
      items: { type: "string" },
      description: "Up to 6 supplied terms, verbatim, that a customer types to buy what this business sells. Empty when none does.",
    },
  },
  required: ["clusters", "offers"],
} as const;

/** The most terms taken from `offers`, whatever the model returns. */
const MAX_OFFERS = 8;

const OFFERS_RULE = `Also return "offers": up to 6 of the supplied terms that name most directly something the business in <business_profile> sells, as a customer would search for it - a product or service, with its town when the business is local. Never a term it only shares a word with, a recipe or a definition, the bare name of a dish, product or subject its profile does not say it sells, or another town. Fewer is fine, and an empty list when none fits. ${dataRule("business_profile")}`;

/**
 * `target` is how many topics the plan would like, so the instruction can ask
 * for that many rather than a fixed range.
 *
 * This said "Prefer 5-15 topics" unconditionally, which quietly capped every
 * content plan at fifteen articles however large the subscription — a Scale
 * customer paying for a hundred got the same fifteen as someone on Launch.
 * The number of topics should follow what the customer bought and what the
 * keywords support, not a constant written into a prompt.
 */
function system(target: number): string {
  return `You group SEO keywords into topics. One topic becomes one or more articles.

Rules:
- Group keywords that a SINGLE article could satisfy. If two keywords need
  genuinely different articles, they belong in different topics.
- Use only the exact terms supplied. Never invent, reword or correct a term.
- Every supplied term appears in exactly one topic.
- The pillar keyword is the most commercially valuable term in its topic, not
  necessarily the highest volume one.
- Aim for about ${target} topics, but never at the cost of the first rule:
  forcing unrelated keywords apart to reach a number produces topics nobody
  searches for. Fewer, coherent topics is the better answer.
- A topic holding one keyword is fine when nothing else fits it.
- Topic names are human labels for a content calendar, not keywords.`;
}

/**
 * The topic's name is what the title planner reads beside the keyword, and
 * what a title is made from when the planner gives none (topic-fit.ts
 * topicTitles): for a website on the safer article rules it is asked for as
 * words a person would write, in the website's language.
 */
function namesRule(language: string | null | undefined): string {
  return `Write each topic name in ${titleLanguage(language) ?? "the language of its keywords"}, as a short natural phrase a person would write, with its small words and accents. A raw search string is not a name: "wedding photographer price dublin" is a search string, "Prices of a wedding photographer" is a name. Never put a place, a brand or a product in a name that its own keywords do not have.`;
}

export async function clusterKeywords(
  keywords: ClusterInput[],
  /**
   * Roughly how many topics to aim for — the plan's article allowance.
   *
   * Defaults to 12, the middle of the range this used to hardcode, so a
   * caller that does not know the plan behaves exactly as before.
   */
  target = 12,
  /** MODELS.GENERATION; Opus 5.5 for a website on the quality switch (QUALITY_WRITER_MODEL). */
  model: string = MODELS.GENERATION,
  /**
   * The business's profile as text (topic-fit.ts scopeFacts), only for a
   * website whose first articles are still to be planned: the same call then
   * also names the terms it sells (KeywordCluster.offers). Without it the
   * request is exactly what it always was.
   */
  business?: string | null,
  /** The safer article rules (lib/articles/article-guard.ts): topic names as natural phrases in this language. */
  naturalNames?: { language: string | null },
  onUsage?: OnUsage,
): Promise<KeywordCluster[]> {
  if (!isAiConfigured()) {
    throw new Error("ANTHROPIC_API_KEY is not set");
  }
  if (keywords.length === 0) return [];

  const list = keywords
    .map(
      (k) => `${k.term} (volume ${k.volume ?? "?"}, score ${k.priorityScore})`,
    )
    .join("\n");

  /**
   * Room for every keyword to come back, not a fixed ceiling.
   *
   * The same failure that emptied the content calendar applies here: this
   * response echoes each keyword into a cluster, so its length is set by the
   * INPUT, and a flat cap silently truncates the JSON on a big plan. A Scale
   * customer's 300 keywords could not fit in 4000 tokens, and the parse would
   * have failed with an error naming a character offset rather than a cause.
   *
   * MEASURED, NOT ESTIMATED - and the first estimate here was wrong. It was
   * 30 tokens per keyword with a 2,000 floor, which looked generous and was
   * not: the client hit "Clustering ran out of room: 30 keywords needed more
   * than 2000 tokens" on a real signup. Sweeping the budget against thirty
   * realistic keywords showed the truth - it truncates at 2,000 and needs
   * about 3,000, because the model writes a NAME and a PILLAR KEYWORD per
   * cluster on top of echoing every term.
   *
   * This is the same mistake I made on planCalendar and fixed there: fitting
   * the budget to one observed run leaves nothing for the next, since the
   * output is not a fixed size. 250 per keyword is roughly double the worst
   * run measured, and the floor covers the small plans that the per-keyword
   * figure alone leaves short. Unused tokens cost nothing; a truncated
   * response costs the full budget AND produces nothing.
   */
  // Plus room for the thinking Opus 5.5 always does (lib/ai/client.ts QUICK_EFFORT).
  const maxTokens = Math.min(Math.max(keywords.length * 250, 6000), 32000) + THINKING_ROOM;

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
      model,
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
      system: [system(target), business ? OFFERS_RULE : "", naturalNames ? namesRule(naturalNames.language) : ""].filter(Boolean).join("\n\n"),
      output_config: { effort: QUICK_EFFORT, format: { type: "json_schema", schema: business ? SCHEMA_WITH_OFFERS : SCHEMA } },
      messages: [{ role: "user", content: business ? `${dataBlock("business_profile", business)}\n\nKeywords:\n${list}` : `Keywords:\n${list}` }],
    })
    .finalMessage();
  onUsage?.(tokensOf(response));

  if (response.stop_reason === "refusal") {
    throw new Error("The model declined to cluster these keywords");
  }

  // Truncation, named. See the note on maxTokens above.
  if (response.stop_reason === "max_tokens") {
    throw new Error(
      `Clustering ran out of room: ${keywords.length} keywords needed more than ${maxTokens} tokens`,
    );
  }

  const block = response.content.find((item) => item.type === "text");
  if (!block || block.type !== "text") {
    throw new Error("No content returned from clustering");
  }

  const parsed = JSON.parse(block.text) as { clusters?: unknown; offers?: unknown };
  if (!Array.isArray(parsed.clusters)) return [];

  /**
   * The model is told to reuse the supplied terms verbatim, but a hallucinated
   * or reworded term would silently fail to match any keyword row and be lost.
   * Everything is checked against the input set, and anything left over is
   * collected into its own cluster rather than dropped.
   */
  const valid = new Map(keywords.map((k) => [k.term.toLowerCase(), k.term]));
  const assigned = new Set<string>();
  const clusters: KeywordCluster[] = [];

  for (const item of parsed.clusters) {
    if (typeof item !== "object" || item === null) continue;
    const { name, pillarKeyword, terms } = item as Record<string, unknown>;
    if (typeof name !== "string" || !Array.isArray(terms)) continue;

    const members: string[] = [];
    for (const term of terms) {
      if (typeof term !== "string") continue;
      const real = valid.get(term.trim().toLowerCase());
      if (real && !assigned.has(real)) {
        assigned.add(real);
        members.push(real);
      }
    }
    if (members.length === 0) continue;

    const pillar =
      typeof pillarKeyword === "string"
        ? (valid.get(pillarKeyword.trim().toLowerCase()) ?? members[0])
        : members[0];

    clusters.push({
      name: name.trim().slice(0, 100),
      // Guard against a pillar the model placed in a different cluster.
      pillarKeyword: members.includes(pillar) ? pillar : members[0],
      terms: members,
    });
  }

  const orphans = keywords
    .map((k) => k.term)
    .filter((term) => !assigned.has(term));

  if (orphans.length > 0) {
    clusters.push({
      name: OTHER_TOPIC,
      pillarKeyword: orphans[0],
      terms: orphans,
    });
  }

  if (business && Array.isArray(parsed.offers)) {
    const offered = new Set(
      parsed.offers
        .slice(0, MAX_OFFERS)
        .flatMap((term) => (typeof term === "string" ? [valid.get(term.trim().toLowerCase())] : []))
        .filter((term): term is string => Boolean(term)),
    );
    return clusters.map((cluster) => {
      const offers = cluster.terms.filter((term) => offered.has(term));
      return offers.length > 0 ? { ...cluster, offers } : cluster;
    });
  }

  return clusters;
}
