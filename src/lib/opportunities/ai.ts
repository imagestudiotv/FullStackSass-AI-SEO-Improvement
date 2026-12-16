import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

import { anthropic, isAiConfigured, MODELS } from "@/lib/ai/client";
import { QUICK_EFFORT, THINKING_ROOM } from "@/lib/ai/thinking";
import { dataBlock, dataRule } from "@/lib/ai/untrusted";
import type { Locale } from "@/lib/i18n/config";
import { llmCostUsd } from "@/lib/usage";

import { deepMeta } from "./deep/kinds";
import { DEEP_NOTES } from "./deep/rules";
import type { Brand } from "./detect/brand";
import { isFelt, MAX_PROBLEMS, type Finding } from "./detect/rules";
import { KIND_TEMPLATE, type OpportunityKind } from "./shared";
import { PLACEMENTS, previewSpecSchema, type PreviewSpec } from "./templates";

/**
 * The AI step (12 Dec ticket): ONE call per website per run, with the
 * website's desktop and phone screenshots, what the rules found and the
 * site's profile. It writes the words for EVERY problem the rules found
 * (Daniel, 15 Dec: save and list them all) - leaving out one the screenshots
 * clearly contradict, and adding "no_cta" when the screenshot shows no clear
 * call to action above the fold - in the customer's dashboard language: a
 * concrete headline, the problem in a sentence or two, the fix, three short
 * benefits, the button's words, and the new section's words and colours
 * (templates.ts). The order is the rules' (weight), never the model's.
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
  /** The website's own pages (rules.ts sitePages): whether a service really has none is checked against them. */
  pages?: { path: string; title: string | null }[];
  /** Everything the homepage says (homepage.ts homepageWords): the findings are checked against it. */
  homepageText?: string | null;
  /** The most problems written about; default MAX_PROBLEMS. A test scan shows more. */
  maxProblems?: number;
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
  /** `dropped`: why an entry of the answer could not be used, for the run's record. */
  /** `withoutPage`: the services that no page of the website is about, asked only with missing_service_pages. */
  | { ok: true; pitches: Pitch[]; withoutPage?: string[]; held?: Record<string, number[]>; dropped?: string; costCents: number; model: string; usage: { inputTokens: number; outputTokens: number } }
  | { ok: false; reason: "unavailable" | "none" | "unusable"; error?: string; costCents: number };

const NO_SCORES = /\b(score|scored|audit|\d+\s*\/\s*100|\d+\s*%\s*(?:score|performance))\b/i;

// A little wider than what is asked: a problem is not lost (a Free website is
// looked at once) because its German headline runs a few letters long.
const pitchSchema = z.object({
  kind: z.string(),
  headline: z.string().trim().min(8).max(95),
  problem: z.string().trim().min(10).max(420),
  solution: z.string().trim().min(10).max(420),
  benefits: z.array(z.string().trim().min(2).max(130)).length(3),
  cta: z.string().trim().min(2).max(55),
  preview: previewSpecSchema.omit({ template: true }).extend({ template: z.string().optional() }),
});

/** One problem's words, checked: an allowed kind, the lengths, three benefits, no scores. */
export function parsePitch(raw: unknown, allowed: readonly string[]): { ok: true; pitch: Pitch } | { ok: false; error: string } {
  const parsed = pitchSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ").slice(0, 300) };
  const value = parsed.data;
  if (!allowed.includes(value.kind)) return { ok: false, error: `Kind not allowed: ${value.kind}` };
  if ([value.headline, value.problem, ...value.benefits].some((text) => NO_SCORES.test(text))) return { ok: false, error: "Mentions a score or an audit" };
  const kind = value.kind as OpportunityKind;
  // The template follows the kind, whatever the model wrote.
  const preview = previewSpecSchema.parse({ ...value.preview, template: KIND_TEMPLATE[kind] });
  return {
    ok: true,
    pitch: { kind, headline: value.headline, problem: value.problem, solution: value.solution, benefits: value.benefits as [string, string, string], cta: value.cta, preview },
  };
}

/** The whole answer: the usable ones, one per kind. One bad entry does not cost the others. */
export function parsePitches(raw: unknown, allowed: readonly string[]): { ok: true; pitches: Pitch[]; dropped?: string } | { ok: false; reason: "none" | "unusable"; error: string } {
  const list = raw && typeof raw === "object" ? (raw as { problems?: unknown }).problems : null;
  if (!Array.isArray(list)) return { ok: false, reason: "unusable", error: "No list of problems" };
  if (list.length === 0) return { ok: false, reason: "none", error: "Nothing worth offering" };
  const pitches: Pitch[] = [];
  const errors: string[] = [];
  for (const item of list) {
    const parsed = parsePitch(item, allowed);
    if (!parsed.ok) errors.push(`${String((item as { kind?: unknown } | null)?.kind ?? "?").slice(0, 40)}: ${parsed.error}`);
    else if (!pitches.some((pitch) => pitch.kind === parsed.pitch.kind)) pitches.push(parsed.pitch);
  }
  const dropped = errors.join(" | ").slice(0, 300);
  if (pitches.length === 0) return { ok: false, reason: "unusable", error: dropped };
  return { ok: true, pitches, ...(dropped ? { dropped } : {}) };
}

/**
 * The services called "without a page" that the AI step confirmed by reading
 * the list of pages. Anything it did not confirm is left out; with fewer than
 * two left there is no problem to show.
 */
export function confirmedServices(named: unknown, withoutPage: readonly string[] | undefined): string[] | null {
  const key = (name: string) => name.trim().toLowerCase();
  const confirmed = new Set((withoutPage ?? []).map(key));
  const services = Array.isArray(named) ? named.filter((name): name is string => typeof name === "string" && confirmed.has(key(name))) : [];
  return services.length >= 2 ? services : null;
}

/** A deeper finding's rows as the AI step sees them: numbered from 1, so it can say which ones hold up. */
const needsCheck = (finding: Finding) => deepMeta(finding.kind) !== null && finding.evidence.confirm === true;

/**
 * A deeper finding with only the rows the AI step confirmed, or null when too
 * few are left. A measured one (confirm: false) is taken as it is. An answer
 * that says nothing about the finding confirms nothing.
 */
export function heldFinding(finding: Finding, held: Record<string, number[]> | undefined): Finding | null {
  if (!needsCheck(finding)) return finding;
  const rows = Array.isArray(finding.evidence.rows) ? finding.evidence.rows : [];
  const kept = rows.filter((_, index) => held?.[finding.kind]?.includes(index + 1));
  if (kept.length < Math.max(1, deepMeta(finding.kind)?.minRows ?? 1)) return null;
  // The rows past the list's end were never checked: they are not counted.
  return { ...finding, evidence: { ...finding.evidence, rows: kept, total: kept.length } };
}

function readHeld(value: unknown): Record<string, number[]> {
  const held: Record<string, number[]> = {};
  for (const item of Array.isArray(value) ? value : []) {
    const { kind, rows } = (item ?? {}) as { kind?: unknown; rows?: unknown };
    if (typeof kind === "string" && Array.isArray(rows)) held[kind] = rows.filter((row): row is number => Number.isInteger(row));
  }
  return held;
}

const TEXT = { type: "string" } as const;

export function schemaFor(kinds: readonly string[], options: { checked?: readonly string[]; maxProblems?: number } = {}) {
  const problem = {
    type: "object",
    properties: {
      kind: { type: "string", enum: [...kinds] },
      headline: { ...TEXT, description: "At most 70 characters. The problem, concrete, about THIS website. No scores, no numbers out of 100." },
      problem: { ...TEXT, description: "1-2 factual sentences: what is missing or wrong, and what it costs the business." },
      solution: { ...TEXT, description: "1-2 sentences: what RepGet's team would do to fix it." },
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
            description: "Hex colours of the website itself, as the pictures show them: its buttons (primary) and its headings or darkest band (accent). The brand colours given are a guess from the code: correct them when the pictures differ.",
          },
        },
        required: ["title", "subtitle", "items", "button", "placement", "colors"],
        additionalProperties: false,
      },
    },
    required: ["kind", "headline", "problem", "solution", "benefits", "cta", "preview"],
    additionalProperties: false,
  } as const;
  const services = kinds.includes("missing_service_pages");
  const checked = options.checked ?? [];
  return {
    type: "object",
    // Answered first, so that the words below name only the services that are left.
    properties: {
      ...(services
        ? { services_without_page: { type: "array", items: TEXT, description: "From the missing_service_pages finding, copied letter for letter: only the services that NO page in the website's list of pages is about." } }
        : {}),
      ...(checked.length > 0
        ? {
            rows_that_hold: {
              type: "array",
              items: {
                type: "object",
                properties: { kind: { type: "string", enum: [...checked] }, rows: { type: "array", items: { type: "integer" } } },
                required: ["kind", "rows"],
                additionalProperties: false,
              },
              description: "For each finding marked CHECK: the numbers of the rows that really are a problem, judged by meaning. An empty list when none is.",
            },
          }
        : {}),
      problems: { type: "array", items: problem, description: `One entry per problem, each kind at most once, at most ${options.maxProblems ?? MAX_PROBLEMS}. Empty when nothing holds up.` },
    },
    required: [...(services ? ["services_without_page"] : []), ...(checked.length > 0 ? ["rows_that_hold"] : []), "problems"],
    additionalProperties: false,
  } as const;
}

const TEMPLATE_NOTES = `Template entries ("items") per kind:
- no_blog / stale_blog: three article titles this business could publish (title) with a one-line teaser (text).
- no_contact: the form's fields as placeholders (title), e.g. Name, Email, Phone, Message; text empty. Button: the send button.
- no_lead_capture: two or three fields (title); button: the subscribe/get-offer button.
- no_booking: two short reasons to book online (title + text), then a third item whose title is the booking card's heading. Button: the confirm button.
- no_testimonials: three EXAMPLE reviews: title = the kind of customer, never a person's name ("A homeowner", "A salon owner"), text = a short realistic quote about the services the site really offers. They are a placeholder for the customer's own reviews: the heading and the line under it promise nothing about real people.
- no_faq: four or five questions their customers likely ask (title) with short answers (text) based only on the site.
- single_language: the language names to offer, the site's current language first (title); text empty.
- mobile_issues: the phone menu's entries (title), from the site's real navigation; button: the main action.
- slow_mobile, broken_pages, and every kind not listed here: no items, no button; title = the headline again. Nothing is drawn for them.
- missing_service_pages: the services without a page (title) with a one-line description (text).
- no_cta: no items; title = a clear above-the-fold promise; subtitle = who it is for; button = the main action.`;

const SYSTEM = `You are RepGet's website consultant. You look at a small business's website - screenshots of its homepage on a desktop and on a phone, what our checks found, and its profile - and write, for EACH problem found, the words its owner will read in their RepGet dashboard and in an email: what is wrong, shown next to the proof, and how RepGet's team fixes it.

Rules:
- One entry for every finding in the list, with its "kind". Leave a finding out only when the screenshots or the homepage's words contradict it: the checks look for certain words and can miss a section that is there under another name. Read the homepage's words before writing that something is missing (reviews, questions and answers, a way to get in touch, a newsletter, a blog, booking); when it is there, leave the finding out. Those marked FELT are never left out for being minor.
- missing_service_pages was found by comparing words, so check it by meaning before anything else: read the website's list of pages, and keep a service in "services_without_page" only when no page there is about it, under any name and in any language ("Music videos" has its page at /music-video; "AI visibility" may be at /rank-on-chatgpt). In doubt, the service has a page. Write that entry, its preview's items included, about the services you kept and no others; leave the entry out when fewer than two are left.
- A finding marked CHECK was found by comparing words or sizes and may be wrong. Before writing, decide row by row (its "row" number) whether it really is a problem for this business, following the note given for that kind, and answer in "rows_that_hold". In doubt, leave the row out: telling an owner something untrue about their own website costs more than missing a problem. Write that entry only about the rows you kept; leave the entry out when none is left.
- Add "no_cta" when it is allowed and the desktop screenshot shows no clear call to action (a button or a contact action) visible without scrolling. Never add any other kind.
- The entries must not repeat each other: each has its own headline, problem and fix. Every one is read on its own, so it must be understood without the others.
- The headline names the problem in plain words an owner recognises ("Your homepage takes 8.4 seconds to show on a phone"), not a slogan.
- Say only what was looked at. no_testimonials, no_lead_capture and no_contact are about the homepage: write "your homepage", never "your website" or "nowhere". In no_faq, "otherPagesRead" says how many other pages were read too; with 0, write about the homepage only. Never say how a visitor reaches a page ("only by digging") unless the finding says it.
- Be concrete and specific to this website: name its services, its audience, what a visitor sees. Never generic.
- No audits, scores, grades, percentages of performance or lengthy reports. A real problem, its cost to the business and a clear fix.
- Facts only from the input. Never invent figures, clients, awards or results, and never promise a time or a speed after the fix. Benefits describe what the change does, not guaranteed outcomes.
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
  const evidence = (finding: Finding) =>
    deepMeta(finding.kind) !== null && Array.isArray(finding.evidence.rows) ? { total: finding.evidence.total, rows: finding.evidence.rows.map((row, index) => ({ row: index + 1, ...(row as object) })) } : finding.evidence;
  const findings = input.findings.map((finding) => `- ${needsCheck(finding) ? "CHECK " : ""}${isFelt(finding) ? "FELT " : ""}${finding.kind} (page ${finding.pageUrl}): ${JSON.stringify(evidence(finding))}`).join("\n");
  // Only the kinds found in this scan: the rest would be noise.
  const notes = input.findings.flatMap((finding) => {
    const note = DEEP_NOTES[finding.kind];
    return note ? [`- ${finding.kind}: ${note.write}${note.check && needsCheck(finding) ? ` CHECK: ${note.check}` : ""}`] : [];
  });
  return [
    `Write in: ${LANGUAGE_NAMES[input.locale]}.`,
    `Allowed kinds: ${[...input.allowedKinds].join(", ")}.`,
    `Brand colours: primary ${input.brand.primary}, accent ${input.brand.accent}.`,
    "What our checks found (strongest first):",
    findings || "- (nothing from the checks; only no_cta can apply)",
    ...(notes.length > 0 ? ["", "Notes on these kinds:", ...notes] : []),
    "",
    dataBlock("website_page", profile),
    ...(input.findings.some((finding) => finding.kind === "missing_service_pages" || finding.kind === "unanswered_searches")
      ? ["", "The website's pages (address, then title where it was read):", dataBlock("website_page", (input.pages ?? []).map((page) => [page.path, page.title].filter(Boolean).join(" | ")).join("\n") || "(none known)")]
      : []),
    "",
    ...(input.homepageText ? ["The homepage's words, menu and footer included (cut in the middle when long):", dataBlock("website_page", input.homepageText), ""] : []),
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
        max_tokens: Math.max(9_000, 1_100 * (input.maxProblems ?? MAX_PROBLEMS)) + THINKING_ROOM,
        system: SYSTEM,
        output_config: { effort: QUICK_EFFORT, format: { type: "json_schema", schema: schemaFor(allowed, { checked: input.findings.filter(needsCheck).map((finding) => finding.kind), maxProblems: input.maxProblems }) } },
        messages: [{ role: "user", content }],
      },
      // The whole scan is one job step of at most 800 s: up to 110 s reading the site, 150 s for the deeper checks, 75 s per round of pictures, and this, a second try included.
      { timeout: 180_000, maxRetries: 1, signal: AbortSignal.timeout(240_000) },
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
  const parsed = parsePitches(raw, allowed);
  if (!parsed.ok) return { ok: false, reason: parsed.reason, error: parsed.error, costCents };
  const named = (raw as { services_without_page?: unknown }).services_without_page;
  const withoutPage = Array.isArray(named) ? named.filter((name): name is string => typeof name === "string") : undefined;
  return { ok: true, pitches: parsed.pitches, withoutPage, held: readHeld((raw as { rows_that_hold?: unknown }).rows_that_hold), dropped: parsed.dropped, costCents, model: response.model || model, usage };
}
