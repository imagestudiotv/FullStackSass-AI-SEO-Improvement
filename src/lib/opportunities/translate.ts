import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

import { anthropic, isAiConfigured, MODELS } from "@/lib/ai/client";
import { QUICK_EFFORT, THINKING_ROOM } from "@/lib/ai/thinking";
import { dataBlock, dataRule } from "@/lib/ai/untrusted";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n/config";
import { llmCostUsd } from "@/lib/usage";

import { LANGUAGE_NAMES } from "./ai";
import type { OpportunityView } from "./shared";

/**
 * An improvement's words in the dashboard's language (15 Dec). The pitch is
 * written once, in the owner's language at scan time (the row's `locale`);
 * when the dashboard is later in another language, the owner's screens (the
 * in-app page and the dashboard card) show it translated:
 *
 *  - ONE Claude call per opportunity and language (Opus 5.5 at low effort,
 *    strict JSON, like ai.ts), cached in the row's evidence jsonb under
 *    `translations.<locale>`, so each language is paid once;
 *  - its cost is tracked like the pitch's (usage event + the row's
 *    ai_cost_cents);
 *  - on ANY problem (no key, refusal, timeout, a bad answer, the database)
 *    the original words show: the page never breaks over a translation.
 *
 * Only opportunities the viewer's workspace can see are translated: the
 * caller passes views from its own access-checked list, and the rows are read
 * again by id AND workspace (service.ts localizeOpportunities). The admin
 * list always shows the original words.
 */

/** The translated words, as cached in evidence.translations[locale]. */
export type OpportunityText = { headline: string; problem: string; solution: string; benefits: string[]; cta: string | null };

/** The row's fields the translation reads (service.ts loads them by id and workspace). */
export type TranslatableRow = {
  id: string;
  websiteId?: string;
  locale: string;
  evidence: unknown;
  headline: string | null;
  problem: string | null;
  solution: string | null;
  benefits: unknown;
  cta: string | null;
};

export type TranslateOutcome =
  | { ok: true; text: OpportunityText; costCents: number; model: string; usage: { inputTokens: number; outputTokens: number } }
  | { ok: false; error: string; costCents: number; model?: string; usage?: { inputTokens: number; outputTokens: number } };

/** A translation waits this long at most: past it the page shows the original words. */
export const TRANSLATE_TIMEOUT_MS = 20_000;
/** The most opportunities translated for one page view: every problem a scan saves (detect/rules.ts MAX_PROBLEMS). */
export const MAX_TRANSLATIONS_PER_VIEW = 8;

export function sourceText(row: TranslatableRow): OpportunityText {
  return {
    headline: row.headline ?? "",
    problem: row.problem ?? "",
    solution: row.solution ?? "",
    benefits: Array.isArray(row.benefits) ? row.benefits.filter((item): item is string => typeof item === "string").slice(0, 3) : [],
    cta: row.cta?.trim() ? row.cta : null,
  };
}

/** The language the words were written in; an unknown value counts as the default. */
export function sourceLocale(row: Pick<TranslatableRow, "locale">): Locale {
  return isLocale(row.locale) ? row.locale : DEFAULT_LOCALE;
}

/** The checks a translation must pass (also used on the cache, which is jsonb anyone could have edited). */
function translationShape(source: OpportunityText) {
  return z.object({
    headline: z.string().trim().min(1).max(140),
    problem: source.problem ? z.string().trim().min(1).max(640) : z.string().trim().max(640),
    solution: source.solution ? z.string().trim().min(1).max(640) : z.string().trim().max(640),
    benefits: z.array(z.string().trim().min(1).max(180)).length(source.benefits.length),
    cta: z.string().trim().max(80).nullable().optional(),
  });
}

/** The model's answer, checked against the source: every field there, the same number of benefits. */
export function parseTranslation(raw: unknown, source: OpportunityText): OpportunityText | null {
  const parsed = translationShape(source).safeParse(raw);
  if (!parsed.success) return null;
  const value = parsed.data;
  return {
    headline: value.headline,
    problem: value.problem,
    solution: value.solution,
    benefits: value.benefits,
    // A source without button words keeps none; an empty translated one falls back to the source's.
    cta: source.cta ? value.cta?.trim() || source.cta : null,
  };
}

/** The cached translation for a language, if a valid one is there. */
export function cachedTranslation(row: TranslatableRow, locale: Locale): OpportunityText | null {
  const translations = row.evidence && typeof row.evidence === "object" ? (row.evidence as { translations?: unknown }).translations : null;
  const cached = translations && typeof translations === "object" ? (translations as Record<string, unknown>)[locale] : null;
  if (!cached || typeof cached !== "object") return null;
  return parseTranslation(cached, sourceText(row));
}

/** The view with the translated words (everything else unchanged). */
export function applyTranslation(view: OpportunityView, text: OpportunityText): OpportunityView {
  return {
    ...view,
    headline: text.headline || view.headline,
    problem: text.problem || view.problem,
    solution: text.solution || view.solution,
    benefits: text.benefits.length === view.benefits.length ? text.benefits : view.benefits,
    cta: view.cta?.trim() ? text.cta || view.cta : view.cta,
  };
}

const TEXT = { type: "string" } as const;

/** Structured output's schema. No minItems/maxItems (a 400, ai.ts): the count is asked in words and checked by parseTranslation. */
export function translationSchema() {
  return {
    type: "object",
    properties: {
      headline: { ...TEXT, description: "The headline, translated. Short and natural." },
      problem: { ...TEXT, description: "What we noticed, translated (empty if the source is empty)." },
      solution: { ...TEXT, description: "What we would do, translated (empty if the source is empty)." },
      benefits: { type: "array", items: TEXT, description: "The benefits, translated, the same number and order as the source." },
      cta: { ...TEXT, description: "The button's words, translated (empty if the source is empty)." },
    },
    required: ["headline", "problem", "solution", "benefits", "cta"],
    additionalProperties: false,
  } as const;
}

const SYSTEM = `You translate the words of a website improvement suggestion that a business owner reads in their RepGet dashboard.

Rules:
- Translate faithfully and naturally into the language given, in a friendly, professional register. Keep the meaning and roughly the length; add nothing and drop nothing.
- Keep names of businesses, brands, products and places, website addresses, numbers and units exactly as they are.
- Answer with every field. Empty fields stay empty. Keep the same number of benefits, in the same order.
- ${dataRule("site_data")}`;

function languageName(locale: Locale): string {
  return LANGUAGE_NAMES[locale].split(" (")[0];
}

export function buildTranslationPrompt(text: OpportunityText, from: Locale, to: Locale): string {
  return [
    `Translate from ${languageName(from)} into ${LANGUAGE_NAMES[to]}.`,
    `There ${text.benefits.length === 1 ? "is exactly 1 benefit" : `are exactly ${text.benefits.length} benefits`}.`,
    "",
    dataBlock("site_data", JSON.stringify({ ...text, cta: text.cta ?? "" }, null, 2)),
  ].join("\n");
}

/** One call. Never throws: a failure answers ok: false and the caller shows the original. */
export async function translateOpportunity(text: OpportunityText, from: Locale, to: Locale): Promise<TranslateOutcome> {
  if (!isAiConfigured()) return { ok: false, error: "unavailable", costCents: 0 };
  const model = MODELS.GENERATION;
  try {
    const response = await anthropic.beta.messages.create(
      {
        model,
        max_tokens: 1_500 + THINKING_ROOM,
        system: SYSTEM,
        output_config: { effort: QUICK_EFFORT, format: { type: "json_schema", schema: translationSchema() } },
        messages: [{ role: "user", content: buildTranslationPrompt(text, from, to) }],
      },
      // A dashboard waits for this: no retries, and a firm limit.
      { timeout: TRANSLATE_TIMEOUT_MS, maxRetries: 0 },
    );
    const usage = { inputTokens: response.usage?.input_tokens ?? 0, outputTokens: response.usage?.output_tokens ?? 0 };
    const usd = llmCostUsd(response.model || model, usage.inputTokens, usage.outputTokens) ?? llmCostUsd(model, usage.inputTokens, usage.outputTokens) ?? 0;
    const costCents = Math.ceil(usd * 100);
    const paid = { costCents, model: response.model || model, usage };
    if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") return { ok: false, error: String(response.stop_reason), ...paid };
    const block = response.content.find((item): item is Anthropic.Beta.BetaTextBlock => item.type === "text");
    if (!block) return { ok: false, error: "No answer", ...paid };
    let raw: unknown;
    try {
      raw = JSON.parse(block.text);
    } catch {
      return { ok: false, error: "Not JSON", ...paid };
    }
    const parsed = parseTranslation(raw, text);
    if (!parsed) return { ok: false, error: "Unusable translation", ...paid };
    return { ok: true, text: parsed, costCents, model: response.model || model, usage };
  } catch (error) {
    return { ok: false, error: (error instanceof Error ? error.message : "Translation failed").slice(0, 300), costCents: 0 };
  }
}

export type LocalizeDeps = {
  /** The rows behind the views, read by id AND the viewer's workspace: a row it does not return is never translated. */
  load: (ids: string[]) => Promise<TranslatableRow[]>;
  /** Caches a translation and records its cost. */
  save: (row: TranslatableRow, locale: Locale, outcome: Extract<TranslateOutcome, { ok: true }>) => Promise<void>;
  /** Records the cost of a paid call that gave nothing usable. */
  spent?: (row: TranslatableRow, locale: Locale, outcome: Extract<TranslateOutcome, { ok: false }>) => Promise<void>;
  translate?: typeof translateOpportunity;
};

/**
 * The views in the dashboard's language: cached words where there are some,
 * else one call per opportunity (in parallel, at most
 * MAX_TRANSLATIONS_PER_VIEW). Never throws; anything that fails keeps the
 * original words.
 */
export async function localizeViews(views: OpportunityView[], locale: Locale, deps: LocalizeDeps): Promise<OpportunityView[]> {
  if (views.length === 0) return views;
  try {
    const rows = new Map((await deps.load([...new Set(views.map((view) => view.id))])).map((row) => [row.id, row]));
    const translate = deps.translate ?? translateOpportunity;
    const calls = new Map<string, Promise<OpportunityText | null>>();
    for (const view of views) {
      const row = rows.get(view.id);
      if (!row || calls.has(row.id) || sourceLocale(row) === locale || cachedTranslation(row, locale)) continue;
      if (calls.size >= MAX_TRANSLATIONS_PER_VIEW) break;
      calls.set(
        row.id,
        (async () => {
          const outcome = await translate(sourceText(row), sourceLocale(row), locale);
          if (!outcome.ok) {
            if (outcome.costCents > 0) await deps.spent?.(row, locale, outcome).catch(() => undefined);
            return null;
          }
          await deps.save(row, locale, outcome).catch((error) => console.error("[opportunities] translation not cached", error));
          return outcome.text;
        })().catch(() => null),
      );
    }
    const fresh = new Map<string, OpportunityText | null>();
    await Promise.all([...calls.entries()].map(async ([id, pending]) => fresh.set(id, await pending)));
    return views.map((view) => {
      const row = rows.get(view.id);
      if (!row || sourceLocale(row) === locale) return view;
      const text = cachedTranslation(row, locale) ?? fresh.get(row.id) ?? null;
      return text ? applyTranslation(view, text) : view;
    });
  } catch (error) {
    console.error("[opportunities] translation failed", error);
    return views;
  }
}
