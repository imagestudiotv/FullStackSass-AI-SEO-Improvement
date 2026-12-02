import { anthropic, isAiConfigured } from "@/lib/ai/client";
import { articleTask, measuredRequest, type MeasureAi } from "@/lib/ai/article-tasks";

import { BANNER_LIMITS, type BannerWords } from "./banner-html";
import { comparable, numbersGrounded } from "./graphic";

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
};

const TEXT = { type: "string" } as const;
const SCHEMA = {
  type: "object",
  properties: { headerLine: TEXT, footerHeadline: TEXT, footerLine: TEXT, buttonText: TEXT },
  required: ["headerLine", "footerHeadline", "footerLine", "buttonText"],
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
  article's language.`;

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

/** A banner text, or null: plain, short, no address, no number or promise the business did not state. */
export function checkedBannerText(value: unknown, max: number, grounding: string): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim().replace(/^["'“”«»]+|["'“”«»]+$/g, "").trim();
  if (!text || text.length > max) return null;
  if (/https?:|www\.|@|<|>/i.test(text)) return null;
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
  const grounding = groundingFor(input);
  const words: BannerWords = {
    headerLine: checkedBannerText(raw.headerLine, 140, grounding),
    footerHeadline: checkedBannerText(raw.footerHeadline, BANNER_LIMITS.headline, grounding),
    footerLine: checkedBannerText(raw.footerLine, BANNER_LIMITS.line, grounding),
    buttonText: checkedBannerText(raw.buttonText, BANNER_LIMITS.button, grounding),
  };
  return Object.values(words).some(Boolean) ? words : null;
}

export async function writeBannerWords(input: BannerTextInput, measure?: MeasureAi): Promise<BannerWords | null> {
  if (!isAiConfigured()) return null;
  const task = articleTask("banner_text");
  try {
    const response = await measuredRequest(
      "banner_text",
      () =>
        anthropic.messages.create(
          {
            model: task.model,
            max_tokens: task.maxTokens,
            system: SYSTEM,
            output_config: { effort: task.effort, format: { type: "json_schema", schema: SCHEMA } },
            messages: [{ role: "user", content: prompt(input) }],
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
