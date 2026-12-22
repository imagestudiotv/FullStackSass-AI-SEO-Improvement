# Lifecycle emails

Automatic emails that keep customers informed about their account, billing,
articles and videos. Sent with Resend (`src/lib/email/send.ts`) and Inngest; no
other service. Every email exists in English, Spanish, French, Italian and
German (formal address), in the person's language: the one chosen in
Settings, else their browser's at sign-up, else English.

## Switching them on

They are **off** until an administrator switches them on: **Admin -> Emails**
(`/admin/emails`). Deploying sends nothing. While off nothing is sent and
nothing is logged; once on, they follow what happens from then on (plus
reminders still due, such as a trial ending tomorrow). The same page
shows what was sent, skipped (and why) and failed in the last 30 days.

Not affected by the switch: sign-in codes, invitations, feedback replies, the
administrators' own emails and the existing 1,000-views video email.

## The emails

| Email | Sent when | Type |
| --- | --- | --- |
| Welcome | Right after sign-up (Better Auth hook, `src/lib/auth.ts` -> `lifecycle-signup` job) | Essential |
| Setup reminder | 3 hours after sign-up, if the person still has no website (re-checked then; never for someone invited to a shared site) | Tips and reports |
| Confirm your email | 1 hour, then 24 hours, after sign-up, if the email is still not confirmed and the website they added has no plan, no Free and no checkout yet (re-checked each time; lifecycle-confirm-reminder). A button to sign-in, then the plan step, which sends a fresh code | Essential |
| Trial started | A website's subscription becomes `trialing` (Stripe or PayPal), on any trial; the words describe the 3-day free trial | Essential |
| Fingers crossed (trial, day 2) | Hourly job: trialing (any trial), not cancelled, started 24-48 hours ago (re-checked at send time); "{domain} has started its journey with RepGet" plus its first real figures (articles written, articles live, topics planned - only non-zero ones); once per subscription | Tips and reports |
| Trial ends tomorrow: continue growing | Hourly job: trialing, not cancelled, stored trial end within 24 hours (re-checked at send time). The billing facts (end date, plan starts and first payment is taken, change or cancel in Billing before then) plus "Continue growing with RepGet": a link from a relevant site in the partner network, plus - only for a plan whose /pricing card lists visibility perks (Scale; not Launch, nor Grow since 2026-11-24) - a blog post about the business and a mention on RepGet's social channels | Essential |
| Trial ended | `trialing` -> ended, without the customer having cancelled first | Essential |
| Welcome to your plan | The subscription's first payment of real money (Stripe `invoice.paid`, PayPal `PAYMENT.SALE.COMPLETED`) | Essential |
| Payment failed | The subscription becomes `past_due` / `unpaid`; once per billing period | Essential |
| Cancellation confirmed | Set to cancel at period end (with that date), or ended at once from a paid plan | Essential |
| First article ready | Once per website, when the customer can open and read its first article: as the writing ends, or with the team's approval when it was held (`emailFirstArticleReady`). Never for a website that already has another article, nor a rewrite. The button goes through sign-in to that article | Tips and reports |
| Article live | An article goes live (publish job or WordPress plugin report), once per article, with its URL | Tips and reports |
| Article not published | Publishing fails for good (publish job's last retry, or the plugin reports a failure); at most one a day per website | Essential |
| Free: publish an article to get new ones | A Free website has 2 written articles that are not live yet, so the daily run starts nothing new (lib/plans/free-publish-hold.ts); once per hold, re-checked at send time. Explains how to restart: publish one, or paste its link on the article page | Essential |
| Video passed 500 views | The daily video follow-up sees 500+ (and under 1,000) views; once per video | Tips and reports |
| Referral reward | Referral credits are added to the referrer (`convertReferral`) | Essential |
| Weekly summary | Monday 08:00 UTC, workspaces on a plan or a trial that published something that week; only non-zero real figures | Tips and reports |
| Win-back offer | About 2 days after a subscription the customer LEFT has ended (a trial cancelled or ended without a plan, a paid plan set to cancel, or ended at once from active; never an unpaid plan ended by the provider) - queued by `emailsAfterSubscriptionSync`, sent by the `lifecycle-winback` job after re-checking that it is still ended and the owner has no subscription running anywhere; once per PERSON ever. 20% off the first payment of a restarted Starter/Launch/Grow/Scale plan plus 100 credits after that payment (see below). Only while `WINBACK_OFFER_ENABLED=1` | Tips and reports |
| Monthly banner | The 1st of each month, 09:00 UTC, while Admin -> Monthly banners is on: each active website (paid, trial, Free with a confirmed account) gets a free banner made from its own name, colours and words, and its owner this email with the picture and a button to the banner page; once per website and month (docs/monthly-banner.md) | Tips and reports |

The trial emails (`trial_started`, `trial_progress`, `trial_ending`) go to every
trial since 2026-11-13, when the 3-day free trial replaced the free articles
(before, the first two went to free-articles trials only); their words describe
the 3-day trial. Legacy 30-day free-articles trials still running get them too.

Billing emails are decided in one place for both providers: after
`syncProviderSubscription` commits, from the row before and after the change
(`emailsAfterSubscriptionSync`). A subscription not attached to a website (a
deleted site, a trial replaced by a plan) emails nobody. Stripe may also
send its own receipts and failed-payment emails; ours link to the app's
Billing page.

## The win-back offer

`src/lib/billing/winback-offer.ts` (rules), `src/lib/billing/winback.ts` (credits).
RepGet has no pause feature, so "leave or pause" means a subscription that ended.

- **Discount**: 20% off the first payment of a restarted Starter, Launch, Grow or Scale
  plan, monthly or yearly; never the Grow + Visibility bundle. Applied by the
  server at checkout (`automaticOffer` in `src/lib/billing/checkouts.ts`) for an
  account one of whose owners was **sent** the win-back email; one use per
  account (a completed checkout carrying `offer: "WINBACK"`), never stacked:
  while REPGET is on, the plan gets REPGET's launch price instead (40% off
  every payment, docs/plan-catalog.md) and the 20% is not applied (the 100
  credits still are, below); a checkout carrying either has no promotion-code box,
  so no partner code on top. Stripe: coupon `WINBACK20` (20% off, once,
  Launch/Grow/Scale products) and `WINBACK20_STARTER` for Starter, made by `scripts/stripe-setup.mjs`. PayPal: the
  offer plans' intro cycle, priced per subscription at 80%; a plan without
  offer plans is card-only for it.
- **Credits**: 100 credits when that restarted plan's first payment for money
  goes through (Stripe `invoice.paid`, PayPal `PAYMENT.SALE.COMPLETED`), through
  the credit ledger with the key `winback-bonus:<userId>`: once per person, safe
  under retried or simultaneous webhooks. Also when REPGET won at checkout: a
  plan restarted with REPGET, by an account whose owner was sent the win-back
  email BEFORE that checkout, gets the 100 credits too (the email promised
  them). That restart uses the win-back up: no win-back discount afterwards.
- **Switch**: `WINBACK_OFFER_ENABLED=1`. Off, the email is not sent and no
  checkout carries the coupon. Turn it on only after `WINBACK20` exists in Stripe.
- Billing and the onboarding plan step say "Welcome back: 20% OFF applied" while
  it applies (`WINBACK_OFFER_CODE`, `src/lib/i18n/offer-code.ts`).

## How it works

- `src/lib/email/lifecycle.ts` - `sendLifecycleEmail`: kill switch, then a
  **claim** (a `lifecycle_emails` row, unique on scope + kind + dedupe key,
  inserted before sending, so retries send once; a failed one is retried up
  to 3 times), the recipient (a person, or a workspace's owner), the
  preference, the send, the outcome. Never throws.
- `src/lib/email/lifecycle-copy.ts` - the words (5 languages) and templates.
  Which kinds are essential is fixed here (`ESSENTIAL`).
- `src/lib/email/lifecycle-triggers.ts` - one function per moment.
- `src/inngest/functions/lifecycle-emails.ts` - sign-up (welcome, wait, reminder),
  win-back (wait 2 days, then send),
  hourly (trial day 2, trial ending), weekly summary.
- Unsubscribe: every tips-and-reports email has a signed link
  (`unsubscribe-token.ts`, HMAC with `BETTER_AUTH_SECRET`, no expiry) to
  `/unsubscribe/<token>` and a one-click `List-Unsubscribe` header
  (`POST /api/email/unsubscribe`). Also a switch in **Settings -> Emails**.
  Stored in `email_preferences` (no row = everything on).
- Tables: migration `0082_lifecycle_emails`.

## Adding an email

1. Add the kind to `LIFECYCLE_KINDS` and `ESSENTIAL`, its data to
   `LifecycleEmail`, its words to `LIFECYCLE_COPY` in all five languages, and
   its case to `parts()` (`lifecycle-copy.ts`). `lifecycle-copy.test.ts`
   fails until every language has every sentence.
2. Add a trigger in `lifecycle-triggers.ts` that reads its facts from the
   database and calls `sendLifecycleEmail` with a dedupe key that makes it
   one of a kind (an id, a period, a week). Call it right after the thing it
   reports is recorded; never change what the caller does.
3. Add its label to `KIND_ADMIN` (`src/app/admin/emails/page.tsx`) and a row
   to the table above.
