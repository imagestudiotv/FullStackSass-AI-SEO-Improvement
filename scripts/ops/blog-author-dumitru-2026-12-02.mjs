/**
 * Signs RepGet's published blog posts with Dumitru Culiuc's name (Daniel,
 * 2026-12-02: a real person as the blog's author, for Google News;
 * review-reports/2026-12-02/dec2-ticket/google-news.md). New autopilot posts
 * already take the author from Admin -> Blog -> Autopilot (Dumitru Culiuc by
 * default); this changes the posts written before.
 *
 * ONLY blog_posts.author, and only on PUBLISHED posts whose author is exactly
 * "RepGet team" (any letter case, spaces trimmed), in every language. Drafts,
 * posts by anyone else, the dates (published, updated), addresses, bodies and
 * everything else are not touched. Their bylines then link to
 * /blog/author/dumitru-culiuc in their language, and their structured data
 * names him as a Person (src/lib/blog/authors.ts).
 *
 * A DRY RUN unless --apply: it only selects, and prints how many posts would
 * change, per language and per category. --apply also needs
 * --confirm-host=<the database host it printed> and --backup=<a new file>:
 * every changed post's id, language, slug and old author is written there
 * BEFORE anything changes. One transaction, with an admin_audit_log row: a
 * failure at any point, the backup included, changes nothing. Running it again
 * after it applied changes nothing more.
 *
 * To undo: set author = 'RepGet team' on the ids in the backup file.
 *
 * Writes to the database in DIRECT_URL (from .env.local unless the shell sets
 * another); the host is printed first, never the user or password.
 *
 *   node scripts/ops/blog-author-dumitru-2026-12-02.mjs                                                       dry run
 *   node scripts/ops/blog-author-dumitru-2026-12-02.mjs --apply --confirm-host=<host> --backup=<file.json>    writes
 */
import { existsSync } from "node:fs";
import { open } from "node:fs/promises";

import nextEnv from "@next/env";
import postgres from "postgres";

const FROM = "RepGet team";
const TO = "Dumitru Culiuc";
const NOTE = "Dumitru Culiuc as the blog's named author (Daniel, 2026-12-02)";

function refuse(message, code = 2) {
  console.error(`${message} Nothing was changed.`);
  process.exit(code);
}

const args = process.argv.slice(2);
const value = (name) => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const APPLY = args.includes("--apply");
const backupPath = value("backup");
const confirmHost = value("confirm-host");
const unknown = args.filter((arg) => arg !== "--apply" && !/^--(backup|confirm-host)=/.test(arg));
if (unknown.length > 0) refuse(`Unknown argument(s): ${unknown.join(" ")}.`);

nextEnv.loadEnvConfig(process.cwd());
const { DIRECT_URL } = process.env;
if (!DIRECT_URL) refuse("DIRECT_URL is not set.", 1);

const target = new URL(DIRECT_URL);
console.log(`Database: ${target.hostname}${target.port ? `:${target.port}` : ""}${target.pathname}`);
console.log(`Change:   author "${FROM}" -> "${TO}" on published blog posts`);
console.log(`Mode:     ${APPLY ? "APPLY" : "dry run (add --apply --confirm-host=<host> --backup=<file> to write)"}\n`);

if (APPLY && confirmHost !== target.hostname) refuse(`--apply needs --confirm-host=${target.hostname} (the host above).`);
if (APPLY && !backupPath) refuse("--apply needs --backup=<a new file> for the posts it changes.");
if (APPLY && existsSync(backupPath)) refuse(`The backup file already exists: ${backupPath}.`);

const sql = postgres(DIRECT_URL, { connect_timeout: 30, max: 1 });

/** The posts in scope, locked when `lock` (inside the transaction). */
const inScope = (executor, lock = false) => executor`
  select id, locale, slug, category, author
  from blog_posts
  where status = 'published' and lower(trim(author)) = ${FROM.toLowerCase()}
    -- Customer stories stay as they are: they tell a customer's story, not Dumitru's.
    and business_slug is null
    and not exists (
      select 1 from blog_categories c
      where (c.slug = 'customer-stories' or lower(c.name) = 'customer stories')
        and lower(trim(blog_posts.category)) = lower(c.name)
    )
  order by locale, published_at, id
  ${lock ? executor`for update` : executor``}
`;

function report(rows, heading) {
  console.log(`${heading}: ${rows.length} published post${rows.length === 1 ? "" : "s"} signed "${FROM}".`);
  if (rows.length === 0) return;
  const count = (key) => Object.entries(rows.reduce((all, row) => ({ ...all, [row[key]]: (all[row[key]] ?? 0) + 1 }), {})).map(([name, posts]) => ({ [key]: name, posts }));
  console.table(count("locale"));
  console.table(count("category"));
}

let exitCode = 0;
let committed = false;
try {
  const rows = await inScope(sql);
  report(rows, "Now");

  if (!APPLY) {
    console.log("\nDry run: nothing was changed.");
  } else if (rows.length === 0) {
    console.log("\nNothing to change.");
  } else {
    const changed = await sql.begin(async (tx) => {
      const locked = await inScope(tx, true);
      // "wx": never over an existing file. Flushed to disk before the first update.
      const file = await open(backupPath, "wx");
      try {
        await file.writeFile(JSON.stringify({ from: FROM, to: TO, at: new Date().toISOString(), posts: locked.map(({ id, locale, slug, author }) => ({ id, locale, slug, author })) }, null, 1));
        await file.sync();
      } finally {
        await file.close();
      }
      console.log(`Backup written: ${backupPath} (${locked.length} posts)`);
      const ids = locked.map((row) => row.id);
      const updated = await tx`update blog_posts set author = ${TO} where id in ${tx(ids)} and status = 'published' and lower(trim(author)) = ${FROM.toLowerCase()} returning id`;
      if (updated.length !== ids.length) throw new Error(`expected ${ids.length} posts, updated ${updated.length}`);
      await tx`
        insert into admin_audit_log (actor_email, action, target_type, summary, detail)
        values ('ops script (blog-author-dumitru-2026-12-02)', 'blog.author_changed', 'blog_post',
                ${`Signed ${updated.length} published posts "${TO}" instead of "${FROM}"`},
                ${sql.json({ from: FROM, to: TO, posts: updated.length, note: NOTE })})
      `;
      return updated.length;
    });
    committed = true;
    console.log(`\nChanged ${changed} posts to "${TO}".`);
    report(await inScope(sql), "After");
  }
} catch (error) {
  console.error(`\nFailed, ${committed ? "but the change above is done" : "nothing was changed"}: ${error instanceof Error ? error.message : error}`);
  exitCode = 1;
} finally {
  await sql.end();
}
process.exit(exitCode);
