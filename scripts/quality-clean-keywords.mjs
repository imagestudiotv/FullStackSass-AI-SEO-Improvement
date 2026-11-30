/**
 * One-off clean-up of one website's stored keywords (quality v2, REPORT.md
 * Step 2.4): keywords that name a place outside the website's market, and
 * near-duplicates that differ only in small words or a plural ("consultants
 * for marketing" / "consultants in marketing"). Uses the same rules as
 * research (lib/keywords/places.ts, lib/keywords/variants.ts loose mode).
 *
 *   node scripts/quality-clean-keywords.mjs <websiteId>                        shows what would happen; writes nothing
 *   node scripts/quality-clean-keywords.mjs <websiteId> --apply                does it, on a database on this machine only
 *   node scripts/quality-clean-keywords.mjs <websiteId> --apply --production   does it on any database: only after the owner's OK
 *   --backup-dir <dir>                                                         where the backup goes (default db-backups/, not committed)
 *
 * --apply writes every row it will delete to a JSON backup file first, then
 * deletes them in one transaction, and rolls back if any of them changed
 * since they were read.
 *
 * Never deleted: a keyword the customer typed, and one an article or a
 * planned topic targets. A duplicate group keeps one keyword - the
 * customer's, then a targeted one, then the most searched - exactly as
 * research folds them (lib/keywords/dedupe.ts).
 *
 * Off-topic keywords that only a model can see (a game, an awards show) are
 * not decided here: the next research run with the quality switch on checks
 * the stored keywords and removes them (inngest/functions/research-keywords.ts,
 * check-fit).
 *
 * Prints ids and keywords only: no names, emails or addresses. Reads the
 * database in DIRECT_URL; the host is printed first.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import nextEnv from "@next/env";
import postgres from "postgres";

import { placeOutsideMarket } from "../src/lib/keywords/places.ts";
import { mergeVariants, normalizeTerm } from "../src/lib/keywords/variants.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]", "::1"];

/** @typedef {(text: string, params?: unknown[]) => Promise<Record<string, any>[]>} Query */
/** @typedef {{ id: string, term: string, volume: number | null, source: string | null }} KeywordRow */
/** @typedef {{ website: { id: string, country: string | null, language: string | null }, keywords: KeywordRow[], targeted: string[] }} Loaded */

/** Whether a database host is this machine. */
export function isLocalHost(hostname) {
  return LOCAL_HOSTS.includes(hostname);
}

/**
 * The website, its keywords, and the terms an article or a planned topic targets.
 * @param {Query} query
 * @param {string} websiteId
 * @returns {Promise<Loaded | null>}
 */
export async function loadWebsite(query, websiteId) {
  const [website] = await query("select id, country, language from websites where id::text = $1", [websiteId]);
  if (!website) return null;
  const keywords = await query(
    "select id::text as id, term, volume, source from keywords where website_id::text = $1 order by term",
    [websiteId],
  );
  const targeted = await query(
    `select target_keyword as term from calendar_items where website_id::text = $1 and target_keyword is not null
     union select target_keyword from articles where website_id::text = $1 and target_keyword is not null`,
    [websiteId],
  );
  return /** @type {Loaded} */ ({ website, keywords, targeted: targeted.map((row) => row.term) });
}

/**
 * What the clean-up would remove, and why. Pure: no database.
 * @param {Loaded} input
 */
export function planCleanup({ website, keywords, targeted }) {
  const pinnedTerms = new Set(targeted.map((term) => normalizeTerm(term)));
  const isKept = (row) => row.source === "manual" || pinnedTerms.has(normalizeTerm(row.term));
  const market = { country: website.country, servesWidely: false };

  const offTopic = [];
  const keptOffTopic = [];
  const rest = [];
  for (const row of keywords) {
    const outside = placeOutsideMarket(row.term, market);
    if (!outside) rest.push(row);
    else if (isKept(row)) keptOffTopic.push({ id: row.id, term: row.term, reason: `names "${outside.place}" (${outside.countries.join("/")})` });
    else offTopic.push({ id: row.id, term: row.term, reason: `names "${outside.place}" (${outside.countries.join("/")})` });
  }

  const { mergedInto } = mergeVariants(
    rest.map((row) => ({ ...row, pinned: pinnedTerms.has(normalizeTerm(row.term)) })),
    { language: website.language },
  );
  const byTerm = new Map(rest.map((row) => [row.term, row]));
  const groups = new Map();
  for (const [loser, winner] of mergedInto) {
    const group = groups.get(winner) ?? { keep: { id: byTerm.get(winner).id, term: winner }, merge: [], kept: [] };
    const row = byTerm.get(loser);
    (isKept(row) ? group.kept : group.merge).push({ id: row.id, term: row.term });
    groups.set(winner, group);
  }
  const duplicates = [...groups.values()].sort((a, b) => a.keep.term.localeCompare(b.keep.term));
  const remove = [...offTopic.map((row) => row.id), ...duplicates.flatMap((group) => group.merge.map((row) => row.id))];
  return { offTopic, keptOffTopic, duplicates, remove };
}

/**
 * Writes the rows to delete to a JSON file, then deletes them in one
 * transaction. Rolls back when a row is gone or its term changed since the
 * plan was made.
 * @param {{ begin: (fn: (tx: Query) => Promise<unknown>) => Promise<unknown>, query: Query, websiteId: string, plan: ReturnType<typeof planCleanup>, backupDir: string, databaseHost: string }} options
 */
export async function applyCleanup({ begin, query, websiteId, plan, backupDir, databaseHost }) {
  if (plan.remove.length === 0) return { backupFile: null, deleted: 0 };
  const rows = await query("select * from keywords where website_id::text = $1 and id::text = any($2::text[]) order by term", [websiteId, plan.remove]);
  mkdirSync(backupDir, { recursive: true });
  const backupFile = path.join(backupDir, `quality-clean-keywords-${websiteId}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  writeFileSync(backupFile, JSON.stringify({ websiteId, databaseHost, takenAt: new Date().toISOString(), plan, rows }, null, 2));

  const expected = new Map([...plan.offTopic, ...plan.duplicates.flatMap((group) => group.merge)].map((row) => [row.id, row.term]));
  let deleted = 0;
  await begin(async (tx) => {
    const current = await tx("select id::text as id, term from keywords where website_id::text = $1 and id::text = any($2::text[]) for update", [websiteId, plan.remove]);
    const changed = current.length !== plan.remove.length || current.some((row) => expected.get(row.id) !== row.term);
    if (changed) throw new Error("Keywords changed since they were read (a research run?). Nothing was deleted; run it again.");
    const gone = await tx("delete from keywords where website_id::text = $1 and id::text = any($2::text[]) returning id", [websiteId, plan.remove]);
    if (gone.length !== plan.remove.length) throw new Error(`Expected to delete ${plan.remove.length} keywords, the database deleted ${gone.length}. Rolled back.`);
    deleted = gone.length;
  });
  return { backupFile, deleted };
}

function printPlan(plan, total) {
  console.log(`Keywords: ${total}`);
  console.log(`Outside the market: ${plan.offTopic.length} to remove${plan.keptOffTopic.length ? `, ${plan.keptOffTopic.length} kept (typed by the customer or targeted)` : ""}`);
  for (const row of plan.offTopic) console.log(`  - ${row.id}  ${row.term}  [${row.reason}]`);
  for (const row of plan.keptOffTopic) console.log(`  = ${row.id}  ${row.term}  [${row.reason}; kept]`);
  const merged = plan.duplicates.reduce((sum, group) => sum + group.merge.length, 0);
  console.log(`\nNear-duplicate groups: ${plan.duplicates.length} (${merged} keywords to merge away)`);
  for (const group of plan.duplicates) {
    console.log(`  + ${group.keep.id}  ${group.keep.term}`);
    for (const row of group.merge) console.log(`      - ${row.id}  ${row.term}`);
    for (const row of group.kept) console.log(`      = ${row.id}  ${row.term}  [typed by the customer or targeted; kept]`);
  }
  console.log(`\nTo delete: ${plan.remove.length}`);
}

function argValue(args, flag) {
  const at = args.indexOf(flag);
  return at >= 0 ? args[at + 1] : undefined;
}

async function main() {
  const args = process.argv.slice(2);
  const websiteId = args.find((arg) => UUID.test(arg));
  const APPLY = args.includes("--apply");
  const PRODUCTION = args.includes("--production");
  const backupDir = argValue(args, "--backup-dir") ?? "db-backups";
  if (!websiteId) {
    console.error("Usage: node scripts/quality-clean-keywords.mjs <websiteId> [--apply [--production]] [--backup-dir <dir>]");
    process.exit(1);
  }

  nextEnv.loadEnvConfig(process.cwd());
  const { DIRECT_URL } = process.env;
  if (!DIRECT_URL) {
    console.error("DIRECT_URL is not set.");
    process.exit(1);
  }
  const target = new URL(DIRECT_URL);
  console.log(`Database: ${target.hostname}${target.port ? `:${target.port}` : ""}${target.pathname}`);
  console.log(`Website:  ${websiteId}`);
  console.log(`Mode:     ${APPLY ? "APPLY" : "dry run (nothing is written)"}\n`);

  if (APPLY && !isLocalHost(target.hostname) && !PRODUCTION) {
    console.error("--apply on a database that is not on this machine needs --production as well, and the owner's OK. Nothing was changed.");
    process.exit(1);
  }

  const sql = postgres(DIRECT_URL, { connect_timeout: 30, max: 1 });
  try {
    /** @type {Query} */
    const query = (text, params = []) => sql.unsafe(text, params);
    const loaded = await loadWebsite(query, websiteId);
    if (!loaded) {
      console.error("No website with that id. Nothing was changed.");
      process.exitCode = 1;
      return;
    }
    console.log(`Market:   ${loaded.website.country ?? "unknown"} / ${loaded.website.language ?? "unknown"}\n`);
    if (!loaded.website.country) console.log("NOTE: no country on the profile, so no keyword is outside the market here.\n");
    const plan = planCleanup(loaded);
    printPlan(plan, loaded.keywords.length);
    if (!APPLY) {
      console.log("\nDry run: nothing was changed. Add --apply to delete these (a backup file is written first).");
      return;
    }
    const begin = (fn) => sql.begin((tx) => fn((text, params = []) => tx.unsafe(text, params)));
    const result = await applyCleanup({ begin, query, websiteId, plan, backupDir, databaseHost: target.hostname });
    if (result.backupFile) console.log(`\nBackup:  ${result.backupFile}`);
    console.log(`Deleted: ${result.deleted} keywords.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
