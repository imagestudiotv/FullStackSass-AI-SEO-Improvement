/**
 * Puts the current catalog (scripts/plan-catalog.mjs) on sale, and takes every
 * other plan off sale, in one transaction. docs/plan-catalog.md has the steps.
 *
 *   npm run plans:activate                     shows what would happen; writes nothing
 *   npm run plans:activate -- --apply          does it
 *   npm run plans:activate -- --apply --local  a local database with no Stripe prices
 *
 * Refuses if a row is missing, differs from the catalog, or has no Stripe
 * price: checkout refuses such a plan, so the site would advertise a price
 * nobody can pay. --local waives only the last check, and only for a database
 * on this machine.
 *
 * Subscribers are not touched: only is_active changes, so everyone keeps the
 * plan row they bought, with its limits and the price id Stripe bills them on.
 * It prints how many stay on each plan leaving sale, and - before the switch
 * and again after it - every live subscription (active, trialing, past_due) on
 * a row off sale, per provider, with its provider subscription id: the owner's
 * rule is that nobody stays on a removed plan's price, so each one is moved by
 * hand onto the new plan's OWN price (live test 2026-11-29: one was missed,
 * then moved in Stripe's dashboard onto an ad-hoc price RepGet did not know).
 * Read-only; ids only, no names or emails.
 *
 * Writes to the database in DIRECT_URL; the host is printed first.
 */
import nextEnv from "@next/env";
import postgres from "postgres";

import { CATALOG_VERSION, activationProblems, isBundleTier } from "./plan-catalog.mjs";

nextEnv.loadEnvConfig(process.cwd());

const { DIRECT_URL } = process.env;
if (!DIRECT_URL) {
  console.error("DIRECT_URL is not set.");
  process.exit(1);
}

const APPLY = process.argv.includes("--apply");
const LOCAL = process.argv.includes("--local");

const target = new URL(DIRECT_URL);
console.log(`Database: ${target.hostname}${target.port ? `:${target.port}` : ""}${target.pathname}`);
console.log(`Catalog:  ${CATALOG_VERSION}\n`);

if (LOCAL && !["localhost", "127.0.0.1", "[::1]"].includes(target.hostname)) {
  console.error("--local is only for a database on this machine. Nothing was changed.");
  process.exit(1);
}

const sql = postgres(DIRECT_URL, { connect_timeout: 30 });

const rows = await sql`select * from plans where catalog_version = ${CATALOG_VERSION}`;
const problems = activationProblems(rows, { requireStripe: !LOCAL });
if (problems.length > 0) {
  console.error("This catalog cannot go on sale yet. Nothing was changed.\n");
  for (const problem of problems) console.error(`  ${problem}`);
  await sql.end();
  process.exit(1);
}

// PayPal is optional per plan: without its id the plan step offers card only. A bundle has no free-articles plan.
const noPayPal = rows.filter((row) => !row.paypal_plan_id || (!isBundleTier(row.tier) && !row.paypal_trial_plan_id));
if (noPayPal.length > 0) {
  console.log(`NOTE: ${noPayPal.length} plan(s) have no PayPal plans yet, so they will be sold by card only (paypal:setup).\n`);
}

const leaving = await sql`
  select p.name, p.tier, p.interval, p.price_cents,
         count(s.id) filter (where s.status in ('active', 'trialing', 'past_due'))::int as live_subscriptions
  from plans p
  left join subscriptions s on s.plan_id = p.id
  where p.is_active = true and p.catalog_version <> ${CATALOG_VERSION}
  group by p.id
  order by p.sort_order, p.price_cents
`;
if (leaving.length > 0) {
  console.log("Leaving sale - anyone on these stays on them, unchanged:");
  console.table(leaving.map((r) => ({ ...r })));
}

/**
 * The live subscriptions on plan rows matching `rowsOffSale`, per provider,
 * with their provider ids. Read-only.
 */
async function reportLiveOnOldRows(heading, rowsOffSale) {
  const live = await sql`
    select s.provider,
           coalesce(s.stripe_subscription_id, s.paypal_subscription_id, '(no provider id) ' || s.id::text) as subscription_id,
           s.status, p.name as plan, p.interval, p.price_cents, p.catalog_version
    from subscriptions s
    join plans p on p.id = s.plan_id
    where s.status in ('active', 'trialing', 'past_due') and ${rowsOffSale}
    order by s.provider, p.sort_order, p.price_cents, s.created_at
  `;
  if (live.length === 0) {
    console.log(`${heading}: none.\n`);
    return;
  }
  const perProvider = {};
  for (const row of live) perProvider[row.provider] = (perProvider[row.provider] ?? 0) + 1;
  console.log(`${heading}: ${live.length} (${Object.entries(perProvider).map(([provider, n]) => `${provider} ${n}`).join(", ")})`);
  console.table(live.map((r) => ({ ...r })));
  console.log(
    "Each one still pays the old price. Move it onto the new plan's OWN price (Stripe: the price on the plan row,\n" +
      "never one made in the dashboard - an unknown price leaves RepGet on the old row; PayPal: a plan change).\n",
  );
}

await reportLiveOnOldRows(
  "Live subscriptions on rows leaving sale",
  sql`p.is_active = true and p.catalog_version <> ${CATALOG_VERSION}`,
);

if (!APPLY) {
  console.log("Dry run: nothing was changed. Add --apply to put this catalog on sale.");
  await sql.end();
  process.exit(0);
}

await sql.begin(async (tx) => {
  await tx`update plans set is_active = true, updated_at = now() where catalog_version = ${CATALOG_VERSION} and is_active = false`;
  await tx`update plans set is_active = false, updated_at = now() where catalog_version <> ${CATALOG_VERSION} and is_active = true`;
});

const onSale = await sql`
  select name, tier, interval, price_cents, article_limit, social_post_limit, monthly_credits, stripe_price_id
  from plans where is_active = true order by sort_order, price_cents
`;
console.log("On sale now:");
console.table(onSale.map((r) => ({ ...r })));
await reportLiveOnOldRows("Live subscriptions on rows no longer on sale", sql`p.is_active = false`);
await sql.end();
