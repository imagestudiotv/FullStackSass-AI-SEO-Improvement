/**
 * "Reuse article banners" (Daniel's ticket of 22 Dec 2026; docs/article-banners.md), migration 0142,
 * re-exported by ./schema at its end. Through ./table's pgTable, so RLS is on with no policy (server-only access).
 */

import { index, jsonb, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { pk } from "./columns";
// Lazy references only: a cycle with ./schema that never reads a value at load.
import { articles, websites } from "./schema";
import { pgTable } from "./table";

/**
 * The words of one article's two banners (lib/articles/blocks/banner-reuse.ts), one row per article that got
 * them while the switch was on. `reused_from` null: written for this article by the model, every field passed
 * its checks, so the row may serve later articles of the same website, language, button address and offer
 * (`target`, `offer_key`). Set: this article used those saved words instead of a model call, and paid nothing
 * for them. Words that failed a check or fell back to the plain wording are never stored.
 */
export const articleBannerWords = pgTable(
  "article_banner_words",
  {
    id: pk(),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    /** One row per article: a second try of the same article finds its own row. */
    articleId: uuid("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    /** The article's language, as lib/websites/languages.ts names it ("Romanian"). */
    language: text("language").notNull(),
    /** The address the banners' button opens, normalised (lib/articles/blocks/banner-reuse.ts bannerTarget). */
    target: text("target").notNull(),
    /** "" for an ordinary article; a guarded one's offer ("offer:...") or "own" (its own statements only). */
    offerKey: text("offer_key").notNull().default(""),
    /** BannerWords (lib/articles/blocks/banner-html.ts): all six texts. */
    words: jsonb("words").notNull(),
    /** The row whose words this article used; null when they were written for it. No foreign key: the article stays "reused" when that row goes. */
    reusedFrom: uuid("reused_from"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("article_banner_words_article_uidx").on(table.articleId),
    index("article_banner_words_key_idx").on(table.websiteId, table.language, table.target, table.offerKey),
    index("article_banner_words_reused_from_idx").on(table.reusedFrom),
  ],
);
