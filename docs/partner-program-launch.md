# Partner program: launch readiness, rollout and runbooks

For the people who will switch the cash partner program on and support it. Design and business rules: [partner-program.md](partner-program.md). What was built and verified, phase by phase: [partner-program-progress.md](partner-program-progress.md).

**Status.**
- **Code:** complete, and tested against fakes of Stripe (unit, integration, real-PostgreSQL concurrency, browser end-to-end).
- **Stripe test mode:** verified on 2026-10-20 against a separate Stripe sandbox (section 5). The run found that Stripe now requires Accounts v2 for new Connect platforms; that is fixed.
- **Production:** migrations 0063-0066 are applied and the program is deployed with every switch off. Live payouts stay off until the remaining prerequisites at the end of this page are done.

## 1. Rollout order

The order matters: the Stripe webhook already hands partner work to the new tables, so code deployed before the migrations would fail billing webhooks.

1. **Migrate production**: `drizzle/0063_partner_program.sql`, `drizzle/0064_partner_program_guards.sql`, `drizzle/0065_partner_program_review_fixes.sql`, then `drizzle/0066_partner_link_names.sql`.
   - 0063 and 0064: 20 tables, the append-only ledger trigger and the version-1 program policy.
   - 0065: a partial run index, `resumed_at` and the signup fingerprint hashes.
   - 0066: `partner_referral_codes`, every link name a partner has had.

   Production was at 0062. Owner action.
2. **Deploy the code.** All three program switches are off (a missing row means off), so nothing changes for customers: the public `/partners` page shows "applications are closed", partner links record nothing, Stripe events are recorded and wait.
3. **Sync Inngest** so it registers the new functions (section 6). Owner action.
4. **Set the environment variables** (section 2).
5. **Configure Stripe** (sections 3 and 4).
6. **Verify in Stripe test mode** on an isolated preview (section 5).
7. **Switch on, in this order, each with a reason** (`/admin/partners`):
   1. Program visibility: applications and partner-link tracking open.
   2. Commission processing: recorded Stripe work is processed (nothing is lost while it was off).
   3. Payouts: in test mode first; for live money also `PARTNER_LIVE_PAYOUTS=enabled` after funding (section 7).

## 2. Environment variables

Names only. Values belong in the host's settings, never in the repository ([credentials.md](credentials.md)).

| Variable | New? | Purpose |
|---|---|---|
| `STRIPE_SECRET_KEY` | existing | Its prefix (`sk_test_` / `sk_live_`, `rk_...`) decides the partner environment: test and live rows never mix |
| `STRIPE_WEBHOOK_SECRET` | existing | Platform webhook; must also receive the partner events (section 4) |
| `STRIPE_CONNECT_WEBHOOK_SECRET` | new | The Connect endpoint (events on connected accounts) |
| `PARTNER_LIVE_PAYOUTS` | new | `enabled` allows live transfers and bank payouts. Anything else keeps live money still, whatever the switch says |
| `PARTNER_PAYOUT_COUNTRIES` | new, optional | ISO countries partners may be paid in. Default: US, CA, GB, CH and the EEA. **See section 3 on currencies before keeping non-EUR countries** |
| `PARTNER_PAYOUT_FORM` | new | `cash` pays partners in money. Unset or anything else: RepGet credits (today). **Set last**, section 11 |
| `PARTNER_PAYPAL_PAYOUTS` | new, optional | `automated` (PayPal Payouts, after PayPal has approved it on the business account) or `manual` (one administrator sends it in PayPal and records it, a second confirms). Anything else: no PayPal payouts |
| `PARTNER_PAYPAL_FEE_BEARER` | new, with PayPal | `repget`. Without it no PayPal payout is made |
| `PARTNER_PAYPAL_PAYOUT_COUNTRIES` | new, with PayPal | ISO countries paid through PayPal, comma-separated. Empty: none |
| `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_ENV` | existing | PayPal checkout's. Automated payouts use them; PayPal and Stripe must both be live (or both test) |
| `PARTNER_TRACKING_SECRET` | new, optional | Key for pseudonymous visitor hashes; falls back to `BETTER_AUTH_SECRET` |
| `NEXT_PUBLIC_APP_URL` | existing | The partner links (`/?ref=<name>`) and Stripe return URLs are built from it |
| `ADMIN_EMAILS` | existing | Who can open `/admin/partners` |
| `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` | existing | The partner jobs (section 6) |
| `RESEND_API_KEY` | existing | Welcome and payout emails to partners |
| `TRUSTED_CLIENT_IP_HEADER` | existing | Off Vercel only: the header carrying the client address. Without it (and off Vercel) the shared-network fraud signal cannot fire |

## 3. Stripe Connect enablement

- **Enable Connect** on the platform account and complete the platform profile. RepGet creates **Accounts v2** recipient accounts with the **Express** dashboard. Their responsibilities are `fees_collector = application` and `losses_collector = application`: RepGet pays Stripe's Connect fees for them and is responsible for negative balances. Check the current Connect pricing for the per-account and per-payout fees.
  - **Business model:** "You collect payments and pay recipients" (marketplace), with Stripe-hosted onboarding, the Express Dashboard, and liability for refunds and chargebacks on the platform. Stripe requires it in a sandbox before live.
  - **Accounts v1 is refused** for platforms new to Connect. That is why accounts are created with v2 (partner-program.md, "Stripe Connect").
- **Capabilities:** receiving transfers only (`stripe_balance.stripe_transfers`), no card payments.
- **Payout schedule:** manual - RepGet creates each bank payout after its transfer is confirmed. It is set right after the account is created and again whenever an account is read.
- **Countries.** Partners choose a payout country from `PARTNER_PAYOUT_COUNTRIES`. Stripe decides which countries a platform in RepGet's country can create accounts in and transfer to; confirm this in the Dashboard (Connect settings) and keep the variable to the countries Stripe accepts. A country Stripe refuses shows the partner an error when they start payout setup.
- **Currencies.** Commissions and payouts are in the currency the customer paid; only EUR has a payout threshold (EUR 25.00), so only EUR balances are paid automatically. A transfer in EUR to an account that does not hold euros is converted by Stripe on arrival, and the bank payout pays exactly what arrived, in that currency (partner-program.md, "Stage 3"; tested with fakes, not yet with Stripe).
- **Regions - verify before opening.** Stripe allows transfers between the US, Canada, UK, EEA and Switzerland ([cross-border payouts](https://docs.stripe.com/connect/cross-border-payouts)), but NOT to accounts under the recipient service agreement, and Stripe chooses a v2 account's agreement itself ([service agreements](https://docs.stripe.com/connect/service-agreement-types)). Only an Italian account was tested. **Recommendation for launch:** `PARTNER_PAYOUT_COUNTRIES` = the euro area; open each other country after one sandbox onboarding, transfer and payout for it.
- **Branding** of the hosted onboarding (name, icon, colour) in the Connect settings.

## 4. Webhook events to enable

**Platform endpoint** (`/api/stripe/webhook`, existing, secret `STRIPE_WEBHOOK_SECRET`) - add:

`invoice.paid`, `invoice.payment_succeeded`, `invoice_payment.paid`, `credit_note.created`, `credit_note.updated`, `credit_note.voided`, `charge.refunded`, `charge.refund.updated`, `refund.created`, `refund.updated`, `refund.failed`, `charge.dispute.created`, `charge.dispute.updated`, `charge.dispute.closed`, `charge.dispute.funds_withdrawn`, `charge.dispute.funds_reinstated`, `transfer.reversed`, `transfer.updated`.

**Connect endpoint** (`/api/stripe/connect-webhook`, new, "events on connected accounts", secret `STRIPE_CONNECT_WEBHOOK_SECRET`):

`account.updated`, `account.application.deauthorized`, `capability.updated`, `account.external_account.created`, `account.external_account.updated`, `account.external_account.deleted`, `payout.created`, `payout.updated`, `payout.paid`, `payout.failed`, `payout.canceled`, `payout.reconciliation_completed`.

Both endpoints exist once in test mode and once in live mode, each with its own secret. Events only ever trigger a re-read from Stripe; their payloads are never trusted for amounts or states. A missed event is recovered: the daily reconciliation finds payments without commission facts, and the sweeps poll unknown transfers and pending payouts.

## 5. Stripe test-mode verification (done 2026-10-20)

### What was run

- **Isolation.** A separate Stripe sandbox ("RepGet partner test", Italy, EUR) with no webhook endpoints of its own.
  - The isolated app copy ran locally with that sandbox's key and a throwaway local database.
  - The Stripe CLI (`stripe listen --forward-to … --forward-connect-to …`) delivered the sandbox's events to `/api/stripe/webhook` and `/api/stripe/connect-webhook`.
  - A local Inngest dev server ran the jobs.
  - Production, its database and the account's original test environment were not touched.
- **Results:**
  1. **Applied and approved.**
  2. **Payout setup.** It first **failed**: Stripe refuses `POST /v1/accounts` for platforms new to Connect, so accounts are now created with Accounts v2 (partner-program.md, "Stripe Connect"). After the fix, the hosted onboarding with Stripe's test data reached "Payouts are ready". The account was Express, platform-paid fees and losses, transfers active, schedule manual.
  3. **Commission.** A partner-link signup, then Grow EUR 99.00, gave one commission of **EUR 24.75**.
     - The free trial's EUR 0 invoice earned nothing; the commission came from the first paid invoice (trial ended with `trial_end=now`, the call RepGet's free-article flow makes).
     - Stripe's three events for that payment made one commission.
  4. **Partial refund.** EUR 9.90 refunded reversed **EUR 2.48**, with a ledger correction of -EUR 2.48.
  5. **Coupon.** `TESTPARTNER10` (10% off the first payment) was created from the partner's admin page, and a second customer redeemed it without the link.
     - The customer was attributed by **coupon**.
     - Stripe kept the "once" discount through the EUR 0 trial invoice for the first real payment, EUR 89.10.
     - The commission was **EUR 22.28**.
  6. **Payout.** Commissions were backdated (test database only) and the platform test balance funded (`pm_card_bypassPending`). "Prepare now" sent **one transfer** of EUR 44.55.
     - The first bank payout **failed** (`no_account`, deliberately: test IBAN `IT60X0542811101000000123456`). The money stayed in the partner's Stripe balance.
     - The partner replaced the bank account in the Express dashboard (login link verified). After "Retry now", the second bank payout was **paid**, with no second transfer.
     - Ledger: +24.75 -2.48 +22.28 -44.55 = 0 owed. Both commissions "Paid".
  7. **Events and reconciliation.** Every platform and Connect event was processed (none stuck), and the reconciliation reported **0 findings**.
- **Test values.** Stripe's test IBAN for a *successful* payout in Italy is `IT40S0542811101000000123456` (list: docs.stripe.com/connect/testing).

### To repeat it

The run needs an isolated environment:
- its own test-mode secret key, ideally a separate sandbox with no webhook endpoints;
- event delivery to a non-production app, through the Stripe CLI or its own endpoints;
- a throwaway database.

The account's original test environment delivers webhooks to the deployed production app, so it must not be used for this. Then, in order:

1. Apply for the program with an existing account; approve it in `/admin/partners/applications`.
2. Start payout setup; complete the hosted onboarding with Stripe's test data; check the portal shows "Payouts are ready" (and that a restricted test account shows "Stripe needs more information").
3. Open the partner link in a private window, sign up, subscribe with a test card; check one commission of the right amount appears (EUR 99.00 -> EUR 24.75).
4. Refund it partially in the Dashboard; check the reversal.
5. With a test clock or backdated test data, let commissions mature; fund the test platform balance (`4000000000000077` card charges go straight to the available balance); run the payout for the partner (`/admin/partners/payouts`, "Prepare now"); check the transfer, then the bank payout, and that the "Already in your bank" amount under "Paid" changes only when Stripe reports the payout paid.
6. Create a coupon from the partner's page; redeem it with a new test customer.
7. Check the Connect events arrive (`webhook_events`, provider `stripe_connect`) and the reconciliation reports nothing unexpected.

Record the outcome in `partner-program-progress.md` (2026-10-20: all seven steps passed, after the Accounts v2 fix).

## 6. Jobs and schedules (Inngest, UTC)

| Job | When | Does |
|---|---|---|
| `partner-provider-event` | on each recorded Stripe event | Processes the affiliate work one event implies (commission, refund, dispute, transfer reversal) |
| `partner-commissions-sweep` | every 5 minutes | Retries due work, marks matured commissions (Net 30), activates coupons whose start has come; converts matured commissions to credits, or, once money is paid, rounds up the last fraction of a credit |
| `partner-tiers-daily` | 03:10 | Re-counts qualifying customers per partner; tier changes are effective-dated |
| `partner-reconciliation` | 03:40 | Recovers missed payments, reports discrepancies as review cases, rebuilds and reports drifted projections, checks settlements against Stripe, deletes old unattributed clicks |
| `partner-payouts-monthly` | 00:00 on the 1st, again on the 2nd and 3rd | The monthly run: one settlement per partner and currency with enough mature earnings |
| `partner-settlement-execute` | on each prepared settlement | The transfer, then the bank payout |
| `partner-payouts-sweep` | every 10 minutes | Executes due settlements: lost jobs, unknown transfers, bank payouts to create or poll |
| `partner-welcome` | on approval | The welcome email, once |
| `partner-application-notice` | on an application, and on a rejection | Tells the administrators; tells the applicant |
| `partner-cash-notice` | when an administrator starts it | Tells every active partner, once, that they are paid in money (section 11) |

## 7. Money: funding, transfers and bank payouts

- **Funding.** Transfers draw on the platform's **available** balance in the settlement currency. Before the 1st of each month it must cover the month's payouts (the admin payouts page previews the run). The platform's own automatic payouts sweep that balance to RepGet's bank; set a [minimum balance for automatic payouts](https://docs.stripe.com/payouts/minimum-balances-for-automatic-payouts) (adding funds from a bank is a private preview for EU platforms, [top-ups](https://docs.stripe.com/connect/top-ups)). Too little balance is retried (8 attempts), then a `payout_funding` case is opened and the settlement released for the next run - nothing is half-paid.
- **Three records, never merged.**
  - The **ledger** says what RepGet owes. It changes when a commission is earned or adjusted, and when Stripe confirms a transfer or a reversal.
  - A **transfer** moves money from RepGet's Stripe balance to the partner's Stripe balance. Confirmed, it settles the liability (`transfer_confirmed`, keyed by the Stripe transfer id).
  - A **bank payout** moves the partner's own money from their Stripe balance to their bank. It is not an expense of RepGet and never touches the ledger, so a failed or repeated bank payout can never pay the same earnings twice.
- **Accounting view:** commission expense when earned (net of later reversals); the liability falls on confirmed transfers; reversals recovered from partners reduce it again. Bank payouts are the partner's movements. Corrections are new ledger entries; nothing is edited.
- **Refunds after payment** are deducted from the partner's next payouts (shown to them). An administrator may also recover the amount by transfer reversal (at most what is owed back and what remains of the transfer); Stripe may refuse it if the partner already withdrew the money - the deduction then stays.

## 8. Support procedures

| Situation | Where | What to do |
|---|---|---|
| "Where is my payout?" | `/admin/partners/payouts/<id>` | Two steps, each confirmed by Stripe: "Transfer" then "Bank payout". Bank arrival dates come from Stripe |
| Transfer outcome unknown | same | Wait: the sweep looks the transfer up by its group and repeats the request only with the same idempotency key - and only while payouts are switched on and the partner may be paid; otherwise it only looks. **Never create a transfer by hand.** "Retry now" does the same check immediately |
| Bank payout failed | same | Usually bank details: the partner fixes them in their Stripe dashboard ("Open your Stripe dashboard" in the portal); the sweep retries. After 3 failures a case is opened |
| Payout needs review | `/admin/partners/reviews` and the payout's page | The case says why (repeated bank-payout failures, connected balance short after 72 h, a transfer that does not match, a reversal made outside RepGet). Once the cause is fixed, **Resume after review** returns it to the state Stripe's evidence supports and runs it again (bank-payout failures are counted afresh). Before any transfer could exist it can be **cancelled** instead. Resolve the case with what was done |
| Platform balance too low | `payout_funding` case | Fund the balance; the settlement was released and is paid by the next run (or "Prepare now") |
| Refund or chargeback | automatic | The commission is reversed (cumulatively, never twice). An open dispute holds it; won releases it; lost reverses it. After a payout: deducted from the next payout, or reverse the transfer from the settlement page |
| Fraud signal | `/admin/partners/attribution?status=review` and the case | Shared network or device with the partner never rejects automatically. Confirm (commissions approved) or disqualify (unpaid commissions rejected; paid ones stay recorded - recover by reversal) |
| Credit and cash referral | the case | A customer referred by a customer (credit) and a partner (cash): decide which applies; approve or reject the commission |
| Partner breaks the rules | partner page | Suspend (history stays visible; nothing paid automatically) or hold payouts only. Both need a reason and are logged |
| Correction | partner page, "Adjust balance" | A signed ledger entry with a reason. A positive amount can only cancel an earlier deduction |
| Transfer reversal unanswered | payout page, case | No second reversal is allowed until Stripe's view of the transfer confirms or refuses it (the `transfer.reversed` event or the daily reconciliation reads it) |
| Stripe work failed every retry | `/admin/partners` | Fix the cause, then **Queue again**: the work is idempotent |
| Refund undone after payout | `financial_inconsistency` case | The amount is owed again but no payout includes it automatically; decide how it reaches the partner |
| Account creation unresolved | `payout_discrepancy` case | Look for a connected account with the partner's `repget_partner_id` metadata in the Stripe Dashboard before the partner retries |
| Exports for finance | `/admin/partners` | Commissions, payouts and ledger as CSV (exact decimals, no customer names, emails or bank details) |

## 9. Disabling safely and rolling back

- **Stop money first:** switch off Payouts. No new settlement, transfer or bank payout starts; operations already sent to Stripe keep being tracked and reconciled. For live mode, removing `PARTNER_LIVE_PAYOUTS` (and redeploying) blocks live money even if the switch is on.
- **Pause commissions:** switch off Commission processing. Stripe events are still recorded and wait; switching it on processes them. Nothing is lost.
- **Close the program:** switch off Program visibility. No applications, no new tracking; partners keep their portal and history.
- **Rolling the code back** to a version without the program is possible after the switches are off: the tables stay and keep the full history. Payments made while the old code runs are not recorded as partner work; after redeploying, the daily reconciliation recovers them (payments of attributed customers without commission facts).
- **Never** drop the partner tables, delete ledger rows or "fix" a balance by editing rows: the ledger refuses UPDATE, DELETE and TRUNCATE, and the projections are rebuilt from it. There is no down migration on purpose.

## 10. Remaining external prerequisites (exact)

1. ~~Production migration of 0063, 0064, 0065 and 0066, before the deploy (owner).~~ Done 2026-10-20 (verified read-only: 67 migrations, 21 partner tables with RLS).
2. Stripe: Connect enabled with the platform profile; Express branding; the countries and currencies RepGet's platform can pay confirmed and `PARTNER_PAYOUT_COUNTRIES` set accordingly (see the currency limitation in section 3).
   - Done 2026-10-20 in live mode (sandbox first, as Stripe requires): marketplace model ("you collect payments and pay recipients"), identity verified, integration choices and responsibilities confirmed, onboarding branding with the RepGet name and icon.
   - Still open: setting `PARTNER_PAYOUT_COUNTRIES` (euro area recommended) in production.
3. Stripe webhooks: the 18 platform events added to the existing endpoint; the Connect endpoint with its 12 events and `STRIPE_CONNECT_WEBHOOK_SECRET`, in test and in live mode.
4. Inngest resync after the deploy, so the nine partner functions are registered.
5. ~~A non-production environment with its own Stripe test keys and webhook delivery, and the test-mode verification in section 5 carried out and recorded.~~ Done 2026-10-20 (section 5).
6. Platform balance funding in EUR before the first live run, and a decision on the platform's own payout timing.
7. Owner review of the partner rules shown on `/partners` and in the portal, the privacy policy's cookie paragraph, and any tax reporting the partners' countries require (outside this implementation).
8. Only then: the switches in order, and `PARTNER_LIVE_PAYOUTS=enabled` for live money.

Optional: run the browser end-to-end suite in CI ([e2e/partners/README.md](../e2e/partners/README.md)); it needs a database, an app copy and Chrome on the runner.

## 11. Switching partners from credits to money

Partners are paid in RepGet credits until `PARTNER_PAYOUT_FORM=cash`. Deploying the code changes nothing for them. `/admin/partners`, "Paying partners in money", shows what is in place and what is missing at every step (whether a secret is set, never the secret).

**Before** (any day; nothing here changes what partners see or get):

1. Migration 0123 applied BEFORE the code is released (the new code reads its columns on every partner and payout, also while partners are paid in credits), then the code deployed, then Inngest synced (the new job is `partner-cash-notice`).
2. Stripe: Connect live, the countries confirmed (section 3), the Connect webhook (section 4) and its secret in `STRIPE_CONNECT_WEBHOOK_SECRET`, enough available balance (section 7).
3. `PARTNER_PAYOUT_COUNTRIES` = the countries Stripe accepts.
4. PayPal for other countries, when wanted: `PARTNER_PAYPAL_FEE_BEARER=repget`, `PARTNER_PAYPAL_PAYOUT_COUNTRIES=...`, and `PARTNER_PAYPAL_PAYOUTS=automated` after PayPal's approval, or `manual`. It can also be added after the switch: partners in those countries are offered it at once.
5. `PARTNER_LIVE_PAYOUTS=enabled`.
6. Deploy again, so the variables are in use. The checklist shows nothing "Missing" and still says credits.

**The switch:**

7. `PARTNER_PAYOUT_FORM=cash`, and deploy. The `partner_payouts` switch is the one that already lets credits be converted, so if it is on, money is on from this deployment. To look at the pages first, switch Payouts off before this step: partners then read that payouts start soon, and nothing is converted or sent until it is on again.
8. `/admin/partners` says "Partners are paid in money". Check `/partners` and one partner's Settings.
9. "Tell partners they are paid in money": shows how many, asks to confirm, sends one email each. Only a deployment with a live Stripe key offers it.
10. The next monthly run (1st, 00:00 UTC, repeated on the 2nd and 3rd) pays balances of EUR 25.00 or more to partners whose details are ready. `/admin/partners/payouts` previews it. Anyone not ready keeps the balance for a later run.

**Going back to credits:**

1. Leave the Payouts switch ON. Off, a transfer already in a partner's Stripe balance is not paid on to their bank (it waits, `payouts_paused`, until the switch is on again), and no credits are given either.
2. Remove `PARTNER_PAYOUT_FORM` (or set `credits`), and deploy. From then on no new transfer or PayPal payout starts. Keep `PARTNER_LIVE_PAYOUTS`, the Stripe webhook and the PayPal variables as they are until step 4 is done.
3. What was open ends by itself, at its next check:
   - prepared but never sent (Stripe, automated PayPal): released, and its commissions become credits;
   - sent, or its answer was lost: followed until Stripe or PayPal says what happened, and settled once. A lost PayPal answer is asked again with the same ids, which is the same payout. The bank payout of a transfer already made still goes out.
4. A **manual PayPal** payout needs a person, because someone may have sent it already. It is never released or sent by RepGet, whatever is switched off or changed; after a week a review case asks for it. In `/admin/partners/payouts`, look in PayPal first: if it was sent, record it and let a second administrator confirm it (both work with payouts off and on credits); if not, cancel it, and its commissions become credits.

To stop everything at once instead (something is wrong), switch Payouts off first. Nothing is lost: what is waiting goes on when the switch is on again. Then follow the steps above with the switch on.

Nothing is paid twice: a commission is in one settlement, whatever its form.

Partners who were told by email about money are not told about the way back; write to them.
