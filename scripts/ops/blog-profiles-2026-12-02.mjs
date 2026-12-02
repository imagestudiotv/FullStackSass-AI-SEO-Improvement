/**
 * Creates RepGet's three blog profiles (Daniel, 2026-12-02: automatic upvotes
 * and comments from "repget, Dumitru Culiuc and image studio profiles", all
 * run from ONE agency account - no extra emails):
 *
 *   RepGet           team     /images/blog-profiles/repget.webp           https://www.repget.com
 *   Dumitru Culiuc   team     /images/blog-profiles/dumitru-culiuc.webp   https://dumitruculiuc.com/
 *   Image Studio     partner  /images/blog-profiles/image-studio.webp     https://imagestudio.com/
 *
 * Each is owned by the account given with --owner=<email>, which must exist
 * (no account is ever created). A profile whose address name (slug) is
 * already taken is left exactly as it is and reported. Nothing else changes:
 * not the automatic engagement's switch (Admin -> Blog -> Blog profiles, OFF
 * until an administrator turns it on), no post, upvote or comment.
 *
 * Needs migration 0104 (blog_profiles). Run it after the release.
 *
 * A DRY RUN unless --apply: it only selects, and prints what it would create.
 * --apply also needs --confirm-host=<the database host it printed>, so it
 * cannot write to a database other than the one that was checked. One
 * transaction. Running it again after it applied creates nothing.
 *
 * Writes to the database in DIRECT_URL (from .env.local unless the shell sets
 * another); the host is printed first, never the user or password.
 *
 *   node scripts/ops/blog-profiles-2026-12-02.mjs --owner=<email>                                  dry run
 *   node scripts/ops/blog-profiles-2026-12-02.mjs --owner=<email> --apply --confirm-host=<host>     writes
 */
import nextEnv from "@next/env";
import postgres from "postgres";

const PROFILES = [
  { name: "RepGet", slug: "repget", role: "team", pictureUrl: "/images/blog-profiles/repget.webp", linkUrl: "https://www.repget.com", sortOrder: 10 },
  {
    name: "Dumitru Culiuc",
    slug: "dumitru-culiuc",
    role: "team",
    pictureUrl: "/images/blog-profiles/dumitru-culiuc.webp",
    linkUrl: "https://dumitruculiuc.com/",
    sortOrder: 20,
  },
  { name: "Image Studio", slug: "image-studio", role: "partner", pictureUrl: "/images/blog-profiles/image-studio.webp", linkUrl: "https://imagestudio.com/", sortOrder: 30 },
];

function refuse(message, code = 2) {
  console.error(`${message} Nothing was changed.`);
  process.exit(code);
}

const args = process.argv.slice(2);
const value = (name) => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const APPLY = args.includes("--apply");
const ownerEmail = (value("owner") ?? "").trim().toLowerCase();
const confirmHost = value("confirm-host");
const unknown = args.filter((arg) => arg !== "--apply" && !/^--(owner|confirm-host)=/.test(arg));
if (unknown.length > 0) refuse(`Unknown argument(s): ${unknown.join(" ")}.`);
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) refuse("Give the owner account's email: --owner=<email>.");

nextEnv.loadEnvConfig(process.cwd());
const { DIRECT_URL } = process.env;
if (!DIRECT_URL) refuse("DIRECT_URL is not set.", 1);

const target = new URL(DIRECT_URL);
console.log(`Database: ${target.hostname}${target.port ? `:${target.port}` : ""}${target.pathname}`);
console.log(`Owner:    ${ownerEmail}`);
console.log(`Mode:     ${APPLY ? "APPLY" : "dry run (add --apply --confirm-host=<host> to write)"}\n`);
if (APPLY && confirmHost !== target.hostname) refuse(`--apply needs --confirm-host=${target.hostname} (the host above).`);

const sql = postgres(DIRECT_URL, { connect_timeout: 30, max: 1 });

async function finish(code) {
  await sql.end();
  process.exit(code);
}

const [table] = await sql`select to_regclass('public.blog_profiles') as name`;
if (!table?.name) {
  console.error("The table blog_profiles does not exist: apply migration 0104 first. Nothing was changed.");
  await finish(1);
}

const owners = await sql`select id, email from "user" where lower(email) = ${ownerEmail}`;
if (owners.length !== 1) {
  console.error(`${owners.length === 0 ? "No account uses" : "More than one account uses"} ${ownerEmail}. Nothing was changed.`);
  await finish(1);
}
const owner = owners[0];

/** Each profile with what is there already under its slug. */
async function survey(executor) {
  const rows = await executor`
    select p.slug, p.name, p.role, p.active, u.email as owner_email
    from blog_profiles p join "user" u on u.id = p.owner_user_id
    where p.slug in ${executor(PROFILES.map((profile) => profile.slug))}
  `;
  return PROFILES.map((profile) => {
    const existing = rows.find((row) => row.slug === profile.slug);
    return {
      slug: profile.slug,
      name: profile.name,
      role: profile.role,
      link: profile.linkUrl,
      state: existing ? `exists (owner ${existing.owner_email}, ${existing.active ? "active" : "off"})` : "missing",
    };
  });
}

const before = await survey(sql);
console.table(before);
const [control] = await sql`select enabled from platform_controls where key = 'blog_team_engagement'`;
console.log(`Automatic engagement switch: ${control?.enabled ? "ON" : "off"} (not changed by this script; Admin -> Blog -> Blog profiles).`);

const pending = PROFILES.filter((profile) => before.find((row) => row.slug === profile.slug)?.state === "missing");
if (pending.length === 0) {
  console.log("\nEvery profile already exists. Nothing to do.");
  await finish(0);
}
if (!APPLY) {
  console.log(`\nDry run: nothing was changed. ${pending.length} profile(s) would be created.`);
  console.log(`To write: node scripts/ops/blog-profiles-2026-12-02.mjs --owner=${ownerEmail} --apply --confirm-host=${target.hostname}`);
  await finish(0);
}

try {
  await sql.begin(async (tx) => {
    for (const profile of pending) {
      // A slug taken since the survey is left alone (ON CONFLICT), and reported below.
      await tx`
        insert into blog_profiles (owner_user_id, name, slug, role, picture_url, link_url, sort_order, active)
        values (${owner.id}, ${profile.name}, ${profile.slug}, ${profile.role}, ${profile.pictureUrl}, ${profile.linkUrl}, ${profile.sortOrder}, true)
        on conflict (slug) do nothing
      `;
    }
  });
} catch (error) {
  console.error(`\nRolled back, nothing was changed: ${error instanceof Error ? error.message : error}`);
  await finish(1);
}

console.log("\nAfter:");
console.table(await survey(sql));
await finish(0);
