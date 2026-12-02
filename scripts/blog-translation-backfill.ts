/**
 * Translates the blog's published English posts into a language they do not
 * have yet - Romanian by default (added 2026-12-02) - as drafts marked
 * "needs review", the way the blog autopilot translates a new post
 * (lib/blog/autopilot/backfill.ts). Nothing is published: each draft waits
 * for an administrator to tick "reviewed by a native speaker" in Admin -> Blog.
 *
 *   TSX_TSCONFIG_PATH=scripts/tsconfig.server-scripts.json node --env-file=<env file> --import tsx scripts/blog-translation-backfill.ts
 *       (PowerShell: $env:TSX_TSCONFIG_PATH="scripts/tsconfig.server-scripts.json"; node --env-file=... --import tsx ...)
 *       DRY RUN (the default): lists the posts that would be translated and the
 *       estimated cost (lib/blog/autopilot/backfill-estimate.ts). Reads only;
 *       calls no AI and writes nothing.
 *   ... --apply
 *       translates them, one post at a time, and saves the drafts. Spends money
 *       on the Anthropic API (MODELS.BLOG_TRANSLATION).
 *
 * Options: --locale ro (any blog language but English), --limit N (the first
 * N posts, oldest first), --slug <english-slug> (one post only), --max-usd N
 * (with --apply: stop before a post whose estimate would take the total spent
 * past N; default 25).
 *
 * Safe to run again: a post that already has a translation in the language is
 * skipped (a translation made meanwhile by hand or by the autopilot wins).
 * scripts/tsconfig.server-scripts.json lets the server-only modules load outside Next.
 * Reads and writes the database in DATABASE_URL; the host is printed first.
 */
import { backfillCandidates, backfillTranslation } from "@/lib/blog/autopilot/backfill";
import { BACKFILL_RATES, sumEstimates } from "@/lib/blog/autopilot/backfill-estimate";
import { LANGUAGE_NAMES_EN } from "@/lib/blog/locale";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n/config";

const ACTOR = "Translation backfill script";

function option(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  const value = index >= 0 ? process.argv[index + 1] : undefined;
  return value && !value.startsWith("--") ? value : undefined;
}

const usd = (value: number) => `$${value.toFixed(2)}`;

async function main(): Promise<void> {
  const apply = process.argv.includes("--apply");
  const requested = option("--locale") ?? "ro";
  if (!isLocale(requested) || requested === DEFAULT_LOCALE) throw new Error(`--locale must be a blog language other than English, not "${requested}"`);
  const locale = requested as Exclude<Locale, "en">;
  const limit = option("--limit") ? Number(option("--limit")) : undefined;
  if (limit !== undefined && (!Number.isInteger(limit) || limit < 1)) throw new Error("--limit must be a whole number above 0");
  const maxUsd = Number(option("--max-usd") ?? 25);
  if (!Number.isFinite(maxUsd) || maxUsd <= 0) throw new Error("--max-usd must be a number above 0");
  const slug = option("--slug");

  const host = (() => {
    try {
      return new URL(process.env.DATABASE_URL ?? "").host || "(DATABASE_URL not set)";
    } catch {
      return "(DATABASE_URL unreadable)";
    }
  })();
  console.log(`Database      ${host}`);
  console.log(`Language      ${LANGUAGE_NAMES_EN[locale]} (${locale})`);
  console.log(`Mode          ${apply ? `APPLY - translates and saves drafts, spending up to ${usd(maxUsd)}` : "dry run - reads only"}`);
  console.log("");

  let candidates = await backfillCandidates(locale);
  if (slug) candidates = candidates.filter((post) => post.slug === slug);
  if (limit !== undefined) candidates = candidates.slice(0, limit);

  if (candidates.length === 0) {
    console.log(`Every published English post already has a ${LANGUAGE_NAMES_EN[locale]} translation${slug ? ` (or "${slug}" is not one of them)` : ""}. Nothing to do.`);
    return;
  }

  for (const post of candidates) {
    console.log(`${usd(post.estimate.usd).padStart(7)}  ${String(post.estimate.calls).padStart(2)} calls  ${post.slug}`);
  }
  const total = sumEstimates(candidates.map((post) => post.estimate));
  console.log("");
  console.log(`${candidates.length} post(s), ${total.calls} calls, about ${Math.round(total.inputTokens / 1000)}K input and ${Math.round(total.outputTokens / 1000)}K output tokens`);
  console.log(`Estimated cost: ${usd(total.usd)} on ${BACKFILL_RATES.model} ($${BACKFILL_RATES.input}/$${BACKFILL_RATES.output} per million input/output tokens) - a generous ceiling, not a quote.`);

  if (!apply) {
    console.log("");
    console.log("Dry run: nothing was translated or saved. Add --apply to translate these posts.");
    return;
  }

  console.log("");
  let spent = 0;
  let done = 0;
  const failed: string[] = [];
  for (const post of candidates) {
    if (spent + post.estimate.usd > maxUsd) {
      console.log(`Stopping before ${post.slug}: its estimate would take the total past ${usd(maxUsd)} (spent ${usd(spent)}). Run again to continue.`);
      break;
    }
    try {
      const saved = await backfillTranslation(post.id, locale, ACTOR);
      spent += saved.costUsd;
      done += 1;
      console.log(`saved   ${usd(saved.costUsd).padStart(7)}  ${post.slug} -> /${locale}/blog/${saved.slug} (draft, needs review)`);
    } catch (error) {
      const cost = (error as { usage?: { costUsd?: number } }).usage?.costUsd ?? 0;
      spent += cost;
      failed.push(post.slug);
      console.log(`FAILED  ${usd(cost).padStart(7)}  ${post.slug}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  console.log("");
  console.log(`${done} draft(s) saved, ${failed.length} failed, ${usd(spent)} spent.${failed.length ? ` Failed: ${failed.join(", ")} (run again to retry them).` : ""}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
