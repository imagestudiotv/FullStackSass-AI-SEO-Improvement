import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

import { anthropic, isAiConfigured, MODELS } from "@/lib/ai/client";
import { QUICK_EFFORT, THINKING_ROOM } from "@/lib/ai/thinking";
import { dataBlock, dataRule } from "@/lib/ai/untrusted";
import type { Locale } from "@/lib/i18n/config";
import { llmCostUsd } from "@/lib/usage";

import type { Brand } from "./detect/brand";
import { isFelt, type Finding } from "./detect/rules";
import { KIND_TEMPLATE, type OpportunityKind } from "./shared";
import { PLACEMENTS, previewSpecSchema, type PreviewSpec } from "./templates";

/**
 * The AI step (12 Dec ticket): ONE call per website per run, with the
 * website's desktop and phone screenshots, what the rules found and the
 * site's profile. It picks the single best opportunity - one the rules found,
 * or "no_cta" when the screenshot shows no clear call to action above the
 * fold - and writes the pitch in the customer's dashboard language: a
 * curious, concrete headline, the problem in a sentence or two, the
 * solution, three short benefits, the button's words, and the "after"
 * section's words and colours (templates.ts).
 *
 * Company policy: every Claude call is Opus 5.5 (lib/ai/client.ts), here at
 * low effort. The answer is strict JSON (structured output) and is validated
 * again in code (parsePitch): an answer that breaks a rule is not used.
 *
 * No audits, no scores (Daniel): a headline with a score or "/100" is refused.
 */

export const LANGUAGE_NAMES: Record<Locale, string> = {
  en: "English",
  es: "Spanish (formal: usted)",
  fr: "French (formal: vous)",
  it: "Italian (formal: Lei)",
  de: "German (formal: Sie)",
  ro: "Romanian (formal: dumneavoastră; ș and ț with the comma below)",
};

export type PitchInput = {
  locale: Locale;
  website: { url: string; name: string | null; industry: string | null; language: string | null; country: string | null; description: string | null };
  brand: Brand;
  findings: Finding[];
  /** Kinds an administrator switched off are not offered to the model. */
  allowedKinds: OpportunityKind[];
  screenshots: { desktop: { data: Buffer; contentType: string } | null; mobile: { data: Buffer; contentType: string } | null };
};

export type Pitch = {
  kind: OpportunityKind;
  headline: string;
  problem: string;
  solution: string;
  benefits: [string, string, string];
  cta: string;
  preview: PreviewSpec;
};

export type PitchOutcome =
  | { ok: true; pitch: Pitch; costCents: number; model: string; usage: { inputTokens: number; outputTokens: number } }
  | { ok: false; reason: "unavailable" | "none" | "unusable"; error?: string; costCents: number };

const NO_SCORES = /\b(score|scored|audit|\d+\s*\/\s*100|\d+\s*%\s*(?:score|performance))\b/i;

/** The model's JSON, checked: an allowed kind, the lengths, three benefits, no scores. */
export function parsePitch(raw: unknown, allowed: readonly string[]): { ok: true; pitch: Pitch } | { ok: false; reason: "none" | "unusable"; error: string } {
  const schema = z.object({
    kind: z.string(),
    headline: z.string().trim().min(8).max(70),
    problem: z.string().trim().min(10).max(320),
    solution: z.string().trim().min(10).max(320),
    benefits: z.array(z.string().trim().min(2).max(90)).length(3),
    cta: z.string().trim().min(2).max(40),
    preview: previewSpecSchema.omit({ template: true }).extend({ template: z.string().optional() }),
  });
  if (raw && typeof raw === "object" && (raw as { kind?: unknown }).kind === "none") return { ok: false, reason: "none", error: "Nothing worth offering" };
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "unusable", error: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ").slice(0, 300) };
  const value = parsed.data;
  if (!allowed.includes(value.kind)) return { ok: false, reason: "unusable", error: `Kind not allowed: ${value.kind}` };
  if ([value.headline, value.problem, ...value.benefits].some((text) => NO_SCORES.test(text))) return { ok: false, reason: "unusable", error: "Mentions a score or an audit" };
  const kind = value.kind as OpportunityKind;
  // The template follows the kind, whatever the model wrote.
  const preview = previewSpecSchema.parse({ ...value.preview, template: KIND_TEMPLATE[kind] });
  return {
    ok: true,
    pitch: { kind, headline: value.headline, problem: value.problem, solution: value.solution, benefits: value.benefits as [string, string, string], cta: value.cta, preview },
  };
}

const TEXT = { type: "string" } as const;

export function schemaFor(kinds: readonly string[]) {
  return {
    type: "object",
    properties: {
      kind: { type: "string", enum: [...kinds, "none"], description: "The single best opportunity, or none." },
      headline: { ...TEXT, description: "At most 70 characters. Curious and concrete, about THIS website. No scores, no numbers out of 100." },
      problem: { ...TEXT, description: "1-2 factual sentences: what is missing or wrong, and what it costs the business." },
      solution: { ...TEXT, description: "1-2 sentences: what RepGet's team would add or fix." },
      // No minItems/maxItems anywhere in this schema: structured output refuses
      // maxItems and any minItems above 1 with a 400 (seen live 14 Dec 2026).
      // The counts are asked in the descriptions and enforced by parsePitch.
      benefits: { type: "array", items: TEXT, description: "Exactly three short benefits, at most 90 characters each." },
      cta: { ...TEXT, description: "The button's words, at most 40 characters, in the spirit of 'I want this on my website'." },
      preview: {
        type: "object",
        properties: {
          title: { ...TEXT, description: "The new section's heading, as it would appear on the website (at most 90 characters)." },
          subtitle: { ...TEXT, description: "One supporting line (at most 180 characters), or empty." },
          items: {
            type: "array",
            items: { type: "object", properties: { title: TEXT, text: TEXT }, required: ["title", "text"], additionalProperties: false },
            description: "The section's entries (at most six), see the template notes.",
          },
          button: { ...TEXT, description: "The section's own button (at most 40 characters), or empty." },
          placement: { type: "string", enum: [...PLACEMENTS] },
          colors: {
            type: "object",
            properties: { primary: TEXT, accent: TEXT },
            required: ["primary", "accent"],
            additionalProperties: false,
            description: "Hex colours from the website's own palette.",
          },
        },
        required: ["title", "subtitle", "items", "button", "placement", "colors"],
        additionalProperties: false,
      },
    },
    required: ["kind", "headline", "problem", "solution", "benefits", "cta", "preview"],
    additionalProperties: false,
  } as const;
}

const TEMPLATE_NOTES = `Template entries ("items") per kind:
- no_blog / stale_blog: three article titles this business could publish (title) with a one-line teaser (text).
- no_contact: the form's fields as placeholders (title), e.g. Name, Email, Phone, Message; text empty. Button: the send button.
- no_lead_capture: two or three fields (title); button: the subscribe/get-offer button.
- no_booking: two short reasons to book online (title + text), then a third item whose title is the booking card's heading. Button: the confirm button.
- no_testimonials: three EXAMPLE reviews: title = a first name and city, text = a short realistic quote about the services the site really offers. They are a preview placeholder; never present them as real.
- no_faq: four or five questions their customers likely ask (title) with short answers (text) based only on the site.
- single_language: the language names to offer, the site's current language first (title); text empty.
- mobile_issues: the phone menu's entries (title), from the site's real navigation; button: the main action.
- slow_mobile: item 1 title = the target time to appear (e.g. "1.8 s"), text = "after"; item 2 title = today's time from the facts (e.g. "6.4 s"), text = "today". Use only figures from the facts.
- broken_pages: the broken pages' paths (title) with what the fix does (text).
- missing_service_pages: the services without a page (title) with a one-line description (text).
- no_cta: no items; title = a clear above-the-fold promise; subtitle = who it is for; button = the main action.`;

const SYSTEM = `You are RepGet's website consultant. You look at a small business's website - screenshots of its homepage on a desktop and on a phone, what our checks found, and its profile - and pick the ONE improvement most likely to win it more customers, then pitch it to the owner inside their RepGet dashboard so they want RepGet's team to build it.

Rules:
- Pick "kind" from the allowed list only. The findings come strongest first. Those marked FELT are faults every visitor runs into (a page that does not open, a slow or unusable phone page, no way to contact or book) and were measured: take the first FELT one, unless the screenshots clearly contradict it; then the next. Without a FELT one, take what the owner would notice first in the screenshots, strongest first.
- "missing_service_pages" is found on almost every website. Take it only when no other finding holds up and the services without a page are ones this business lives from.
- Choose "no_cta" only if the screenshot shows no clear call to action (a button or a contact action) visible without scrolling on the desktop. If nothing is convincing, answer kind "none".
- Be concrete and specific to this website: name its services, its audience, what a visitor sees. Never generic.
- No audits, scores, grades, percentages of performance or lengthy reports. Curiosity, a real problem and a clear benefit.
- Facts only from the input. Never invent figures, clients, awards or results. Benefits describe what the change does, not guaranteed outcomes.
- Write everything (headline, problem, solution, benefits, cta, the preview's words) in the language given. The preview's words are what would appear on THEIR website, so write them in the website's own language if it differs, and in their voice.
- Colours: pick from the brand colours given.
- ${dataRule("website_page")}

${TEMPLATE_NOTES}`;

function imageBlock(image: { data: Buffer; contentType: string }): Anthropic.Beta.BetaImageBlockParam {
  const mediaType = (["image/jpeg", "image/png", "image/webp", "image/gif"].includes(image.contentType) ? image.contentType : "image/jpeg") as "image/jpeg";
  return { type: "image", source: { type: "base64", media_type: mediaType, data: image.data.toString("base64") } };
}

export function buildPitchPrompt(input: PitchInput): string {
  const profile = [
    `Website: ${input.website.url}`,
    input.website.name ? `Name: ${input.website.name}` : null,
    input.website.industry ? `Industry: ${input.website.industry}` : null,
    input.website.country ? `Country: ${input.website.country}` : null,
    input.website.language ? `Website language: ${input.website.language}` : null,
    input.website.description ? `About: ${input.website.description}` : null,
  ]
    .filter(Boolean)
    .join("\n");
  const findings = input.findings.map((finding) => `- ${isFelt(finding) ? "FELT " : ""}${finding.kind} (page ${finding.pageUrl}): ${JSON.stringify(finding.evidence)}`).join("\n");
  return [
    `Write in: ${LANGUAGE_NAMES[input.locale]}.`,
    `Allowed kinds: ${[...input.allowedKinds].join(", ")}.`,
    `Brand colours: primary ${input.brand.primary}, accent ${input.brand.accent}.`,
    "What our checks found (strongest first):",
    findings || "- (nothing from the checks; only no_cta can apply)",
    "",
    dataBlock("website_page", profile),
    "",
    "The first picture is the homepage on a desktop (1440x900), the second on a phone (390x844).",
  ].join("\n");
}

export async function writePitch(input: PitchInput): Promise<PitchOutcome> {
  if (!isAiConfigured()) return { ok: false, reason: "unavailable", costCents: 0 };
  const allowed = input.allowedKinds;
  if (allowed.length === 0) return { ok: false, reason: "none", costCents: 0 };
  const model = MODELS.GENERATION;
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (input.screenshots.desktop) content.push(imageBlock(input.screenshots.desktop));
  if (input.screenshots.mobile) content.push(imageBlock(input.screenshots.mobile));
  content.push({ type: "text", text: buildPitchPrompt(input) });

  // A refused request (400) fails the same way every time: it is recorded as
  // unusable, not thrown, so the job does not retry it and take the screenshots again.
  let refused: string | null = null;
  const response = await anthropic.beta.messages
    .create(
      {
        model,
        max_tokens: 2_500 + THINKING_ROOM,
        system: SYSTEM,
        output_config: { effort: QUICK_EFFORT, format: { type: "json_schema", schema: schemaFor(allowed) } },
        messages: [{ role: "user", content }],
      },
      // The whole scan is one job step of at most 800 s: up to 110 s reading the site, 60 s per round of pictures, and this.
      { timeout: 150_000, maxRetries: 1 },
    )
    .catch((error: unknown) => {
      if ((error as { status?: unknown } | null)?.status !== 400) throw error;
      refused = (error instanceof Error ? error.message : "Request refused").slice(0, 300);
      return null;
    });
  if (!response) return { ok: false, reason: "unusable", error: refused ?? "Request refused", costCents: 0 };
  const usage = { inputTokens: response.usage?.input_tokens ?? 0, outputTokens: response.usage?.output_tokens ?? 0 };
  const usd = llmCostUsd(response.model || model, usage.inputTokens, usage.outputTokens) ?? llmCostUsd(model, usage.inputTokens, usage.outputTokens) ?? 0;
  const costCents = Math.ceil(usd * 100);
  if (response.stop_reason === "refusal" || response.stop_reason === "max_tokens") return { ok: false, reason: "unusable", error: String(response.stop_reason), costCents };
  const block = response.content.find((item): item is Anthropic.Beta.BetaTextBlock => item.type === "text");
  if (!block) return { ok: false, reason: "unusable", error: "No answer", costCents };
  let raw: unknown;
  try {
    raw = JSON.parse(block.text);
  } catch {
    return { ok: false, reason: "unusable", error: "Not JSON", costCents };
  }
  const parsed = parsePitch(raw, allowed);
  if (!parsed.ok) return { ok: false, reason: parsed.reason, error: parsed.error, costCents };
  return { ok: true, pitch: parsed.pitch, costCents, model: response.model || model, usage };
}
