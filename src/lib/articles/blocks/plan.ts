import { anthropic, isAiConfigured } from "@/lib/ai/client";
import { articleTask, measuredRequest, type MeasureAi } from "@/lib/ai/article-tasks";
import { dataBlock, dataRule } from "@/lib/ai/untrusted";
import { voiceRule } from "@/lib/articles/voice-plan";
import type { BusinessFactKind } from "@/lib/quality/facts";

import { comparable, groundGraphic, numbersGrounded, type GraphicCandidate, type GraphicSpec } from "./graphic";
import { ownGraphic, ownWordsProblem, type OwnWords } from "./own-words";

/**
 * One small model call for the article's visual blocks, after the body is
 * written: which of the business's facts make the graphic (and in which
 * section it goes), which section the map card belongs after, the
 * business's street address as its own site writes it, and one heading and
 * one line for each card, in the article's language.
 *
 * It CHOOSES from what it is given and never supplies a fact: every value,
 * number and address it returns is checked against the facts sheet
 * (lib/articles/blocks/graphic.ts), and anything that fails is dropped - the
 * graphic as a whole, or a card's own words (the card then uses its plain
 * localized wording, lib/articles/blocks/look.ts).
 *
 * Asked only for the blocks the website has switched on. Null on any
 * failure: the article goes out without the graphic, and cards fall back to
 * what needs no model.
 *
 * In a guarded article (input.own, lib/articles/article-guard.ts) the facts
 * start with the customer's own offers, and every word that would be drawn or
 * printed goes through own-words.ts as well.
 */

export type PlanFact = { kind: BusinessFactKind; text: string };

export type BlocksPlanInput = {
  title: string;
  language: string | null;
  brandName: string;
  /** The article's <h2> headings, in order. The FAQ, when there is one, is the last. */
  sections: string[];
  faq: boolean;
  facts: PlanFact[];
  /** City or area of the business, when known: allowed in the card's words. */
  area: string | null;
  wants: { graphic: boolean; map: boolean; contact: boolean };
  /** Guarded articles only: what the texts are checked against. Absent: the request and the checks as they were. */
  own?: OwnWords;
  /** "Lower-cost articles": the cheaper model (lib/ai/article-tasks.ts LOWER_COST_TASKS). Absent: as before. */
  lowerCost?: boolean;
};

export type BlocksPlan = {
  graphic: { spec: GraphicSpec; h2: number } | null;
  /** The street address, as one of the business's location or contact facts writes it. */
  address: string | null;
  mapH2: number | null;
  mapHeading: string | null;
  mapLine: string | null;
  contactHeading: string | null;
  contactLine: string | null;
};

export const MAX_PLAN_FACTS = 40;

const TEXT = { type: "string" } as const;
const INDEX = { type: "integer" } as const;

const SCHEMA = {
  type: "object",
  properties: {
    graphic: {
      type: "object",
      properties: {
        use: { type: "boolean", description: "false when no set of facts fits; then the rest is ignored." },
        title: TEXT,
        kind: { type: "string", enum: ["bars", "steps"] },
        section: { ...INDEX, description: "The section number the graphic belongs in." },
        items: {
          type: "array",
          items: {
            type: "object",
            properties: { label: TEXT, value: { type: ["string", "null"] }, fact: INDEX },
            required: ["label", "value", "fact"],
            additionalProperties: false,
          },
        },
      },
      required: ["use", "title", "kind", "section", "items"],
      additionalProperties: false,
    },
    address: { type: "object", properties: { text: TEXT, fact: INDEX }, required: ["text", "fact"], additionalProperties: false },
    mapSection: INDEX,
    mapHeading: TEXT,
    mapLine: TEXT,
    contactHeading: TEXT,
    contactLine: TEXT,
  },
  required: ["graphic", "address", "mapSection", "mapHeading", "mapLine", "contactHeading", "contactLine"],
  additionalProperties: false,
} as const;

const SYSTEM = `You add small visual blocks to a business's blog article. You never write facts:
you choose from the numbered facts you are given, and copy what you use exactly.

GRAPHIC: one graphic that helps the reader of THIS article, built only from the facts.
- "bars": 2-6 rows, each a short label (under 40 characters) and a value copied WORD FOR
  WORD from one fact (a price, a fee, a duration, a quantity), with that fact's number.
  A range may be written "A - B" when the fact gives both ends. Bars compare values of
  the same kind (all prices, or all durations).
- "steps": 3-6 rows, each one step of a process the facts describe, in the facts' words,
  with the fact's number; value null unless the fact gives a time or a price for it.
- A title under 60 characters that says what the rows are.
- Never a number that is not written in the facts you use: no totals, no estimates, no
  years, no percentages you worked out.
- "section": the number of the section the graphic belongs in (never 0, never the FAQ).
- If no facts fit the article, or the facts have no usable values, set "use" to false.

ADDRESS: the business's street address, copied word for word from one LOCATION or CONTACT
fact, with that fact's number. Empty text and fact -1 when no fact gives a street address
(a city or a region alone is not an address).

CARDS: in the article's language, plain text, no links, no email addresses, no numbers
that are not in the facts.
- mapSection: the number of the section after which a "visit us" map card fits best
  (never 0, never the FAQ); -1 when none fits better than just before the FAQ.
- mapHeading (under 60 characters) and mapLine (one sentence, under 160 characters): an
  invitation to visit or plan with the business, tied to the article's subject, like
  "Plan Your Lisbon Wedding Film" / "Visit Brightframe Studio to talk through your
  wedding day, from the ceremony timeline to the final edit."
- contactHeading (under 60 characters) and contactLine (one sentence, under 160
  characters): an invitation to get in touch about the article's subject.
Write empty strings for any part you are told is not needed.`;

/** Added for a guarded article. */
const GUARDED_RULES = `

${dataRule("business_profile")}
- The article's title and sections only say what the reader is interested in. A price, an offer
  or a condition that stands there and not in the facts may be another seller's: never use it.
- Keep a value's "from", its range, its unit and its currency, all of it in "value". When the
  fact gives a quantity for a price, the label states that quantity.
- A label uses the fact's own words. Name no other business. No delivery, "free", discount,
  guarantee, stock, deadline or holiday that the fact itself does not state.`;

function prompt(input: BlocksPlanInput): string {
  const facts = input.facts.slice(0, MAX_PLAN_FACTS);
  const factList = facts.length ? facts.map((fact, i) => `${i}. [${fact.kind}] ${fact.text.slice(0, 300)}`).join("\n") : "(none)";
  return [
    `Article title: ${input.title}`,
    `Article language: ${input.language ?? "English"}`,
    `Business: ${input.brandName}${input.area ? ` (${input.area})` : ""}`,
    `Sections:\n${input.sections.map((heading, i) => `${i}. ${heading}${input.faq && i === input.sections.length - 1 ? " (FAQ)" : ""}`).join("\n")}`,
    `Facts:\n${input.own ? dataBlock("business_profile", factList) : factList}`,
    `Needed: ${[
      input.wants.graphic ? "graphic" : null,
      input.wants.map ? "address, mapSection, mapHeading, mapLine" : null,
      input.wants.contact ? "contactHeading, contactLine" : null,
    ]
      .filter(Boolean)
      .join("; ")}. Not needed parts: "use": false, empty strings, -1.`,
  ].join("\n\n");
}

/** A card's words, or null: plain, short, no link or address, and no number outside the facts, title and area. */
function cardText(value: unknown, max: number, grounding: string, own?: OwnWords): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  if (!text || text.length > max) return null;
  if (/https?:|www\.|@|<|>/i.test(text)) return null;
  // Guarded: the business's own statements only, so a number in the title proves nothing.
  if (own) return ownWordsProblem(text, own) === null ? text : null;
  return numbersGrounded(text, grounding) ? text : null;
}

/** The section a block was given, when it is one a block may go in: not the first, not the FAQ. */
function usableSection(value: unknown, input: BlocksPlanInput): number | null {
  const faqAt = input.faq ? input.sections.length - 1 : -1;
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value < input.sections.length && value !== faqAt ? value : null;
}

/** The model's answer, checked against the facts. See the module note. */
export function parseBlocksPlan(text: string, input: BlocksPlanInput): BlocksPlan | null {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;
  const facts = input.facts.slice(0, MAX_PLAN_FACTS);
  const factTexts = facts.map((fact) => fact.text);
  const grounding = [...factTexts, input.title, input.area ?? "", input.brandName].join("\n");

  let graphic: BlocksPlan["graphic"] = null;
  const g = raw.graphic as (GraphicCandidate & { use?: unknown; section?: unknown }) | undefined;
  if (input.wants.graphic && g && g.use === true) {
    const spec = input.own ? ownGraphic(g, factTexts, input.own) : groundGraphic(g, factTexts);
    const h2 = usableSection(g.section, input);
    if (spec && h2 !== null) graphic = { spec, h2 };
  }

  let address: string | null = null;
  const a = raw.address as { text?: unknown; fact?: unknown } | undefined;
  if (input.wants.map && a && typeof a.text === "string" && typeof a.fact === "number") {
    const fact = Number.isInteger(a.fact) ? facts[a.fact] : undefined;
    const value = a.text.replace(/\s+/g, " ").trim();
    if (fact && (fact.kind === "location" || fact.kind === "contact") && value.length >= 6 && value.length <= 200 && comparable(fact.text).includes(comparable(value))) {
      address = value;
    }
  }

  return {
    graphic,
    address,
    mapH2: input.wants.map ? usableSection(raw.mapSection, input) : null,
    mapHeading: input.wants.map ? cardText(raw.mapHeading, 70, grounding, input.own) : null,
    mapLine: input.wants.map ? cardText(raw.mapLine, 200, grounding, input.own) : null,
    contactHeading: input.wants.contact ? cardText(raw.contactHeading, 70, grounding, input.own) : null,
    contactLine: input.wants.contact ? cardText(raw.contactLine, 200, grounding, input.own) : null,
  };
}

export async function planVisualBlocks(input: BlocksPlanInput, measure?: MeasureAi): Promise<BlocksPlan | null> {
  if (!isAiConfigured()) return null;
  if (!input.wants.graphic && !input.wants.map && !input.wants.contact) return null;
  const { own } = input;
  const task = articleTask("visual_blocks", false, { guarded: Boolean(own), lowerCost: input.lowerCost });
  try {
    const response = await measuredRequest(
      "visual_blocks",
      () =>
        anthropic.messages.create(
          {
            model: task.model,
            max_tokens: task.maxTokens,
            system: own ? `${SYSTEM}${GUARDED_RULES}${own.voice ? `\n\n${voiceRule(own.voice)}` : ""}` : SYSTEM,
            output_config: { effort: task.effort, format: { type: "json_schema", schema: SCHEMA } },
            messages: [{ role: "user", content: prompt(input) }],
          },
          { maxRetries: 0 },
        ),
      measure,
    );
    const block = response.content.find((item) => item.type === "text");
    if (!block || block.type !== "text" || response.stop_reason !== "end_turn") return null;
    return parseBlocksPlan(block.text, input);
  } catch {
    return null;
  }
}
