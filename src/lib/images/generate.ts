import { imageStylePrompt } from "@/lib/websites/article-options";
import { safeFetch } from "@/lib/net/safe-fetch";
import {
  ARTICLE_IMAGE_HEIGHT,
  ARTICLE_IMAGE_WIDTH,
  LANDSCAPE_COMPOSITION,
  openAiSize,
  toArticleImage,
} from "@/lib/images/process";
import { noteRefusal, requireService } from "@/lib/spending/limits";
import { openAiImageCostUsd, REPLICATE_FLUX_SCHNELL_PER_IMAGE_USD, type ImageQuality, type OpenAiImageUsage } from "@/lib/images/pricing";

/**
 * Downloading a generated image from the URL a provider returned: public
 * addresses only, at most 25 MB (checked while streaming), within 60 seconds.
 */
const IMAGE_DOWNLOAD = { maxBytes: 25 * 1024 * 1024, timeoutMs: 60_000 };

/**
 * Article images.
 *
 * Anthropic does not generate images, so this needs a second AI vendor. Which
 * one is a commercial decision — pricing and licence terms differ, and the
 * customer owns the output — so the provider is chosen by environment variable
 * rather than baked in. Adding a key switches it on; adding none leaves every
 * other part of the product working.
 *
 * Two providers are supported because they are the realistic choices and their
 * APIs are small enough that supporting both costs little:
 *
 *   IMAGE_PROVIDER=openai     OPENAI_API_KEY=...      (gpt-image-2)
 *   IMAGE_PROVIDER=replicate  REPLICATE_API_TOKEN=... (flux-schnell)
 *
 * Verify any model change with `npm run check:images`: a wrong model id fails
 * inside the publish job, after the article is written, where nobody sees it.
 *
 * Images are returned as raw bytes rather than a provider URL. Provider-hosted
 * URLs expire — often within the hour — so storing one would give the customer
 * an article whose image silently disappears days later.
 */

export type ImageProvider = "openai" | "replicate";

export type GeneratedImage = {
  /** Raw image bytes, ready to upload: always a 1280 x 720 JPEG (lib/images/process.ts). */
  data: Buffer;
  /** MIME type, for the upload: image/jpeg. */
  contentType: string;
  width: number;
  height: number;
  /** Alt text describing the image, required for accessibility and SEO. */
  alt: string;
  /** What it cost us, in USD, for per-tenant cost tracking. */
  costUsd: number;
  /** The service that made it, for the same. */
  provider?: string;
};

/*
 * What each image costs - OpenAI measured from the response's token usage
 * (text input, image input and image output, each at its published rate),
 * a per-image estimate when the response has none, Replicate's flat rate -
 * is in lib/images/pricing.ts, with the price pages it comes from.
 */

/** The configured provider, or null when none is set up. */
export function activeProvider(): ImageProvider | null {
  const configured = process.env.IMAGE_PROVIDER?.trim().toLowerCase();

  if (configured === "openai") {
    return process.env.OPENAI_API_KEY ? "openai" : null;
  }
  if (configured === "replicate") {
    return process.env.REPLICATE_API_TOKEN ? "replicate" : null;
  }

  /**
   * No explicit choice: infer from whichever key exists, so setting one key is
   * enough to switch the feature on. Deliberately does NOT guess when both are
   * present — that is a real ambiguity the operator should resolve.
   */
  const hasOpenAi = Boolean(process.env.OPENAI_API_KEY);
  const hasReplicate = Boolean(process.env.REPLICATE_API_TOKEN);
  if (hasOpenAi && !hasReplicate) return "openai";
  if (hasReplicate && !hasOpenAi) return "replicate";

  return null;
}

/** True when article images can be generated on this deployment. */
export function isImageGenerationConfigured(): boolean {
  return activeProvider() !== null;
}

/**
 * The local, on-brand cover (quality v2; Daniel's benchmark, g5-hero.png:
 * the coordinator at a desk with the Toronto skyline behind): where the
 * business is, and its colour as an accent. Only for a website on the quality
 * switch - generate-article.ts passes it only then - so every other cover's
 * prompt is today's.
 */
export type CoverLocal = {
  /** "Toronto, Canada": the business's city or area, from its facts sheet or Google's view. */
  place: string | null;
  /** websites.brand_color, normalised "#rrggbb". */
  brandColor: string | null;
};

export function coverLocalPrompt(local: CoverLocal | null | undefined): string[] {
  if (!local || (!local.place && !local.brandColor)) return [];
  return [
    local.place ? `Set in ${local.place.slice(0, 120)}, recognisable as that place, with no readable signs.` : null,
    local.brandColor ? `Colour accents that echo the brand colour ${local.brandColor}, kept natural.` : null,
    "Any people are anonymous, never a real or recognisable person.",
  ].filter((line): line is string => Boolean(line));
}

/** A made picture must not pass for evidence of the business (lib/images/scene.ts GUARDED_RULES). */
const ILLUSTRATION_ONLY =
  "An illustration of the subject only: no shop front with a name, no price tags, no certificates or awards, no branded uniforms or vehicles, no before-and-after view.";

/**
 * Turns an article title into an image brief.
 *
 * Deliberately asks for photography with no text in it. Image models render
 * text as convincing gibberish, and a header image with misspelled words on a
 * customer's live site is worse than no image at all.
 */
function buildPrompt(
  title: string,
  industry: string | null,
  /**
   * The customer's chosen style, from the Article Settings screen.
   *
   * NOT READ AT ALL until now: the column existed, the picker wrote to it,
   * and this asked for "natural lighting, realistic, editorial style"
   * whatever anybody chose. Someone who picked Watercolour got photographs
   * and had no way to tell the setting did nothing.
   */
  style?: string | null,
  /** "How your brand should look in images", in the customer's own words. */
  brief?: string | null,
  /** Standing exclusions - "never show faces" and the like. */
  instructions?: string | null,
  /**
   * What to show, read from the article (lib/images/scene.ts). When present
   * it replaces the title as the subject, so the picture matches the content
   * rather than the headline's words.
   */
  scene?: string | null,
  /** Quality switch only (lib/images/brand-image.ts): where the business is and its colour. Absent, today's prompt. */
  local?: CoverLocal | null,
  /** A guarded article (lib/articles/article-guard.ts). Absent, today's prompt. */
  guarded?: boolean,
): string {
  const context = industry ? ` for a ${industry} business` : "";
  return [
    scene
      ? `A photograph for an article titled "${title}": ${scene}`
      : `An image illustrating "${title}"${context}.`,
    imageStylePrompt(style),
    brief ? `Brand look: ${brief}` : null,
    ...coverLocalPrompt(local),
    instructions,
    "Suitable as a blog header.",
    LANDSCAPE_COMPOSITION,
    guarded ? ILLUSTRATION_ONLY : null,
    "No text, no words, no letters, no logos, no watermarks in the image.",
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * OpenAI image model.
 *
 * Overridable by env so a newer model can be adopted without a deploy: OpenAI
 * ships these faster than we release, and hardcoding one means a code change
 * every time. An unknown id fails loudly on the first call rather than
 * silently falling back to an older, cheaper model the customer did not ask
 * for.
 */
function openAiModel(): string {
  return process.env.OPENAI_IMAGE_MODEL?.trim() || "gpt-image-2";
}

async function generateWithOpenAi(
  prompt: string,
  /** gpt-image quality; omitted, the model chooses ("auto"). */
  quality?: ImageQuality,
): Promise<{ data: Buffer; costUsd: number }> {
  await requireService("openai");
  const response = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      /**
       * Always sent. The endpoint still defaults to dall-e-2, so omitting this
       * would quietly generate a far worse image rather than erroring.
       */
      model: openAiModel(),
      prompt,
      n: 1,
      /**
       * The widest landscape size THIS model documents (1536x1024 for the
       * gpt-image models), or the universal square for anything else - never
       * the final 1280x720, which no model offers. The result is cropped or
       * fitted to 1280x720 afterwards (lib/images/process.ts).
       * `response_format` is deliberately NOT sent: it is a dall-e
       * parameter, and the GPT image models reject it.
       */
      size: openAiSize(openAiModel()),
      ...(quality ? { quality } : {}),
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    const limit = await noteRefusal("openai", response.status, detail);
    if (limit) throw limit;
    throw new Error(
      `Image provider rejected the request (${response.status}): ${detail.slice(0, 200)}`,
    );
  }

  const body = (await response.json()) as {
    data?: { b64_json?: string; url?: string }[];
    usage?: OpenAiImageUsage & { total_tokens?: number };
  };
  const first = body.data?.[0];

  /**
   * Cost is read from the response rather than assumed. Output tokens vary
   * with resolution and quality, so a hardcoded per-image figure would drift
   * from the real bill as soon as either changes. The prompt's input tokens
   * are billed too, so they are counted (lib/images/pricing.ts).
   */
  const costUsd = openAiImageCostUsd(openAiModel(), body.usage, quality);

  if (first?.b64_json) {
    return { data: Buffer.from(first.b64_json, "base64"), costUsd };
  }

  /**
   * The GPT image models always return base64 and never a url — `url` is
   * dall-e only. Handled anyway so that pointing OPENAI_IMAGE_MODEL at a
   * dall-e model still works. Downloaded immediately rather than stored: those
   * links expire, and a stored one becomes a broken image on a live page.
   */
  if (first?.url) {
    // A URL the provider's response named: fetched through the public-
    // address guard like any other destination we did not choose.
    const image = await safeFetch(first.url, IMAGE_DOWNLOAD);
    if (!image.ok) throw new Error("Could not download the generated image");
    return { data: Buffer.from(await image.arrayBuffer()), costUsd };
  }

  throw new Error("Image provider returned no image");
}

async function generateWithReplicate(
  prompt: string,
): Promise<{ data: Buffer; costUsd: number }> {
  await requireService("replicate");
  /**
   * Prefer=wait blocks until the prediction finishes, so no polling loop is
   * needed. Replicate caps that wait at 60s and then returns the prediction
   * unfinished, which is handled below rather than assumed away.
   */
  const response = await fetch(
    "https://api.replicate.com/v1/models/black-forest-labs/flux-schnell/predictions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}`,
        "Content-Type": "application/json",
        Prefer: "wait",
      },
      body: JSON.stringify({
        input: { prompt, num_outputs: 1, aspect_ratio: "16:9" },
      }),
    },
  );

  if (!response.ok) {
    const detail = await response.text();
    const limit = await noteRefusal("replicate", response.status, detail);
    if (limit) throw limit;
    throw new Error(
      `Image provider rejected the request (${response.status}): ${detail.slice(0, 200)}`,
    );
  }

  const body = (await response.json()) as {
    status?: string;
    output?: string[] | string;
    error?: string;
  };

  if (body.error) throw new Error(String(body.error));
  if (body.status !== "succeeded") {
    // Still running after the wait. Treated as a failure for this article
    // rather than blocking generation; the next run retries.
    throw new Error("Image generation did not finish in time");
  }

  const url = Array.isArray(body.output) ? body.output[0] : body.output;
  if (!url) throw new Error("Image provider returned no image");

  const image = await safeFetch(url, IMAGE_DOWNLOAD);
  if (!image.ok) throw new Error("Could not download the generated image");
  return {
    data: Buffer.from(await image.arrayBuffer()),
    costUsd: REPLICATE_FLUX_SCHNELL_PER_IMAGE_USD,
  };
}

/**
 * A picture exactly as `prompt` describes it, text included: the blog
 * autopilot's diagrams (lib/blog/autopilot/pictures.ts), where the words ARE
 * the picture. OpenAI only - its image models write legible text, the
 * Replicate model does not - so callers check isOpenAiImageConfigured()
 * first. Returned as the provider made it (PNG, 1536 x 1024 for gpt-image).
 */
export async function generateOpenAiImage(
  prompt: string,
  quality: "low" | "medium" | "high",
): Promise<{ data: Buffer; costUsd: number }> {
  if (activeProvider() !== "openai") throw new Error("OpenAI image generation is not configured");
  return generateWithOpenAi(prompt, quality);
}

/** True when pictures with text in them can be made (see generateOpenAiImage). */
export function isOpenAiImageConfigured(): boolean {
  return activeProvider() === "openai";
}

/**
 * Generates a header image for an article.
 *
 * Throws when no provider is configured — callers check
 * isImageGenerationConfigured() first and skip images entirely rather than
 * failing the article. An article without an image is still a good article.
 */
export async function generateArticleImage(
  title: string,
  industry: string | null,
  /**
   * What the customer asked for, when they are replacing an image they did
   * not like. Their words are used instead of the generated description —
   * "a night-time shot, no people" cannot be expressed by tweaking a title.
   *
   * The no-text rule is still appended, because a header image with letters
   * in it is wrong whoever asked for it, and the model invents unreadable
   * pseudo-text given the chance.
   */
  customPrompt?: string | null,
  /**
   * The website's saved image settings.
   *
   * Optional so existing callers keep compiling, but every real caller should
   * pass them: without it the style picker on the settings screen is
   * decoration.
   */
  settings?: {
    style?: string | null;
    brief?: string | null;
    instructions?: string | null;
    /** The article-matched scene and its alt text. See lib/images/scene.ts. */
    scene?: string | null;
    alt?: string | null;
    /** Quality switch only: the local, on-brand cover (CoverLocal). */
    local?: CoverLocal | null;
    /** The safer article writer (ArticleBrief.guarded). A person's own description (customPrompt) is used as they wrote it. */
    guarded?: boolean;
    /** OpenAI's picture quality; left out, its model chooses. "medium" for lower-cost articles (lib/articles/lower-cost.ts). */
    quality?: ImageQuality;
  },
): Promise<GeneratedImage> {
  const provider = activeProvider();
  if (!provider) {
    throw new Error("No image provider is configured");
  }

  const wanted = customPrompt?.trim();
  const prompt = wanted
    ? `${wanted.slice(0, 500)} ${LANDSCAPE_COMPOSITION} No text, no words, no letters, no logos, no watermarks in the image.`
    : buildPrompt(
        title,
        industry,
        settings?.style,
        settings?.brief,
        settings?.instructions,
        settings?.scene,
        settings?.local,
        settings?.guarded,
      );
  const generated =
    provider === "openai"
      ? await generateWithOpenAi(prompt, settings?.quality)
      : await generateWithReplicate(prompt);

  /*
    Whatever the provider sent - a 3:2 PNG, a 16:9 WebP, a square - becomes a
    verified 1280x720 JPEG here, for the first generation, a regeneration
    and a publish-time generation alike: all three come through this function.
  */
  const image = await toArticleImage(generated.data);

  return {
    data: image.data,
    contentType: image.contentType,
    width: ARTICLE_IMAGE_WIDTH,
    height: ARTICLE_IMAGE_HEIGHT,
    /**
     * Alt text describes the article subject rather than the picture. A
     * screen-reader user gains nothing from "a photograph", and search engines
     * read this too.
     */
    alt: settings?.alt?.trim() || title,
    // Measured from the response where the provider reports it.
    costUsd: generated.costUsd,
    provider,
  };
}
