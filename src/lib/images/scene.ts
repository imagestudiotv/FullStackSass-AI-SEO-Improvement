import { anthropic, isAiConfigured, MODELS } from "@/lib/ai/client";
import { QUICK_EFFORT, THINKING_ROOM } from "@/lib/ai/thinking";
import { articleTask, measuredRequest, type MeasureAi } from "@/lib/ai/article-tasks";
import { personsIn } from "@/lib/articles/voice-plan";
import { normalizeLanguage } from "@/lib/websites/languages";

/**
 * What the header image should SHOW, read from the article itself.
 *
 * The image prompt used to be the title and the business's industry - "An
 * image illustrating 'Wedding Photo Booth Rentals: What to Know Before You
 * Book' for a film and photography business" - so the picture matched the
 * headline's words at best and the article's actual subject by luck. The
 * client's requirement is that the image matches the content.
 *
 * So a small model reads the title, the section headings and the opening, and
 * writes one concrete photograph: what is in the frame, where, what is
 * happening. That scene is the image prompt, and a plain description of it is
 * the alt text - which also serves screen readers and search better than
 * repeating the title.
 *
 * Returns null on any failure: the caller falls back to the title-based
 * prompt, because an image a little less specific beats no image.
 */

export type ArticleScene = {
  /** The photograph to generate, 1-3 sentences. */
  scene: string;
  /** Alt text: what the picture shows, for someone who cannot see it. */
  alt: string;
};

const SCHEMA = {
  type: "object",
  properties: {
    scene: {
      type: "string",
      description:
        "One realistic photograph illustrating the article's actual subject: subject, setting, action, composition, light. 1-3 sentences, under 70 words.",
    },
    alt: {
      type: "string",
      description:
        "Plain description of that photograph for alt text, under 125 characters.",
    },
  },
  required: ["scene", "alt"],
  additionalProperties: false,
} as const;

const SYSTEM = `You choose the header photograph for a blog article.

Describe ONE realistic photograph that a reader would expect above THIS
article - its specific subject, not the business in general and not a generic
stock image. If the article is about a thing, show that thing in use; if it is
about a place, show that place; if it is a comparison or a how-to, show the
situation the reader is in.

Rules:
- Concrete and visual: who or what is in the frame, the setting, the action,
  the composition and the light. No abstract ideas, no metaphors.
- Nothing with readable text: no signs, captions, screens, documents or logos.
- No real, identifiable people, brands or products by name.
- No charts, diagrams, collages or split images.
- Match the country or region the article is about when it names one.`;

/**
 * The cover for a website on the quality switch (lib/quality/switch.ts):
 * set where the business is, like the benchmark's coordinator at a desk with
 * the Toronto skyline behind (review-reports/2026-11-30/reference-article,
 * g5-hero.png). Added to the rules only when a place is given, so with the
 * switch off the request is today's, word for word.
 */
const LOCAL_RULES = `
- The business is in the place named under "Business location". When the
  article is about the business's own service, customers or area, set the
  photograph there, recognisably: the city's typical streets, skyline,
  buildings or landscape seen through a window or around the subject - with
  no readable signs and no famous landmark as the subject itself.
- Any people are anonymous: never a real, famous or recognisable person.`;

/**
 * Added for a guarded article (lib/articles/article-guard.ts): the picture is
 * made, so it must never look like evidence of the business - its shop, its
 * people, its papers, its prices or its results - and its alt text says what
 * is seen and nothing about whose it is.
 */
const GUARDED_RULES = `
- The photograph is an ILLUSTRATION, not proof of anything about the business. Never show
  a shop front or premises as the business's own, staff posing as its team, uniforms or
  vehicles with a name, certificates, diplomas, awards, badges, reviews, price tags, menus
  with prices, before-and-after views or the result of a job it did. Show the subject itself.
- alt: say plainly what is seen, in the language of the article. No price or other number,
  no business name, no "our", and nothing that says the photograph shows the business's own
  product, people or place.`;

/** A thing that would read as proof of the business, in a scene (written in English as a rule). What the scene rules out ("no signs") does not count. */
const PROOF = /\b(?:certificat\w*|diplomas?|awards?|trophy|trophies|price ?(?:tags?|lists?|labels?)|logos?|signage|sign ?boards?|name ?(?:boards?|tags?|badges?)|shop ?fronts?|store ?fronts?|before[- ]and[- ]after|review stars|testimonials?)\b/i;
const RULED_OUT = /\b(?:no|without|free of|not)\b[^.;]*/gi;
const PRICE = /[€$£%]|\d\s*(?:lei|ron|eur|usd|gbp|zł|pln|chf)(?!\p{L})/iu;

/** "Illustration: <subject>", for a picture whose own description cannot be used. */
const ILLUSTRATION: Record<string, string> = {
  English: "Illustration:", Spanish: "Ilustración:", French: "Illustration :", Italian: "Illustrazione:", German: "Illustration:",
  Portuguese: "Ilustração:", Dutch: "Illustratie:", Polish: "Ilustracja:", Romanian: "Ilustrație:",
};

/**
 * A guarded article's scene, or null when it would look like proof: the
 * caller then makes the cover from the title (with the same rules in the
 * request, lib/images/generate.ts) or leaves a section's picture out. An alt
 * text that names a price or speaks for the business is replaced.
 */
export function illustrationOnly(scene: ArticleScene | null, subject: string, language: string | null | undefined): ArticleScene | null {
  if (!scene || PROOF.test(scene.scene.replace(RULED_OUT, " "))) return null;
  const persons = personsIn(scene.alt, language ?? null);
  if (!PRICE.test(scene.alt) && persons.i + persons.we === 0) return scene;
  const word = ILLUSTRATION[normalizeLanguage(language ?? null) ?? ""];
  return { ...scene, alt: (word ? `${word} ${subject}` : subject).slice(0, 150) };
}

/** Headings and the opening paragraphs: what the article is about. */
function outlineOf(html: string): string {
  const text = (s: string) =>
    s
      .replace(/<[^>]+>/g, " ")
      .replace(/&[a-z#0-9]+;/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
  const headings = [...html.matchAll(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/gi)]
    .map((m) => text(m[1]))
    .filter(Boolean)
    .slice(0, 10);
  const paragraphs = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => text(m[1]))
    .filter(Boolean)
    .slice(0, 3)
    .join(" ")
    .slice(0, 1500);
  return [
    headings.length ? `Sections:\n- ${headings.join("\n- ")}` : null,
    paragraphs ? `Opening:\n${paragraphs}` : null,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export async function describeArticleScene(article: {
  title: string;
  targetKeyword?: string | null;
  industry?: string | null;
  country?: string | null;
  bodyHtml: string | null;
  /** Quality switch only: the business's city or area ("Toronto, Canada"). Absent, the request is today's. */
  place?: string | null;
  /** The safer article writer (ArticleBrief.guarded): an illustration that cannot pass for the business. Absent, the request is today's. */
  guarded?: boolean;
  /** Guarded only: the article's language, for the alt text. */
  language?: string | null;
  /** "Lower-cost articles" (lib/ai/article-tasks.ts LOWER_COST_TASKS): the cheaper model, same effort and room. Absent: as before. */
  lowerCost?: boolean;
}, measure?: MeasureAi): Promise<ArticleScene | null> {
  if (!isAiConfigured()) return null;

  const place = article.place?.trim() || null;
  const content = [
    `Title: ${article.title}`,
    article.targetKeyword ? `Topic: ${article.targetKeyword}` : null,
    article.industry ? `Written for a business in: ${article.industry}` : null,
    article.country ? `Business country: ${article.country}` : null,
    place ? `Business location: ${place.slice(0, 120)}` : null,
    article.guarded && article.language ? `Article language: ${article.language}` : null,
    article.bodyHtml ? outlineOf(article.bodyHtml) : null,
  ]
    .filter(Boolean)
    .join("\n\n");

  const model = measure ? articleTask("image_scene", false, { lowerCost: article.lowerCost }).model : MODELS.EXTRACTION;
  try {
    const response = await measuredRequest("image_scene", () => anthropic.messages.create({
      model,
      max_tokens: 600 + THINKING_ROOM,
      system: `${SYSTEM}${place ? LOCAL_RULES : ""}${article.guarded ? GUARDED_RULES : ""}`,
      output_config: { effort: QUICK_EFFORT, format: { type: "json_schema", schema: SCHEMA } },
      messages: [{ role: "user", content }],
    }, { maxRetries: measure ? 0 : 2 }), measure, model);
    const block = response.content.find((item) => item.type === "text");
    if (!block || block.type !== "text" || response.stop_reason !== "end_turn") {
      return null;
    }
    const parsed = JSON.parse(block.text) as Partial<ArticleScene>;
    if (typeof parsed.scene !== "string" || !parsed.scene.trim()) return null;
    const scene: ArticleScene = {
      scene: parsed.scene.trim().slice(0, 600),
      alt: (typeof parsed.alt === "string" && parsed.alt.trim()
        ? parsed.alt
        : article.title
      )
        .trim()
        .slice(0, 150),
    };
    return article.guarded ? illustrationOnly(scene, article.title, article.language) : scene;
  } catch {
    return null;
  }
}

const BODY_SCHEMA = {
  type: "object",
  properties: {
    images: {
      type: "array",
      items: SCHEMA,
      description: "One photograph per section listed, in the same order.",
    },
  },
  required: ["images"],
  additionalProperties: false,
} as const;

const BODY_SYSTEM = `You choose the photographs INSIDE a blog article: one for each
section listed, placed in that section.

Each photograph shows what ITS section is about - its specific subject, not the
article's title again and not the business in general. They must differ from
each other and from the header photograph described, so a reader scrolling the
article never sees the same picture twice.

${SYSTEM.split("\n").slice(SYSTEM.split("\n").indexOf("Rules:")).join("\n")}`;

/**
 * The pictures inside an article (client, 2026-10-13), one per section, in
 * one call so they can be made to differ from each other and from the cover.
 * An entry is null when the model gave nothing usable for that section; the
 * whole result is null on failure. The caller skips what has no scene - a
 * picture less beats a wrong one.
 */
export async function describeBodyScenes(article: {
  title: string;
  targetKeyword?: string | null;
  industry?: string | null;
  country?: string | null;
  /** The header photograph, so the body pictures do not repeat it. */
  coverScene?: string | null;
  sections: { heading: string; text: string }[];
  /** As for describeArticleScene. */
  guarded?: boolean;
  language?: string | null;
  lowerCost?: boolean;
}, measure?: MeasureAi): Promise<(ArticleScene | null)[] | null> {
  if (!isAiConfigured() || article.sections.length === 0) return null;

  const content = [
    `Title: ${article.title}`,
    article.targetKeyword ? `Topic: ${article.targetKeyword}` : null,
    article.industry ? `Written for a business in: ${article.industry}` : null,
    article.country ? `Business country: ${article.country}` : null,
    article.guarded && article.language ? `Article language: ${article.language}` : null,
    article.coverScene ? `Header photograph (do not repeat it): ${article.coverScene}` : null,
    article.sections
      .map((section, i) => `Section ${i + 1}: ${section.heading}\n${section.text.slice(0, 700)}`)
      .join("\n\n"),
  ]
    .filter(Boolean)
    .join("\n\n");

  const model = measure ? articleTask("body_scenes", false, { lowerCost: article.lowerCost }).model : MODELS.EXTRACTION;
  try {
    const response = await measuredRequest("body_scenes", () => anthropic.messages.create({
      model,
      max_tokens: 400 + 300 * article.sections.length + THINKING_ROOM,
      system: article.guarded ? `${BODY_SYSTEM}${GUARDED_RULES}` : BODY_SYSTEM,
      output_config: { effort: QUICK_EFFORT, format: { type: "json_schema", schema: BODY_SCHEMA } },
      messages: [{ role: "user", content }],
    }, { maxRetries: measure ? 0 : 2 }), measure, model);
    const block = response.content.find((item) => item.type === "text");
    if (!block || block.type !== "text" || response.stop_reason !== "end_turn") return null;
    const scenes = parseBodyScenes(block.text, article.sections);
    return article.guarded ? (scenes?.map((scene, i) => illustrationOnly(scene, article.sections[i]!.heading, article.language)) ?? null) : scenes;
  } catch {
    return null;
  }
}

/** One entry per section, in order; a missing or empty scene is null. */
export function parseBodyScenes(text: string, sections: { heading: string }[]): (ArticleScene | null)[] | null {
  let parsed: { images?: unknown };
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  const images = Array.isArray(parsed.images) ? parsed.images : [];
  return sections.map((section, i) => {
    const item = images[i] as Partial<ArticleScene> | undefined;
    if (!item || typeof item.scene !== "string" || !item.scene.trim()) return null;
    const alt = typeof item.alt === "string" && item.alt.trim() ? item.alt : section.heading;
    return { scene: item.scene.trim().slice(0, 600), alt: alt.trim().slice(0, 150) };
  });
}
