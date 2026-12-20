/**
 * Creates PayPal products and plans from the seeded plans, then writes each
 * plan id back to plans.paypal_plan_id - and, for each, the same plan with
 * the free trial first to plans.paypal_trial_plan_id (2026-10-22; TRIAL_DAYS
 * since 2026-11-13; the bodies are in scripts/paypal-plans.mjs). A database
 * that has its plans already gets only the missing trial plans: no
 * --switch-mode. A stored 30-day trial plan (the free articles) is left
 * alone here, with a warning: scripts/paypal-trial-3day.mjs replaces it.
 *
 * RUN THIS AFTER `npm run db:seed`, once PAYPAL_CLIENT_ID and
 * PAYPAL_CLIENT_SECRET are set. Mirrors scripts/stripe-setup.mjs: it covers the
 * current catalog (scripts/plan-catalog.mjs), before that catalog goes on sale.
 *
 * Idempotent and safe to re-run:
 *  - Products are matched by name, so a re-run reuses them.
 *  - A plan whose stored id still resolves at PayPal is left alone.
 *
 * PayPal plan prices are NOT immutable (this used to say they were). PayPal's
 * update-pricing-schemes changes a plan's price for its EXISTING subscribers
 * too (payments within 10 days of the change excepted). RepGet's rule is that
 * existing subscribers keep their price (docs/plan-catalog.md), so a new price
 * is a new catalog row and a new PayPal plan, made here. Repricing a plan in
 * place is a separate, deliberate step: scripts/paypal-pricing.mjs, dry run
 * by default, one plan at a time.
 *
 * Every id this stores is also kept in paypal_plan_versions with its mode, and
 * an id it replaces is marked retired there, never forgotten (review P3): the
 * subscribers still on it keep sending events for it.
 *
 * A SANDBOX run refuses a database that is not on this machine unless
 * --remote-database is given: sandbox plan ids in production break every
 * live PayPal checkout.
 *
 * Runs against sandbox unless PAYPAL_ENV=live (exactly "live" or "sandbox";
 * anything else stops it). Live also needs --live.
 *
 * --dry-run READS ONLY: it looks at PayPal and the database and prints every
 * product and plan it WOULD create. Run it first, always.
 *
 * IT WRITES TO THE DATABASE IN DIRECT_URL - from .env.local, which is
 * PRODUCTION, unless the shell sets another. The host is printed first.
 * plans.paypal_plan_id holds ONE mode's ids, so a stored id this mode cannot
 * find most likely belongs to the other mode: the script then stops before
 * writing anything, unless --switch-mode says that switching this
 * database's PayPal mode is the intention. Run with sandbox credentials
 * against production, it used to overwrite the live plan ids with sandbox
 * ones and break every PayPal checkout.
 *
 *   npm run paypal:setup                                  (sandbox)
 *   npm run paypal:setup -- --live --dry-run              (live, changes nothing)
 *   npm run paypal:setup -- --live                        (live)
 *   npm run paypal:setup -- --live --switch-mode          (sandbox ids -> live)
 */
import nextEnv from "@next/env";
import postgres from "postgres";

import { CATALOG_VERSION, isBundleTier } from "./plan-catalog.mjs";
import { freeTrialDays, planBody, TRIAL_DAYS } from "./paypal-plans.mjs";
import { readOnlySql } from "./dry-run.mjs";

nextEnv.loadEnvConfig(process.cwd());

const { PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, DIRECT_URL } = process.env;
const ENV = process.env.PAYPAL_ENV || "sandbox";
if (ENV !== "live" && ENV !== "sandbox") {
  console.error(`PAYPAL_ENV is "${ENV}"; it must be "live" or "sandbox".`);
  process.exit(1);
}
const LIVE = ENV === "live";
// A misspelt flag must not turn a dry run into a real one.
const unknown = process.argv.slice(2).filter((arg) => !["--live", "--dry-run", "--switch-mode", "--remote-database"].includes(arg));
if (unknown.length > 0) {
  console.error(`Unknown argument(s): ${unknown.join(" ")}. Nothing was changed.`);
  process.exit(2);
}
const DRY = process.argv.includes("--dry-run");
const SWITCH_MODE = process.argv.includes("--switch-mode");
const BASE = LIVE
  ? "https://api-m.paypal.com"
  : "https://api-m.sandbox.paypal.com";

if (!PAYPAL_CLIENT_ID || !PAYPAL_CLIENT_SECRET) {
  console.error(
    "PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET are not set. Add them to .env.local and re-run.",
  );
  process.exit(1);
}
if (!DIRECT_URL) {
  console.error("DIRECT_URL is not set.");
  process.exit(1);
}
if (LIVE && !process.argv.includes("--live")) {
  console.error(
    "Refusing to run against LIVE PayPal without --live.\n" +
      "Use PAYPAL_ENV=sandbox while building.",
  );
  process.exit(1);
}

/** Where the plan ids will be written: host, port and database name - never the user or password. */
function databaseTarget(url) {
  try {
    const parsed = new URL(url);
    return `${parsed.hostname}${parsed.port ? `:${parsed.port}` : ""}${parsed.pathname || ""}`;
  } catch {
    return "(DIRECT_URL could not be read as a URL)";
  }
}

console.log(`Mode: ${LIVE ? "LIVE" : "SANDBOX"}${DRY ? ", DRY RUN: nothing is created or changed" : ""}`);
console.log(`Database: ${databaseTarget(DIRECT_URL)}  <- plan ids are written HERE\n`);

/** Whether DIRECT_URL is a database on this machine. */
function isLocalDatabase(url) {
  try {
    return ["localhost", "127.0.0.1", "::1", "[::1]"].includes(new URL(url).hostname);
  } catch {
    return false;
  }
}
if (!LIVE && !isLocalDatabase(DIRECT_URL) && !process.argv.includes("--remote-database")) {
  console.error(
    "Refusing to write SANDBOX plan ids to a database that is not on this machine.\n" +
      "If this really is a sandbox/staging database, re-run with --remote-database.",
  );
  process.exit(1);
}

async function token() {
  const response = await fetch(`${BASE}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      authorization:
        "Basic " +
        Buffer.from(`${PAYPAL_CLIENT_ID}:${PAYPAL_CLIENT_SECRET}`).toString(
          "base64",
        ),
      "content-type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) {
    console.error("PayPal rejected the credentials:", data.error_description ?? data.error);
    process.exit(1);
  }
  return data.access_token;
}

const ACCESS = await token();

let wouldMake = 0;
async function api(path, init = {}) {
  // Every write to PayPal is a POST, PATCH or PUT through here.
  if (DRY && init.method && init.method !== "GET") {
    wouldMake += 1;
    return { id: `(dry-run-${wouldMake})` };
  }
  const response = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      ...init.headers,
      authorization: `Bearer ${ACCESS}`,
      "content-type": "application/json",
    },
  });
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    // A gateway's HTML error page: reported by status below.
  }
  if (!response.ok) {
    const error = new Error(body?.message ?? `PayPal returned ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return body;
}

const sqlClient = postgres(DIRECT_URL, { connect_timeout: 30 });
const sql = DRY ? readOnlySql(sqlClient) : sqlClient;

/** The offer plans' columns (migration 0088); before that migration only the first two kinds are made. */
const [{ count: offerColumns }] = await sql`
  select count(*)::int as count from information_schema.columns
  where table_schema = 'public' and table_name = 'plans' and column_name in ('paypal_offer_plan_id', 'paypal_trial_offer_plan_id')`;
const HAS_OFFER_COLUMNS = offerColumns === 2;
if (!HAS_OFFER_COLUMNS) console.warn("plans.paypal_offer_plan_id does not exist yet (migration pending): the offer plans are NOT made on this run.\n");

const rows = await sql`
  select id, name, tier, interval, currency, price_cents, paypal_plan_id, paypal_trial_plan_id${HAS_OFFER_COLUMNS ? sql`, paypal_offer_plan_id, paypal_trial_offer_plan_id` : sql``}
  from plans where catalog_version = ${CATALOG_VERSION} order by sort_order, price_cents
`;

/*
  PayPal plans per RepGet plan (scripts/paypal-plans.mjs): the plan itself,
  the same plan with the free trial first (2026-10-22), and both again
  with an intro cycle (review P5) - those two only once their columns exist
  (migration 0088). The intro cycle is for a first-payment discount, the
  win-back one now; the REPGET launch price (2026-11-11, every payment) is
  set on the plan itself per subscription (lib/paypal/actions.ts).
*/
const KINDS = [
  { key: "regular", column: "paypal_plan_id", label: "plan", trial: false, offer: false },
  { key: "trial", column: "paypal_trial_plan_id", label: "trial plan", trial: true, offer: false },
  ...(HAS_OFFER_COLUMNS
    ? [
        { key: "offer", column: "paypal_offer_plan_id", label: "offer plan", trial: false, offer: true },
        { key: "trial_offer", column: "paypal_trial_offer_plan_id", label: "trial offer plan", trial: true, offer: true },
      ]
    : []),
];

/*
  A bundle (Grow + Visibility, plan-catalog.mjs BUNDLES) is bought outright:
  no free trial and no discount, so only its plan itself is made.

  The REPGET launch price, monthly and yearly (2026-11-11: EUR 59 / 89 / 209,
  590 / 890 / 2,090), needs no PayPal plan of its own: each checkout prices
  the plan's regular cycle on its own subscription (lib/paypal/actions.ts).
*/
const kindsFor = (plan) => (isBundleTier(plan.tier) ? KINDS.filter((kind) => kind.key === "regular") : KINDS);

if (rows.length === 0) {
  console.error("This catalog has no plans. Run `npm run db:seed` first.");
  await sql.end();
  process.exit(1);
}

/*
  Every stored id is looked up BEFORE anything is written. Not found in this
  mode most likely means it belongs to the other one; without --switch-mode
  the script stops here, so a run with the wrong credentials changes nothing.
  Any other failure stops it too: an outage is not a reason to replace ids.
*/
const storedState = new Map();
/** What a PayPal plan charges in its regular cycle, in cents. */
const regularPriceCents = (plan) =>
  Math.round(Number(plan.billing_cycles?.find((cycle) => cycle.tenure_type === "REGULAR")?.pricing_scheme?.fixed_price?.value) * 100);
const otherMode = [];
/** Stored trial plans whose free days are not TRIAL_DAYS: the 30-day free-articles plans. */
const oldTrials = [];
for (const plan of rows) {
  for (const kind of kindsFor(plan)) {
    const storedId = plan[kind.column];
    if (!storedId) continue;
    try {
      const existing = await api(`/v1/billing/plans/${storedId}`);
      /*
        A bundle's price can change on its row (EUR 99 to 129, 2026-11-24). A
        PayPal plan still at the old price is replaced, or PayPal would go on
        charging it. Its subscribers stay on it: the id is kept in history.
      */
      const repriced = isBundleTier(plan.tier) && existing.status === "ACTIVE" && regularPriceCents(existing) !== plan.price_cents;
      storedState.set(`${plan.id}:${kind.key}`, repriced ? "repriced" : existing.status === "ACTIVE" ? "active" : "inactive");
      if (kind.trial && freeTrialDays(existing) !== TRIAL_DAYS) {
        oldTrials.push(`${plan.name} (${kind.label}): ${storedId}, ${freeTrialDays(existing) ?? "?"} free days`);
      }
    } catch (error) {
      if (error.status === 404 || SWITCH_MODE) {
        storedState.set(`${plan.id}:${kind.key}`, "missing");
        otherMode.push({ name: `${plan.name} (${kind.label})`, id: storedId });
      } else {
        console.error(`Could not look up ${plan.name}'s PayPal ${kind.label} ${storedId}: ${error.message}`);
        console.error("Nothing was changed. Try again later.");
        await sql.end();
        process.exit(1);
      }
    }
  }
}
if (otherMode.length > 0 && !SWITCH_MODE) {
  console.error(
    `${otherMode.length} stored PayPal plan id(s) do not exist in ${LIVE ? "LIVE" : "SANDBOX"} PayPal:`,
  );
  for (const stored of otherMode) console.error(`  ${stored.name}: ${stored.id}`);
  console.error(
    `\nThey most likely belong to the other PayPal mode. Replacing them would switch the database above\n` +
      `to ${LIVE ? "LIVE" : "SANDBOX"} PayPal and break checkout for the other mode. Nothing was changed.\n` +
      "Check PAYPAL_ENV and the credentials. If switching modes IS the intention, re-run with --switch-mode.",
  );
  await sql.end();
  process.exit(1);
}

/** One product per tier; monthly and annual are plans under it. */
const existingProducts = (await api("/v1/catalogs/products?page_size=100")).products ?? [];
const productByTier = new Map();

async function productFor(tier, displayName) {
  if (productByTier.has(tier)) return productByTier.get(tier);

  const name = displayName.replace(/ \(Annual\)$/, "");
  let product = existingProducts.find((p) => p.name === name);

  if (product) {
    console.log(`  product exists: ${product.id}`);
  } else {
    product = await api("/v1/catalogs/products", {
      method: "POST",
      body: JSON.stringify({
        name,
        description: `${name} plan for AI SEO Platform`,
        type: "SERVICE",
        category: "SOFTWARE",
      }),
    });
    console.log(`  product created: ${product.id}`);
  }

  productByTier.set(tier, product);
  return product;
}

/*
  The history (paypal_plan_versions, review P3). An id that resolves in this
  mode is recorded with it; a replaced one is retired, never deleted. Older
  databases without the table carry on as before, with a warning.
*/
const [{ exists: hasHistory }] = await sql`select to_regclass('public.paypal_plan_versions') is not null as exists`;
if (!hasHistory) console.warn("paypal_plan_versions does not exist yet (migration pending): plan id history is NOT kept on this run.\n");

async function remember(plan, kind, paypalPlanId) {
  if (!hasHistory) return;
  await sql`
    insert into paypal_plan_versions (plan_id, environment, kind, paypal_plan_id, price_cents, currency)
    values (${plan.id}, ${ENV}, ${kind.key}, ${paypalPlanId}, ${plan.price_cents}, ${plan.currency})
    on conflict (paypal_plan_id) do update
      set environment = coalesce(paypal_plan_versions.environment, excluded.environment), updated_at = now()
      where paypal_plan_versions.plan_id = excluded.plan_id`;
}
async function retire(paypalPlanId) {
  if (!hasHistory || !paypalPlanId) return;
  await sql`update paypal_plan_versions set retired_at = now(), updated_at = now() where paypal_plan_id = ${paypalPlanId} and retired_at is null`;
}

for (const plan of rows) {
  console.log(`${plan.name} (${plan.tier}/${plan.interval})`);

  for (const kind of kindsFor(plan)) {
    // A stored plan that still resolves is left alone.
    const stored = storedState.get(`${plan.id}:${kind.key}`);
    if (stored === "active") {
      await remember(plan, kind, plan[kind.column]);
      console.log(`  ${kind.label} unchanged: ${plan[kind.column]}`);
      continue;
    }
    if (stored === "missing") {
      console.log(`  stored ${kind.label} id not found in this mode - recreating (--switch-mode)`);
    } else if (stored === "repriced") {
      console.log(`  stored ${kind.label} has another price - recreating at ${(plan.price_cents / 100).toFixed(2)} ${plan.currency.toUpperCase()}`);
    } else if (stored === "inactive") {
      console.log(`  stored ${kind.label} is not active - recreating`);
    }

    const product = await productFor(plan.tier, plan.name);
    const created = await api("/v1/billing/plans", {
      method: "POST",
      body: JSON.stringify(planBody(plan, product.id, { trial: kind.trial, offer: kind.offer })),
    });

    // The replaced id stays mapped for the subscribers still on it; the new one is current.
    await sql`update plans set ${sql(kind.column)} = ${created.id}, updated_at = now() where id = ${plan.id}`;
    await retire(plan[kind.column]);
    await remember(plan, kind, created.id);
    console.log(`  ${kind.label} created: ${created.id}${plan[kind.column] ? ` (replaces ${plan[kind.column]}, kept in history)` : ""}`);
  }
  console.log("");
}

const final = await sql`
  select name, tier, interval, currency, price_cents, paypal_plan_id, paypal_trial_plan_id${HAS_OFFER_COLUMNS ? sql`, paypal_offer_plan_id, paypal_trial_offer_plan_id` : sql``}
  from plans where catalog_version = ${CATALOG_VERSION} order by sort_order, price_cents
`;
console.table(final.map((r) => ({ ...r })));

const missing = final.filter((r) => !r.paypal_plan_id || (!isBundleTier(r.tier) && !r.paypal_trial_plan_id));
console.log(
  missing.length === 0
    ? "\nAll plans have a PayPal plan and a trial plan. PayPal checkout is ready."
    : `\n${missing.length} plan(s) still missing a PayPal plan or trial plan id.`,
);
if (oldTrials.length > 0) {
  console.warn(
    `\n${oldTrials.length} stored trial plan(s) do not have ${TRIAL_DAYS} free days (left unchanged here):\n` +
      oldTrials.map((line) => `  ${line}`).join("\n") +
      "\nReplace them with: node scripts/paypal-trial-3day.mjs   (a dry run; add --apply to make the change)",
  );
}
if (HAS_OFFER_COLUMNS) {
  const noOffer = final.filter((r) => !isBundleTier(r.tier) && (!r.paypal_offer_plan_id || !r.paypal_trial_offer_plan_id));
  console.log(
    noOffer.length === 0
      ? "All plans have their offer plans: the win-back discount can be used with PayPal."
      : `${noOffer.length} plan(s) without offer plans: the win-back discount is card-only for them (REPGET needs none).`,
  );
}
if (DRY) console.log(`\nDRY RUN: nothing was created or changed. A real run would make ${wouldMake} product(s) and plan(s) at PayPal: the lines above that say "created".`);

await sql.end();
