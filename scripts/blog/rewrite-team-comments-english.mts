/**
 * Rewrites RepGet's own blog comments (the blog profiles' comments,
 * blog_comments.profile_id set) that are not in English into English (live
 * test, 15 Dec: /blog/rank-in-google-ai-overviews showed "Image Studio
 * (Partner)" and "Dumitru (RepGet Founder)" in Spanish and "RepGet team" in
 * French, /blog/seo-cost-small-business in Romanian and German, on every
 * language version - the discussion is shared, and the team writes in
 * English). New comments are English since the 12 Dec fix, and must now pass
 * an English check before they are posted (lib/blog/team-engagement.ts); this
 * is for the ones written before.
 *
 *   npx tsx scripts/blog/rewrite-team-comments-english.mts --list
 *       Lists the candidates and the estimated cost. Reads only; calls no AI.
 *   npx tsx scripts/blog/rewrite-team-comments-english.mts
 *       DRY RUN (the default): asks Claude for each candidate's language and
 *       its English text, prints a before/after table, writes nothing. Costs
 *       the estimate printed first (well under $1 for 50 comments).
 *   npx tsx scripts/blog/rewrite-team-comments-english.mts --apply --confirm-host=<host>
 *       The same, then writes the English text. --confirm-host must be the
 *       database host the script printed, so it cannot write to another one.
 *
 * Options: --limit N (at most 50, the default and the cap), --slug <post slug>
 * (comments on that post's discussion only).
 *
 * How a comment is chosen: a cheap word count says it does not look English
 * (lib/blog/comment-language.ts), then the model confirms the language before
 * anything is rewritten - a comment the model calls English is left alone.
 * Only the text changes: the author, the profile, the post and the dates stay
 * (created_at and updated_at are not touched, so it keeps its place and its
 * "2 days ago"). A comment edited, removed or deleted while the script ran is
 * not written. Each rewrite is checked like a new team comment (40 to 600
 * characters, no addresses, English) before it is written.
 *
 * Reads DATABASE_URL and ANTHROPIC_API_KEY from the environment / .env files
 * (@next/env), like scripts/backfill-blog-tldr.mjs. Claude Opus 5.5 at low
 * effort (the model every Claude call uses since 2026-12-01). Back up
 * blog_comments before --apply on production; the before/after table printed
 * by the dry run is the record of what changes.
 */
import Anthropic from "@anthropic-ai/sdk";
import nextEnv from "@next/env";
import postgres from "postgres";

import {
  estimateCost,
  MAX_COMMENTS,
  REWRITE_INSTRUCTIONS,
  REWRITE_MODEL,
  REWRITE_PRICE,
  REWRITE_SCHEMA,
  rewriteRequest,
  selectCandidates,
  verdictFor,
  type TeamCommentRow,
} from "../../src/lib/blog/team-comment-rewrite";

nextEnv.loadEnvConfig(process.cwd());

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const option = (name: string): string | undefined => {
  const inline = args.find((arg) => arg.startsWith(`--${name}=`));
  if (inline) return inline.slice(name.length + 3);
  const index = args.indexOf(`--${name}`);
  const value = index >= 0 ? args[index + 1] : undefined;
  return value && !value.startsWith("--") ? value : undefined;
};

const APPLY = flag("apply");
const LIST = flag("list");
const SLUG = option("slug") ?? null;
const LIMIT = option("limit") === undefined ? MAX_COMMENTS : Number(option("limit"));
const CONFIRM_HOST = option("confirm-host");

function stop(message: string): never {
  console.error(`${message} Nothing was changed.`);
  process.exit(2);
}

if (!Number.isInteger(LIMIT) || LIMIT < 1) stop("--limit must be a whole number above 0.");
if (LIMIT > MAX_COMMENTS) stop(`--limit is capped at ${MAX_COMMENTS}.`);
if (APPLY && LIST) stop("--list and --apply do not go together.");
if (!process.env.DATABASE_URL) stop("DATABASE_URL is not set.");

const host = (() => {
  try {
    return new URL(process.env.DATABASE_URL!).host;
  } catch {
    return "(unreadable address)";
  }
})();
console.log(`database: ${host}`);
if (APPLY && CONFIRM_HOST !== host) stop(`--apply needs --confirm-host=${host} (the host printed above).`);
console.log(
  APPLY ? "mode: APPLY (calls Claude, then writes)" : LIST ? "mode: list (reads only, calls no AI)" : "mode: dry run (calls Claude, writes nothing)",
);
console.log("");

const sql = postgres(process.env.DATABASE_URL!, { prepare: false, max: 1 });

type Row = TeamCommentRow & { profileSlug: string };

const rows = await sql<Row[]>`
  select c.id, c.body, c.created_at as "createdAt", p.slug as "postSlug", p.locale as "postLocale",
         bp.name as "profileName", bp.slug as "profileSlug"
  from blog_comments c
  join blog_posts p on p.id = c.post_id
  join blog_profiles bp on bp.id = c.profile_id
  where c.profile_id is not null
    and c.removed_at is null
    and c.deleted_at is null
    ${SLUG ? sql`and c.discussion_id in (select discussion_id from blog_posts where slug = ${SLUG})` : sql``}
  order by c.created_at, c.id
`;

const candidates = selectCandidates(rows, LIMIT);
const estimate = estimateCost(candidates);
console.log(`${rows.length} team comment(s) shown${SLUG ? ` on "${SLUG}"` : ""}; ${candidates.length} do not look English${candidates.length === LIMIT ? ` (capped at ${LIMIT})` : ""}.`);
for (const row of candidates) {
  console.log(`  ${row.id.slice(0, 8)}  ${new Date(row.createdAt).toISOString().slice(0, 10)}  ${row.profileName.padEnd(16)}  ${row.postLocale}/${row.postSlug}`);
}
console.log(
  `\nestimated cost: about $${estimate.usd.toFixed(2)} (${estimate.calls} call(s), ~${estimate.inputTokens.toLocaleString("en-US")} input + ~${estimate.outputTokens.toLocaleString("en-US")} output tokens on ${REWRITE_MODEL})`,
);

if (LIST || candidates.length === 0) {
  if (LIST) console.log("\nList only: nothing asked, nothing written. Run without --list for the before/after table.");
  await sql.end();
  process.exit(0);
}

if (!process.env.ANTHROPIC_API_KEY) {
  await sql.end();
  stop("ANTHROPIC_API_KEY is not set.");
}
const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

async function ask(body: string): Promise<{ answer: unknown; cost: number }> {
  const message = await anthropic.messages
    .stream({
      model: REWRITE_MODEL,
      max_tokens: 8_000,
      system: REWRITE_INSTRUCTIONS,
      output_config: { effort: "low", format: { type: "json_schema", schema: REWRITE_SCHEMA as unknown as Record<string, unknown> } },
      messages: [{ role: "user", content: rewriteRequest(body) }],
    })
    .finalMessage();
  const cost = (message.usage.input_tokens * REWRITE_PRICE.input + message.usage.output_tokens * REWRITE_PRICE.output) / 1_000_000;
  if (message.stop_reason !== "end_turn") throw Object.assign(new Error(`stopped: ${message.stop_reason}`), { cost });
  const text = message.content
    .filter((block): block is Anthropic.TextBlock => block.type === "text")
    .map((block) => block.text)
    .join("");
  try {
    return { answer: JSON.parse(text), cost };
  } catch {
    throw Object.assign(new Error("the answer was not JSON"), { cost });
  }
}

let spent = 0;
let written = 0;
let planned = 0;
const line = "-".repeat(100);
console.log(`\n${line}`);
for (const row of candidates) {
  const head = `${row.id}  ${new Date(row.createdAt).toISOString().slice(0, 10)}  ${row.profileName} (${row.profileSlug})  ${row.postLocale}/${row.postSlug}`;
  try {
    const { answer, cost } = await ask(row.body);
    spent += cost;
    const verdict = verdictFor(row.body, answer);
    console.log(head);
    console.log(`  language: ${verdict.language}   ($${cost.toFixed(3)})`);
    console.log(`  BEFORE: ${row.body}`);
    if (verdict.action === "skip") {
      console.log(`  KEPT:   ${verdict.reason}`);
    } else {
      planned += 1;
      console.log(`  AFTER:  ${verdict.english}`);
      if (APPLY) {
        // Only if nobody changed, removed or deleted it meanwhile; the dates stay as they are.
        const updated = await sql`
          update blog_comments set body = ${verdict.english}
          where id = ${row.id} and body = ${row.body} and removed_at is null and deleted_at is null
          returning id`;
        if (updated.length > 0) written += 1;
        console.log(updated.length > 0 ? "  WROTE" : "  NOT WRITTEN: the comment changed meanwhile");
      }
    }
  } catch (error) {
    const failure = error as Error & { cost?: number };
    spent += failure.cost ?? 0;
    console.log(head);
    console.log(`  BEFORE: ${row.body}`);
    console.log(`  FAILED: ${failure.message}`);
  }
  console.log(line);
}

console.log(
  APPLY
    ? `\n${written} of ${planned} rewrite(s) written, $${spent.toFixed(2)} spent.`
    : `\nDry run: ${planned} comment(s) would be rewritten, $${spent.toFixed(2)} spent, nothing written. Add --apply --confirm-host=${host} to write.`,
);
await sql.end();
