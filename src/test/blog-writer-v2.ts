/**
 * Fixtures for the new blog writer's tests (lib/blog/writer-v2): an article
 * body that passes every rule of the quality check, built from sentences that
 * never repeat their wording or their openings, so a test can break exactly
 * one rule at a time.
 */

const FIRST_WORDS = ["Owners", "Most", "Search", "Reviews", "Customers", "Small", "Every", "Google", "Shops", "Teams", "Clinics"];

let counter = 0;

/** A sentence of nine words, unique to this call (its made-up tokens are numbered). */
export function sentence(): string {
  counter += 1;
  const i = counter;
  return `${FIRST_WORDS[i % FIRST_WORDS.length]} q${i}a tend q${i}b to q${i}c gain q${i}d.`;
}

export function paragraph(sentences = 4): string {
  return `<p>${Array.from({ length: sentences }, sentence).join(" ")}</p>`;
}

export const KEYWORD = "local seo for plumbers";

/** The direct answer the opening starts with: it names the keyword's words. */
export const ANSWER = "Local SEO for plumbers means showing up when nearby homeowners search for a plumber, through a complete Google profile, reviews and service pages.";

export type ArticleShape = { sections?: number; paragraphs?: number; opening?: string; extra?: (index: number) => string };

/** An opening and `sections` H2 sections of `paragraphs` paragraphs each (about 36 words a paragraph). */
export function articleBody(shape: ArticleShape = {}): string {
  const sections = shape.sections ?? 7;
  const paragraphs = shape.paragraphs ?? 5;
  const opening = shape.opening ?? `<p>${ANSWER} ${sentence()}</p>`;
  const body = Array.from({ length: sections }, (_, index) => {
    const n = index + 1;
    return `<h2>Section ${n} heading h${n}x</h2>${Array.from({ length: paragraphs }, () => paragraph()).join("")}${shape.extra?.(n) ?? ""}`;
  });
  return `${opening}${body.join("")}`;
}

export const SHORT_ANSWER = "Local SEO for plumbers is how a plumbing business appears in nearby searches. Fill in the Google profile, ask for reviews and publish a page per service.";
