import Anthropic from "@anthropic-ai/sdk";

import { anthropicFetch } from "@/lib/spending/anthropic-fetch";

import { createOverride, messagesWith } from "./batch-override";

/**
 * Anthropic client.
 *
 * Constructed lazily for the same reason as the Stripe client: `next build`
 * evaluates every route module to collect page data, so a module-scope throw
 * fails the whole build on any machine without a key.
 */

/**
 * Model roles, named by job rather than used as bare ids at call sites, so
 * changing a model is one edit here.
 *
 *  - EXTRACTION: short, structured, high volume: sorting, labelling,
 *    extraction. Was Claude Haiku 4.5.
 *  - GENERATION: the article itself, which IS the product, and the other
 *    writing (chat, social posts, video ideas). Was Claude Sonnet 5.
 *  - BLOG: RepGet's own blog, written by the blog autopilot (lib/blog/autopilot):
 *    the article and its topics. Was Claude Sonnet 5 (2026-10-18, for the cost).
 *  - BLOG_TRANSLATION: the blog autopilot's translations. Was Claude Haiku 5.5
 *    (2026-10-20, for the cost). Each translation is a draft a native speaker
 *    reviews before it is published.
 *  - ARTICLE_TRANSLATION: a customer's live article in the website's other
 *    languages (lib/articles/translate-article.ts). Was Claude Haiku 5.5.
 *
 * Owner decision 2026-12-01: every role on Claude Opus 5.5 ($4 / $20 per
 * million tokens; Sonnet 5 was $2 / $10, Haiku 4.5 $1 / $5, Haiku 5.5
 * $0.10 / $0.50). Opus 5.5 always thinks - see lib/ai/thinking.ts.
 */
export const MODELS = {
  EXTRACTION: "claude-opus-5-5",
  GENERATION: "claude-opus-5-5",
  BLOG: "claude-opus-5-5",
  BLOG_TRANSLATION: "claude-opus-5-5",
  ARTICLE_TRANSLATION: "claude-opus-5-5",
  /**
   * SITE_PROFILE: the quality v2 site reading (lib/quality/site-profile.ts):
   * the profile and the business facts sheet from the homepage and up to ten
   * key pages. Claude Opus 5.5 (REPORT.md 2026-11-29, Step 1): once per
   * customer, about $0.45. QUALITY_SITE_PROFILE_MODEL overrides it.
   */
  SITE_PROFILE: "claude-opus-5-5",
} as const;

let client: Anthropic | null = null;

function getClient(): Anthropic {
  if (!client) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error("ANTHROPIC_API_KEY is not set");
    }
    client = new Anthropic({ apiKey, fetch: anthropicFetch });
  }
  return client;
}

let reader: Anthropic | null = null;

/**
 * "Half-price daily articles" (lib/ai/batch.ts): a batch is SENT through the
 * shared client above, so a limit refuses it like any paid call. Asking
 * whether it has finished, reading its answer and cancelling it cost
 * nothing, and go through this second client, outside the limits: an answer
 * already paid for is never kept waiting by a limit reached since.
 */
export function batchClients(): { messages: Anthropic["messages"]; read: Anthropic["messages"]["batches"] } {
  if (!reader) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set");
    reader = new Anthropic({ apiKey });
  }
  return { messages: getClient().messages, read: reader.messages.batches };
}

/** True when a key is configured; lets callers degrade instead of throwing. */
export function isAiConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

/**
 * Proxy so call sites read normally while construction stays deferred. Inside
 * one batched article call (lib/ai/batch-override.ts) `messages.create` is the
 * batch's; everywhere else it is the client's own.
 */
export const anthropic = new Proxy({} as Anthropic, {
  get(_target, property, receiver) {
    if (property === "messages") {
      const create = createOverride();
      if (create) return messagesWith(getClient().messages, create);
    }
    return Reflect.get(getClient(), property, receiver);
  },
});
