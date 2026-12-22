# Site analytics (RepGet's own Google Analytics)

RepGet counts visits to its own website two ways:

- **Vercel Web Analytics**: every page except `/admin` and `/api`, no cookies, no banner. Always on (`components/site-analytics.tsx`).
- **Google Analytics 4**: public pages and sign-in/sign-up only, and only for visitors who press **Accept** on the cookie banner. Read back on the admin page **Site analytics** (`/admin/analytics`).

This document is about the second one. It is not the customers' own Google connection (Search Console and Analytics per website), which is documented with the integrations.

## How it works

| Part | Where | What it does |
|---|---|---|
| Cookie banner | `components/consent-banner.tsx`, mounted in the marketing shell and the auth layout | Asks once and remembers the answer for 6 months in the `repget_consent` cookie. Accept and Decline carry equal weight. "Cookie settings" in the footer, and on the privacy page, opens it again. |
| Tag | `lib/google-analytics.ts` | Google Consent Mode v2: every signal denied before anything else, then the visitor's answer. Loads `gtag.js` only after Accept (or, in advanced consent mode, cookieless before an answer). Otherwise it loads at the visitor's first scroll, tap or key press, or after 20 seconds, because Google's scripts are most of the page's JavaScript. Everything queued is sent then, so only a visitor who does nothing for 20 seconds goes uncounted. It sends our own `page_view` with a **cleaned** address: no query string, no fragment, invite codes and record IDs replaced (`lib/site-analytics.ts`, the same rules as Vercel). Another site's referrer is cut to its origin. Google signals and ad personalisation are off. GA cookies last 13 months. |
| Where it counts | the banner component's lifetime | Leaving the public pages (into the signed-in app or admin) unmounts the banner and silences GA with Google's `ga-disable-<ID>` flag. Signed-in page titles name customers' articles, so they are never sent. |
| Decline / withdraw | the banner and `lib/consent-withdrawal.ts` | Silences Google tags, deletes their cookies and posts a first-party withdrawal. Saved checkout identities and pending paid events for that browser are cleared. Offline requests retry while the page is open and on the next page/reconnect. An already in-flight Google request cannot be recalled. |
| Admin page | `lib/admin/ga4.ts`, `lib/admin/site-traffic.ts`, `app/admin/analytics` | Reads the property through the GA4 Data API as a read-only service account. Nothing is stored in the database. |
| CSP | `lib/security-headers.ts` | `*.googletagmanager.com` (script), plus `*.google-analytics.com`, `*.analytics.google.com` and `analytics.google.com` (connect). Google Ads' hosts only when `NEXT_PUBLIC_GTM_ID` is set. |
| Conversions | `lib/conversions/conversions.ts`, `components/conversion-events.tsx` | Sign-up, start of the free trial, first real payment. See "Google Ads" below. |

Expect lower figures than Vercel's: only visitors who accept are counted (plus, with the EU-only option on, visitors outside the countries asked who have not declined), and only on public pages.

### The cookie notice: compact bar, and the EU-only option

Since 2026-12-08 the notice is a compact bar along the bottom of the screen: one sentence on who sets cookies and why, a link to the privacy policy, Decline and Accept (equal weight). The client asked for the big box to go; the question itself cannot go, because Google Analytics, Google Ads, the Meta Pixel and AdSense need consent first in the EU/EEA and the UK. The answer, the cookie and the tags work exactly as before.

**`NEXT_PUBLIC_CONSENT_NOTICE_REGION`** (off by default). Set it to `eu` (Vercel > Settings > Environment Variables, Production, then redeploy: it is read at build time) to show the bar only to visitors in the EU 27, Iceland, Liechtenstein, Norway, the United Kingdom and Switzerland (`lib/consent-region.ts`).

- The country comes from Vercel's `x-vercel-ip-country` header. The public pages are prebuilt, so the bar asks `/api/consent-region` once per visit; the answer is only yes/no, never the country, and is kept in `sessionStorage` for the visit.
- Outside those countries the bar is **not shown, and consent is granted by default** (owner's decision "option B", 2026-12-09): Google Analytics and Google Ads run with Consent Mode updated to `granted` (all four signals), the Meta Pixel loads, AdSense serves personalised ads, and the server-side conversions (GA purchase, Meta Conversions API) treat the visitor as consenting - in either consent mode.
- That default is **never stored as an answer**: no `repget_consent` cookie is written for it, so it is never mistaken for a click on Accept. It lives in the page's memory and the visit's `sessionStorage` (`lib/consent.ts`: `readAnswer()` is the visitor's own answer, `readConsent()` the answer or else the default); the server works it out again from `x-vercel-ip-country` (`lib/consent-region.ts` `requestConsent`).
- The visitor's own answer always wins: "Cookie settings" in the footer and on the privacy page still opens the bar for anyone, anywhere, and a Decline there is stored as always (six months), turns the tags off, deletes their cookies and runs the first-party withdrawal, exactly as after an earlier Accept.
- An unknown country (no header, a failed request, a VPN Vercel cannot place) shows the bar, and nothing is granted until the visitor answers.
- The privacy policy (`/privacy`, English only; every language links to it) says so in its Cookies section while the option is on, in the owner-approved words (2026-12-10): "Outside the EU/EEA, the UK and Switzerland, cookies are on by default; you can turn them off any time in Cookie settings." Its date then reads 10 December 2026. With the option off the sentence is not shown, because it would not be true.
- With the option off, nothing of this applies: the bar shows to everyone and nothing is granted before Accept.
- Geolocation by IP is approximate: an EU resident on a non-EU VPN is not asked. The safest setting legally is to leave the option off.

## Owner setup

### 1. Create the property

In [Google Analytics](https://analytics.google.com/), go to Admin > Create > Property.

- **Reporting time zone**: the one you think in (the admin page uses the property's time zone for its days). **Currency**: EUR.
- Add a **Web** data stream for `https://www.repget.com`.
- Copy the stream's **Measurement ID** (`G-...`).
- Copy the **Property ID** (a number) from Admin > Property settings > Property details.

### 2. Settings that MUST be changed in Google Analytics

Code cannot enforce these, and the privacy policy relies on them.

1. **Turn off history-based page views.** Go to Admin > Data streams > the web stream > Enhanced measurement (gear icon) > Page views > Show advanced settings, and untick **"Page changes based on browser history events"**. Left on, GA sends its own page view with the raw address, query string included, on every in-site navigation.
2. **Turn off "Site search" and "Form interactions"** on the same screen. Site search reads query parameters out of the address. Form interactions adds noise and is not used. Scrolls, outbound clicks and file downloads can stay.
3. **Data retention**: under Admin > Data collection and modification > Data retention, set event data to **14 months**. The policy promises at most 14.
4. **Google signals**: leave **off** (Admin > Data collection). The tag also turns it off.
5. **Data processing terms**: under Admin > Account settings, accept the **data processing terms**. The policy says Google processes the data "for us under its data processing terms".
6. **Data sharing settings**: under Admin > Account settings, untick sharing with Google products and services and modelling contributions. Technical support can stay.
7. Recommended (defence in depth): under Admin > Data streams > the web stream > **Redact data**, keep email redaction on. Under query parameters, add `request, email, token, subscription_id, code, state`. The tag never sends a query string, so this only matters if the setting in item 1 is ever turned back on.

### 3. Read access for the admin page

1. In [Google Cloud](https://console.cloud.google.com/apis/library/analyticsdata.googleapis.com), in the project that holds RepGet's Google sign-in, **enable the Google Analytics Data API**.
2. Go to [IAM & Admin > Service accounts](https://console.cloud.google.com/iam-admin/serviceaccounts) > Create service account. A name like `repget-analytics` works; it needs no roles. Then open it > Keys > Add key > Create new key > **JSON**. Keep the file private.
3. In Google Analytics, go to Admin > Property access management > + > Add users. Enter the service account's `...@...iam.gserviceaccount.com` address, choose role **Viewer**, and untick "Notify".

### 4. Vercel environment variables (Production), then redeploy

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_GA4_MEASUREMENT_ID` | `G-...` from step 1. Production only: preview deployments must not send to the real property. |
| `GA4_PROPERTY_ID` | the property number from step 1 |
| `GA4_SERVICE_ACCOUNT_KEY` | the whole content of the JSON key file (or that file base64-encoded) |

`NEXT_PUBLIC_` values are baked in at build time, and server values are read by the running deployment, so **redeploy** after setting them. `npm run doctor` checks all three.

### 5. Check it

1. Open https://www.repget.com in a private window. The banner appears bottom left (along the bottom on a phone).
2. Press **Accept**, then open GA > Reports > Realtime: you appear within a minute.
3. In DevTools > Network, filter for `collect`. Each hit's `dl` parameter is the address **without** a query string. Visit `/sign-in?email=a@b.c` and confirm that `dl` is `https://www.repget.com/sign-in`.
4. Sign in and open the dashboard. No more `collect` requests appear.
5. Footer > Cookie settings > Decline. The `_ga` cookies are gone and no more hits are sent.
6. Open `/admin/analytics`. "Right now" counts you at once; full days appear after 24-48 hours.

## The start funnel (`/start`)

`/start` (and `/es/start`, `/fr/start`, `/it/start`, `/de/start`, `/ro/start`) is a landing page for ads: short questions, one on each screen, then the free sign-up. It is noindex, in no menu and not in the sitemap (`src/app/(funnel)`, `src/lib/start-funnel`).

- Each screen has its own address, so the page views above already count every step: `/start`, `/start/goal`, `/start/writer`, `/start/reach`, `/start/result`, `/start/website`, `/start/plan`. A funnel report in Google Analytics can be built from these paths. The same cookie answer applies.
- Campaign tags (`utm_*`, `gclid`, `fbclid`...) stay in the address from screen to screen and on the sign-up link.
- The answers stay in the visitor's browser tab and are never in an address. Only the website address reaches RepGet, through onboarding.

## The 30-day plan funnel (`/plan`, 22 Dec 2026)

`/plan` (and `/es/plan`, `/fr/plan`, `/it/plan`, `/de/plan`, `/ro/plan`) is the second landing page, from Daniel's design RepGet-Website-Funnel.html, for next month's campaigns. `/start` stays as it is. Same rules: noindex, in no menu, not in the sitemap, the same cookie answer and the same page-view counting (`src/app/(funnel)/plan`).

- Each screen has its own address: `/plan`, `/plan/business`, `/plan/goal`, `/plan/blocker`, `/plan/posting`, `/plan/time`, `/plan/pace`, `/plan/website`, `/plan/results`, `/plan/plans`, `/plan/your-plan`.
- Campaign tags stay from screen to screen and on the sign-up links. The answers stay in the browser tab (sessionStorage); only the website address reaches RepGet, through sign-up and onboarding.
- The plans screen is /pricing's plans, prices, "40% off" (only while the REPGET offer runs) and trial words, read where /start reads them (`start-plans.ts`). The calendar is next month's, labelled as a sample. Image Studio's figures are one constant, `PLAN_CASE_STUDY` in `plan-page.tsx`: the "before" figures still await Daniel's confirmation.
- Words: `src/lib/i18n/dec22-plan-funnel.ts` (6 languages). Styles: the design's own, scoped, in `plan-funnel.css`, loaded only by this funnel's root.

## Google Ads: Consent Mode v2, Tag Manager and conversions

Added 2026-10-10 for the client's request to measure sign-ups, free trials and paid subscriptions before spending on Google Ads.

### What the site does

- **Consent Mode v2.** Before any Google tag runs, all four signals (`analytics_storage`, `ad_storage`, `ad_user_data`, `ad_personalization`) are set to `denied`. **Accept** grants all four; **Decline** denies all four, silences GA and deletes the `_ga*` and `_gcl_*` cookies. The banner now names Google Ads, so its answer has a new version: everyone who answered before is asked once more.
- **Consent mode setting** (`NEXT_PUBLIC_CONSENT_MODE`):
  - `basic` (the default): nothing is loaded from Google before Accept.
  - `advanced`: the tags also load, without cookies, while a visitor has not answered, so Google receives cookieless pings and models the visits it cannot count. A visitor who declines is silenced completely in both modes.
- **Campaign tags are kept.** Page addresses still lose their query string, except `utm_*`, `gclid`, `gbraid`, `wbraid`, `gad_source`, `gad_campaignid` and `dclid`. Without them GA could not credit a visit to an ad.
- **Conversions.** Only for visitors who accepted:

| Event | When | Sent by | Details |
|---|---|---|---|
| `sign_up` | The first signed-in page in the hour after an account is created | the browser | `method`: `email` or `google` |
| `start_trial` | The first signed-in page in the hour after a checkout with a free trial completes | the browser | `plan` |
| `purchase` | A workspace's first positive **subscription** payment, only when it belongs to a completed subscription checkout with a current revocable consent identity | the durable `paid_acquisitions` queue (GA4 Measurement Protocol) | Ledger amount/currency, stable opaque `transaction_id`, actual payment time, plan and payment provider |

The acquisition unit is a **new paying workspace**, not a unique human across several workspaces. Renewals, another subscription, another provider and reactivations do not produce another acquisition for the workspace. Prior positive payments, including refunded ones, disqualify a later subscription from being new. Credit and other one-off purchases never emit this acquisition event and do not disqualify the workspace's first subscription payment (PayPal credit packs share the `payments` ledger without a subscription id; Stripe's go to `addon_purchases`, so both providers behave alike). The first observed positive subscription payment in the ledger is authoritative. A payment whose checkout has not completed yet is re-checked by the five-minute recovery for up to 72 hours instead of being suppressed, and a provider timestamp up to 5 minutes ahead of the server clock waits until it is due instead of being sent with a future or shifted time; incomplete historical provider data still needs reconciliation before relying on acquisition totals.

The browser remembers which signup/trial events it has sent, so a reload does not count one twice. Signed-in pages send them with the title "RepGet" and a cleaned address, then silence GA again.

`purchase` comes from the server because the money can arrive after the customer leaves. A consenting checkout saves the GA client/session identity and an opaque first-party revocation key. The key is issued in the HttpOnly `repget_analytics_consent` cookie only after accepted consent and is never sent to Google. Checkouts captured before this revocation mechanism are conservatively excluded; a later renewal is not substituted.

### Reliable paid delivery (migration 0094)

- The first payment is recorded in `payments` before analytics work. `reportFirstPayment` creates one `paid_acquisitions` record per workspace; its source is the ledger, not a webhook argument or a visited URL.
- Payment handling does not fail for a Google outage. A failed send stays pending with bounded backoff and a token lease. The registered `paid-acquisition-deliver` Inngest cron runs every five minutes, also discovering ledger commits whose request died before queueing. No in-memory/background-after-response worker is required.
- Retries keep the original transaction ID, payment time, captured identity and destination measurement ID. A missing API secret leaves work pending. A changed measurement ID requires investigation rather than sending the old identity to a new property. Fixed reason codes and cron counts expose failures without logging API-secret URLs.
- A transport-accepted request is marked `delivered` **after** sending, and its queued identity is cleared. This is HTTP acceptance, not proof of GA4 validation or Google Ads attribution. An acknowledgement-lost retry can send again with the same transaction ID; verify downstream deduplication. No distributed network send can promise exactly-once delivery by itself.
- Pending events older than 72 hours expire without being redated. Fully refunded payments and withdrawn/expired consent are suppressed before delivery. Refunds after delivery still require ledger reconciliation/Analytics or Ads adjustments; this change does not implement value-based bidding or refund uploads.
- **Rollback compatibility.** The previous release reported a purchase for any checkout with a GA identity and no `purchaseSentAt`. So every checkout of a subscription with a positive payment gets that marker (`legacyMarker: "rollback_compat"`), merged into its analytics without changing the identity, consent key or `updated_at`. It is written when the payment is reported (renewals, pending or retrying deliveries and later subscriptions included), and again from the ledger by every five-minute recovery pass for a request that ended in between. Unpaid checkouts, zero-value trial invoices and withdrawn identities are left alone. The marker only tells the previous reporter to skip; it is not evidence that Google received or attributed anything. **Remaining window:** a payment committed but not yet marked, from the end of its request to the next recovery pass (5 minutes, longer if Inngest is down). Run the rollback guard SQL in the release-readiness review, before and right after a code rollback, to close it.
- Migration `0094_paid_acquisitions` creates the server-only RLS table and marks every existing positive paid/refunded workspace `legacy`. **It deliberately does not replay old sales or uncertain legacy `purchaseSentAt` markers.** Apply it once through the normal migration journal, before code rollout. Reconcile the historical baseline before allowing ad spend. Before applying it, check read-only for Stripe rows that failed and were later paid under the old code, which kept their `amount_cents` at 0: `SELECT count(*) FROM payments WHERE provider = 'stripe' AND status = 'paid' AND amount_cents = 0 AND updated_at > created_at;`. Review each against Stripe (a replayed zero trial invoice also matches). A real charge stored as 0 is not baselined by the `amount_cents > 0` rule: correct its amount from Stripe, or add that workspace to the baseline, first.
- Delayed trial-to-paid attribution remains a release gate: client identity alone is not proof that Google Ads credited the correct click. The sender never invents an old session or backdates the actual payment to the checkout. Google's Measurement Protocol guide says events meant to be joined with gtag.js events "should be received by Google Analytics within 48 hours of the original client-side event timestamp. Events received later than this may not be processed as expected, particularly for purposes like conversion attribution" ([sending events](https://developers.google.com/analytics/devguides/collection/protocol/ga4/sending-events), read 2026-11-17). A 3-day trial's first charge comes later than that after the visit, so how such payments are attributed must be checked against Google's current guidance and observed live; it is not assumed.

- **Tag Manager** (optional, `NEXT_PUBLIC_GTM_ID`). The container is loaded **beside** GA, never instead of it. It receives the consent signals and `sign_up` / `start_trial` as dataLayer events with a `transaction_id`. `purchase` is not in the dataLayer, because it happens on the server.

### Owner setup (in this order)

1. **Database**: use the normal migration runner through `0094_paid_acquisitions`, including the historical baseline described above. Do not re-run individual history files manually.
2. **GA4 Measurement Protocol secret**: in GA, go to Admin > Data streams > the web stream > Measurement Protocol API secrets > Create. Give it a nickname such as "RepGet server" and copy the **Secret value**.
3. **Vercel** (Production), then redeploy:
   - `GA4_API_SECRET`: the secret from step 2.
   - `NEXT_PUBLIC_CONSENT_MODE`: `advanced` only if the client wants modelled data from undecided visitors; otherwise leave it unset (basic).
   - `NEXT_PUBLIC_GTM_ID`: only if a Tag Manager container is wanted (step 7).
4. **Key events in GA**: go to Admin > Data display > Key events > New key event. Add `sign_up`, `start_trial` and `purchase`, spelled exactly like that.
5. **Link Google Ads to GA**: in GA, go to Admin > Product links > Google Ads links > Link, and choose the Ads account. In Google Ads, keep **auto-tagging** on (Admin > Account settings).
6. **Import and verify the paid conversion in Google Ads**: import the relevant GA4 event and validate its amount, deduplication and attribution. For paying-customer acquisition, only the validated paid event belongs in the campaign's bidding goal. Keep signup, trial, call and page-engagement actions **Secondary**. Secondary actions included in a custom goal can still be biddable, so check the actual campaign goal. Do not import the same paid event twice through both direct Ads and GA4 tracking.

   Live read-only audit on 16 November 2026 found a primary Purchases action named **Success Page**, defined as page load `www.repget.com/success-stories`. That is customer-story engagement, not a sale. Remove it from acquisition bidding (retain secondary engagement if useful). The enabled **AI-qualified call leads** action was also primary. Code deployment does not correct these external account settings.
7. **Tag Manager (optional)**: create a Web container for `www.repget.com` and put its `GTM-...` id in Vercel (step 3).
   - Add a **Conversion Linker** tag on All Pages.
   - Add one **Google Ads Conversion Tracking** tag per conversion. Use the Conversion ID and Label from Google Ads, a **Custom Event** trigger named `sign_up` or `start_trial`, and a **Data Layer Variable** `transaction_id` as the Transaction ID.
   - **Never add a Google tag or GA4 tag** for `G-...`: GA is already sent by the site, so it would count everything twice, with raw addresses.
   - Publish the container.
   - Without Tag Manager, step 6 alone is enough.

### Test end to end before any ad spend

Start in provider sandboxes and a test GA4 property. Run the focused `conversions`, `paid-acquisitions`, `consent-withdrawal` and billing webhook tests: real disposable Postgres and real handlers, external services replaced at their boundaries. Cover zero trial → positive payment → replay → renewal, failed send → cron recovery, process death, consent withdrawal and historical backfill. Validate representative payloads with [Google's non-reporting Measurement Protocol validator](https://developers.google.com/analytics/devguides/collection/protocol/ga4/validating-events). A mocked HTTP204 is not end-to-end production attribution proof.

The following live-property verification requires an approved environment and test arrangement. Do not create fake production purchases, charge/refund a real card or launch ads solely to unlock metrics without authorization.

**What can be proven before spend, and what cannot.** Before any spend: GA4 collection of the paid event (validator, then one authorised payment in the intended property), consent behaviour, the GA4-Ads link and import, and a campaign goal that bids on that paid action only. An Ads-attributed first payment needs a real ad click: if the account has no earlier eligible ad clicks, it can only be observed during a separately approved, capped validation pilot, as a stop/continue gate there. A genuine organic payment and a mocked HTTP 204 do not prove ad attribution.

1. In a private window, open `https://www.repget.com/?utm_source=test&utm_medium=cpc&utm_campaign=setup-test` and press **Accept**.
2. In GA, go to Reports > Realtime. You appear, with source `test`.
3. Sign up with a new email address and finish the first onboarding screen. Within a minute, Realtime > "Event count by Event name" shows `sign_up`.
4. Choose a plan with the free trial and complete the Stripe page (nothing is charged). On the next screen, Realtime shows `start_trial`.
5. With an approved genuinely new test workspace, confirm one first positive payment reaches the intended GA4 property with the actual amount/time. Check a delayed payment too. Replaying the payment or renewing must not add another acquisition. Reconcile refund/cancellation effects separately. A workspace that paid before is deliberately ineligible for this acquisition test.
6. Footer > Cookie settings > Decline. The `_ga` and `_gcl_` cookies disappear, and no more `collect` requests are sent.
7. With Tag Manager: use its **Preview** button (Tag Assistant) on www.repget.com and repeat steps 3-4. The Ads conversion tags fire on `sign_up` and `start_trial`.
8. In Google Ads, the imported conversions show "Recording conversions" within 24-48 hours.

## Meta (Facebook) Pixel and Conversions API

`lib/meta-pixel.ts` (browser) and `lib/conversions/meta-*.ts` (server), for the client's Facebook ads, following the client's guide `RepGet-Meta-Tracking-Developer-Guide.md` (2026-11-18). The pixel is off until `NEXT_PUBLIC_META_PIXEL_ID` is set; server events also need `META_CAPI_TOKEN`.

| Event | Fires when | Browser | Server | Parameters |
|---|---|---|---|---|
| `PageView` | every safe public page and route change | yes | no | none |
| `ViewContent` | the pricing page (any language) | yes | no | `content_name: pricing` |
| `Lead` | the free audit form is submitted (browser), the audit finishes (server) | yes | yes | `content_name: free_audit` |
| `CompleteRegistration` | the first signed-in page in the hour after sign-up | yes | yes | `content_name: signup` |
| `InitiateCheckout` | a checkout is created, just before Stripe or PayPal (the page waits 400 ms for the pixel) | yes, from a safe page | yes | `value`, `currency`, `content_name` (plan) |
| `StartTrial` | the first signed-in page in the hour after the trial checkout completed | yes | yes | `value: 0`, `currency: EUR`, `content_name` (plan) |
| `Purchase` | the workspace's first subscription payment, from the Stripe (`invoice.paid`) and PayPal (`PAYMENT.SALE.COMPLETED`) webhooks; never a renewal | no | yes | `value`, `currency`, `content_name` (plan) |

- **Deduplication.** The browser and the server give an event the same id: the conversion id for `CompleteRegistration` / `StartTrial`, `conversionId("lead", "<_fbp>:<UTC day>")` for `Lead` (one per browser per day), and for `Purchase` the id Google's purchase uses as its transaction id.
- **`<noscript>` image** (guide, section 1), in every page's `<body>` (app/root-document.tsx): a browser without JavaScript sends one `PageView` per page. It cannot show the cookie banner, so this is sent without an answer: the client's decision (2026-11-18), and the privacy policy says so.
- **Not as the guide says, on purpose.**
  - The onboarding plan page carries the website id in its address, so the pixel sends nothing there; `InitiateCheckout` reaches Meta from the server alone.
  - Identity is kept on the checkout, not on the user record. Whoever starts paying is the one the payment belongs to, and the `fbp`/`fbc` saved there are the freshest ones.
- **Consent.** Everything, browser and server, only after **Accept**, in either consent mode - or, with `NEXT_PUBLIC_CONSENT_NOTICE_REGION=eu`, for a visitor outside the countries asked who has not answered (granted by default, see "The cookie notice" above). The banner then names Meta, and the consent cookie's version becomes `3`. Decline revokes the pixel, deletes `_fbp` / `_fbc`, and the first-party withdrawal (`/api/analytics/consent`) erases the identity saved on any checkout and suppresses a queued `Purchase`.
- **What the server sends.** `_fbp`, `_fbc`, the IP address and the browser as they are; the email address and the user id SHA-256 hashed (trimmed, lowercased); never a name or anything about websites or articles. The token never leaves the server and is never logged (failures log only `http_<status>`).
- **Purchase delivery.** Queued in `meta_purchases` (migration 0095), delivered at once and retried by the five-minute `paid-acquisition-deliver` job, for 72 hours; the queued identity is erased once the event is decided. Migration 0095 marks every workspace that had already paid as `legacy`, so no old sale is sent.
- **Addresses.** The pixel reports `location.href` and `document.referrer` itself and cannot be told to clean them. So on a page whose address, or same-site referrer, carries anything `lib/site-analytics.ts` would remove (a query parameter other than the campaign tags and `fbclid`, a fragment, an invitation token, a record id, `/admin`), the pixel sends nothing. Server events always carry a clean address.
- **No automatic events.** `autoConfig` is off (no button clicks or page metadata) and `disablePushState` is on (no page view of Meta's own on in-site navigation).
- **CSP.** `connect.facebook.net` (script, connect) and `www.facebook.com` (connect) are allowed only while the pixel is configured. Server events need no CSP.

### Owner setup

1. **Vercel** (Production): `NEXT_PUBLIC_META_PIXEL_ID` = the Pixel ID (digits only; not a secret) and `META_CAPI_TOKEN` = the Conversions API access token (a secret: Vercel only, never in Git or chat). Redeploy.
2. **Events Manager** > Data sources > the pixel > Settings: keep **Automatic advanced matching** OFF. It reads every form field in the browser; the server already sends the hashed email address where it is known, and only after Accept.
3. **Test**: set `META_TEST_EVENT_CODE` = the code shown under **Test events** (for example `TEST11921`) in Vercel Production and redeploy. Server events then show under Test events. Open `https://www.repget.com` from there and press **Accept**: `PageView`; open Pricing: `ViewContent`; run the free audit: `Lead` (browser and server); sign up with a new address: `CompleteRegistration`; start a trial: `InitiateCheckout`, then `StartTrial`. A `Purchase` follows the first real payment. **Remove `META_TEST_EVENT_CODE` and redeploy when the test is done**, or live events stay marked as tests.
4. Decline in Footer > Cookie settings: the `_fbp` cookie disappears and nothing more is sent to `facebook.com/tr`.
