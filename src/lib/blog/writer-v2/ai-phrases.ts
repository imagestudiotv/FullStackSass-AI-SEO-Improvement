/**
 * Words and phrases that make a blog post read as machine-written (Daniel,
 * 2026-12-12: RepGet's own posts "read long and AI-like"). One list, used
 * twice: the new blog writer is told never to use them
 * (lib/blog/writer-v2/prompt.ts), and the quality check flags any that slip
 * through (lib/blog/writer-v2/quality-check.ts).
 *
 * The repo had no shared list before this: the house-style writer names eight
 * of these in one line of its prompt (lib/blog/autopilot/write.ts), and the
 * customer writer only bans "filler openings". This list starts from those
 * and adds the common tells. English only: the check is skipped for the
 * words of other languages (a rewrite of an Italian post is checked for
 * everything else).
 *
 * Each entry is matched as whole words, case-insensitively, with any
 * apostrophe form ("today's" / "today’s"). Keep entries lower case.
 */
export const AI_PHRASES: readonly string[] = [
  // Hype verbs and adjectives.
  "unlock",
  "unlocking",
  "unleash",
  "supercharge",
  "skyrocket",
  "game-changer",
  "game changer",
  "game-changing",
  "revolutionize",
  "revolutionise",
  "cutting-edge",
  "next-level",
  "elevate",
  "elevating",
  "empower",
  "empowering",
  "seamless",
  "seamlessly",
  "leverage",
  "leveraging",
  "harness the power",
  "holistic",
  "synergy",
  "paradigm",
  "transformative",
  "unparalleled",
  "groundbreaking",
  "world-class",
  // The classic tells.
  "delve",
  "delves",
  "delving",
  "tapestry",
  "testament to",
  "realm",
  "landscape of",
  "navigate the",
  "navigating the",
  "embark",
  "treasure trove",
  "a myriad of",
  "plethora",
  "in the ever-evolving",
  "ever-evolving",
  "ever-changing",
  "fast-paced world",
  "in today's digital",
  "in today's world",
  "in today's fast-paced",
  "in this day and age",
  "look no further",
  "it's important to note",
  "it is important to note",
  "it's worth noting",
  "it is worth noting",
  "it's crucial to",
  "it is crucial to",
  "in conclusion",
  "in summary",
  "to sum up",
  "at the end of the day",
  "when it comes to",
  "whether you're a",
  "rest assured",
  "dive into",
  "dive deep",
  "deep dive",
  "let's dive",
  "let's explore",
  "buckle up",
  "the secret sauce",
  "unlock the full potential",
  "take it to the next level",
  "stay ahead of the curve",
  "a must-have",
  "pivotal",
  "crucial role",
  "plays a vital role",
  "plays a crucial role",
  "vital role",
  "meticulous",
  "meticulously",
  "bustling",
  "underscore",
  "underscores",
  "showcasing",
];

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** One pattern for the whole list: whole words, any apostrophe, any case. */
const PATTERN = new RegExp(
  `(?<![\\p{L}\\p{N}-])(?:${[...AI_PHRASES]
    .sort((a, b) => b.length - a.length)
    .map((phrase) => escape(phrase).replace(/'/g, "['’]").replace(/ /g, "\\s+"))
    .join("|")})(?![\\p{L}\\p{N}-])`,
  "giu",
);

/** The listed phrases in `text`, each once, lower case, in the order first met. */
export function aiPhrasesIn(text: string): string[] {
  const found = new Set<string>();
  for (const match of text.matchAll(PATTERN)) found.add(match[0].toLowerCase().replace(/’/g, "'").replace(/\s+/g, " "));
  return [...found];
}

/** The list as the writer reads it: quoted, comma-separated. */
export function aiPhraseRule(): string {
  return `Never use these words or phrases, or close variants of them: ${AI_PHRASES.map((phrase) => `"${phrase}"`).join(", ")}.`;
}
