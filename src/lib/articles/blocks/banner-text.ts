import { anthropic, isAiConfigured } from "@/lib/ai/client";
import { articleTask, measuredRequest, type MeasureAi } from "@/lib/ai/article-tasks";
import { dataBlock, dataRule } from "@/lib/ai/untrusted";
import { voiceRule } from "@/lib/articles/voice-plan";

import { BANNER_HEADER_MAX, type BannerGuard } from "./banner-guard";
import { BANNER_LIMITS, type BannerWords } from "./banner-html";
import { comparable, numbersGrounded } from "./graphic";
import { offerStatement, ownWordsProblem } from "./own-words";

/**
 * The words of an article's two banners (banner-html.ts), in the article's
 * language: ONE small model call after the article is written (the cheap
 * quick-task settings, lib/ai/article-tasks.ts "banner_text"), skipped when
 * the customer set every text in Article Settings.
 *
 * Written only from what the business's own analysis says - its name, what
 * it sells, its services, its selling points and facts - tied to the
 * article's subject. Every answer is checked: no links or addresses, no
 * number that the business information does not write, and no promise
 * (free, guaranteed, discount, best...) unless the business itself makes it.
 * A refused field falls back to the plain localized wording (look.ts): a
 * neutral "Visit Brightframe Studio" rather than an invented offer.
 *
 * Null on any failure: the banners then use the fallbacks, and the article
 * goes out with them all the same.
 *
 * In a guarded article (input.guard, lib/articles/article-guard.ts) the same
 * one call writes about the customer's own offer that matches the article, the
 * title gives the subject only, and the check is own-words.ts instead.
 */

export type BannerTextInput = {
  title: string;
  targetKeyword: string | null;
  language: string | null;
  brandName: string;
  description: string | null;
  services: string[];
  /** Selling points and facts the business stated (brand voice, the facts sheet). */
  points: string[];
  /** Guarded articles only (banner-guard.ts). Absent: the request and the checks as they were. */
  guard?: BannerGuard;
  /** "Lower-cost articles": the cheaper model (lib/ai/article-tasks.ts LOWER_COST_TASKS). Absent: as before. */
  lowerCost?: boolean;
};

const TEXT = { type: "string" } as const;
const SCHEMA = {
  type: "object",
  properties: { headerLine: TEXT, footerHeadline: TEXT, footerLine: TEXT, buttonText: TEXT, label: TEXT, tagline: TEXT },
  required: ["headerLine", "footerHeadline", "footerLine", "buttonText", "label", "tagline"],
  additionalProperties: false,
} as const;

const SYSTEM = `You write the words for two small banners a business shows in an article on its own blog,
promoting its own products or services to the article's readers.

Use ONLY what the business information says. Never write a price, a number, a discount, a
guarantee, "free", an award, "best" or any other claim the information does not state. No
links, web addresses or email addresses. Plain text, no quotation marks around it, no emoji.
Write in the article's language, naturally, as the business would.

- headerLine: one line under 110 characters: what the business offers that helps a reader of
  this article. Example: "Brightframe Studio films weddings across Lisbon, from the vows to the
  last dance."
- footerHeadline: under 60 characters, a closing invitation tied to the article's subject.
  Example: "Planning your wedding film?"
- footerLine: one sentence under 160 characters, what the reader can do with the business next.
- buttonText: 2 to 4 words, a clear action. When the information names no specific way to act
  (booking, a shop, a quote), use "Visit <business name>" or "Discover <product>" in the
  article's language.
- label: 1 to 4 words, the business's own product line or service this article is about, as its
  menu would name it. Example: "Wedding films".
- tagline: under 60 characters, what the business does, shown next to its logo. Example: "Wedding
  films across Lisbon".`;

const GUARDED_SYSTEM = `You write the words for two small banners a business shows in an article on its own blog.
They promote the business's own offer given to you; the article only tells you who is reading.

${dataRule("business_profile")}

Say ONLY what the offer and the business's statements say. Copy a price exactly as the offer
writes it, with its "from", its unit and its currency, and state the quantity the offer gives
with it; when that does not fit, leave the price out. Never write a discount, "free", a
guarantee, "best", delivery, stock, a deadline, "today only" or a holiday unless the offer or a
statement says exactly that, and never take one from the article's title or keyword. Name no
other business. No links, web addresses or email addresses. Plain text, no quotation marks
around it, no emoji. Write in the article's language, naturally.

- headerLine: one line under 110 characters: the offer, by its name, for a reader of this
  article, with the business's name.
- footerHeadline: under 60 characters, the offer or an invitation tied to the article's subject.
- footerLine: one sentence under 160 characters, what the reader gets with this offer.
- buttonText: 2 to 4 words, a clear action that only opens a page, such as "See the details" in
  the article's language.
- label: 1 to 4 words, the kind of product or service the offer is, as a shop's menu would name it.
- tagline: under 60 characters, what the business does, shown next to its logo.`;

function guardedPrompt(input: BannerTextInput, guard: BannerGuard): string {
  const list = (items: readonly string[]) => items.map((item) => `- ${item.replace(/\s+/g, " ").slice(0, 300)}`).join("\n");
  return [
    `Article title: ${input.title}`,
    input.targetKeyword ? `Article keyword: ${input.targetKeyword}` : "",
    `Article language: ${input.language ?? "English"}`,
    dataBlock(
      "business_profile",
      [
        `Business name: ${input.brandName}`,
        guard.offer ? `The offer, in its page's own words:\n${list([offerStatement(guard.offer)])}` : "",
        input.services.length ? `Services:\n${list(input.services.slice(0, 10))}` : "",
        input.points.length ? `What the business states about itself:\n${list(input.points.slice(0, 15))}` : "",
      ]
        .filter(Boolean)
        .join("\n\n"),
    ),
  ]
    .filter(Boolean)
    .join("\n\n");
}

function prompt(input: BannerTextInput): string {
  const list = (items: string[]) => items.map((item) => `- ${item.slice(0, 240)}`).join("\n");
  return [
    `Article title: ${input.title}`,
    input.targetKeyword ? `Article keyword: ${input.targetKeyword}` : "",
    `Article language: ${input.language ?? "English"}`,
    `Business name: ${input.brandName}`,
    input.description ? `What the business does: ${input.description.slice(0, 600)}` : "",
    input.services.length ? `Services:\n${list(input.services.slice(0, 10))}` : "",
    input.points.length ? `What the business states about itself:\n${list(input.points.slice(0, 15))}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Words that make a promise; refused unless the business information itself uses them. */
const CLAIMS = [
  // English
  "free", "guarantee", "guaranteed", "discount", "cheapest", "cheap", "best", "lowest", "risk-free", "award-winning", "number one", "#1", "no.1",
  // Spanish
  "gratis", "gratuito", "gratuita", "garantía", "garantizado", "garantizada", "descuento", "mejor", "barato", "rebaja",
  // French
  "gratuit", "gratuite", "garantie", "garanti", "réduction", "remise", "meilleur", "meilleure", "moins cher", "promo",
  // Italian
  "gratuiti", "garanzia", "garantito", "garantita", "sconto", "migliore", "economico", "conveniente",
  // German
  "kostenlos", "kostenfrei", "garantiert", "rabatt", "beste", "besten", "günstigste", "billig",
  // Romanian
  "gratuit", "garanție", "garantat", "reducere", "cel mai bun", "ieftin",
];

const fold = (text: string) => comparable(text).normalize("NFKD").replace(/[̀-ͯ]/g, "");

function hasWord(text: string, word: string): boolean {
  const escaped = fold(word).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "u").test(fold(text));
}

/** One plain line of at most `max` characters with no link or address in it, or null. */
function plainLine(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim().replace(/^["'“”«»]+|["'“”«»]+$/g, "").trim();
  if (!text || text.length > max) return null;
  return /https?:|www\.|@|<|>/i.test(text) ? null : text;
}

/** A banner text, or null: plain, short, no address, no number or promise the business did not state. */
export function checkedBannerText(value: unknown, max: number, grounding: string): string | null {
  const text = plainLine(value, max);
  if (!text) return null;
  if (!numbersGrounded(text, grounding)) return null;
  if (CLAIMS.some((word) => hasWord(text, word) && !hasWord(grounding, word))) return null;
  return text;
}

export function groundingFor(input: BannerTextInput): string {
  return [input.brandName, input.title, input.targetKeyword ?? "", input.description ?? "", ...input.services, ...input.points].join("\n");
}

/** The model's answer, checked (see the module note). */
export function parseBannerWords(text: string, input: BannerTextInput): BannerWords | null {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;
  const { guard } = input;
  const grounding = groundingFor(input);
  const checked = (value: unknown, max: number): string | null => {
    if (!guard) return checkedBannerText(value, max, grounding);
    const text = plainLine(value, max);
    return text && ownWordsProblem(text, guard.own) === null ? text : null;
  };
  const label = checked(raw.label, BANNER_LIMITS.label);
  const tagline = checked(raw.tagline, BANNER_LIMITS.tagline);
  const words: BannerWords = {
    headerLine: checked(raw.headerLine, BANNER_HEADER_MAX),
    footerHeadline: checked(raw.footerHeadline, BANNER_LIMITS.headline),
    footerLine: checked(raw.footerLine, BANNER_LIMITS.line),
    buttonText: checked(raw.buttonText, BANNER_LIMITS.button),
    // A label is a name, not a sentence.
    ...(label ? { label: label.replace(/\.$/, "") } : {}),
    ...(tagline ? { tagline } : {}),
  };
  return Object.values(words).some(Boolean) ? words : null;
}

/**
 * Whether saved words (banner-reuse.ts) pass, unchanged, the very checks a new
 * answer for this article would: each text, against what the business says
 * now and this article's title and keyword (own-words.ts in a guarded one).
 */
export function bannerWordsPass(words: BannerWords, input: BannerTextInput): boolean {
  const checked = parseBannerWords(JSON.stringify(words), input);
  if (!checked) return false;
  return (["headerLine", "footerHeadline", "footerLine", "buttonText", "label", "tagline"] as const).every((field) => (checked[field] ?? null) === (words[field] ?? null));
}

export async function writeBannerWords(input: BannerTextInput, measure?: MeasureAi): Promise<BannerWords | null> {
  if (!isAiConfigured()) return null;
  const { guard } = input;
  const task = articleTask("banner_text", false, { guarded: Boolean(guard), lowerCost: input.lowerCost });
  try {
    const response = await measuredRequest(
      "banner_text",
      () =>
        anthropic.messages.create(
          {
            model: task.model,
            max_tokens: task.maxTokens,
            system: guard ? (guard.own.voice ? `${GUARDED_SYSTEM}\n\n${voiceRule(guard.own.voice)}` : GUARDED_SYSTEM) : SYSTEM,
            output_config: { effort: task.effort, format: { type: "json_schema", schema: SCHEMA } },
            messages: [{ role: "user", content: guard ? guardedPrompt(input, guard) : prompt(input) }],
          },
          { maxRetries: 0 },
        ),
      measure,
    );
    const block = response.content.find((item) => item.type === "text");
    if (!block || block.type !== "text" || response.stop_reason !== "end_turn") return null;
    return parseBannerWords(block.text, input);
  } catch {
    return null;
  }
}
