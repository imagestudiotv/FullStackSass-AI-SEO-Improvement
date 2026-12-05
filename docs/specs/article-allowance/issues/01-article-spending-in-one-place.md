# 01 · Article spending in one place, same behaviour

Status: ready-for-agent
Blocked by: nothing in code. See "Before you start".

- **Base:** `origin/main` at `95a0b467a8fb8affc23dde0015d122e518060f34` (4 Dec 2026). Branch `refactor/article-quota-boundary`, worktree `worktrees/article-quota-boundary`.
- **Kind:** behaviour-preserving refactor. No change to what a customer is charged, when, or what they get back.
- **Source:** AI Hero architecture review of main at `95a0b467`, candidate 2 (`review-reports/2026-12-05/aihero-article-improvement/`). The review gave hypotheses; this ticket records what was checked against the code.

## Problem

Each paid step of the article job (`src/inngest/functions/generate-article.ts`) decides for itself how to pay:

- **22 call sites.** 20 call `paidCall(reservations, …)` and 2 call `paidCall(undefined, …)` (the `article-format` step, lines 508 and 519).
- **30 copies of one guard.** `requireEntitledForSpend(brief.websiteId, { freeArticles: true })` is written out 30 times. Nine steps also call it before the paid call itself: research (lines 435, 447, 471), `article-format` (503) and the evidence steps (712, 728, 748, 764, 780).
- **The rule is implicit.** Which calls use up the run's allowance, and which deliberately do not, is visible only by reading every step.

A wrong choice at one site changes what a failed article costs the customer, and no test would notice in most of these steps.

## What happens today (keep all of it)

**Reservation rows** live in `spend_reservations`, through `src/lib/billing/spend-quota.ts`. This is allowance capacity, not the credit wallet: the article job never touches `creditLedger` or `src/lib/credits/spend.ts`.

**Admission** reserves before the job exists, in the same transaction as the article row and the outbox job.

| Path | Code | Reserves |
|---|---|---|
| New article | `queueArticleForCalendarItem`, around line 1918 | `articles:<websiteId>` (monthly allowance; window = billing period). Free articles also take `freeArticlesDailyRule()`. |
| Rewrite | `requeueArticle` | `article-rewrite:<websiteId>` (24 h) |
| Automatic retry | `requeueArticle` | the rewrite slot plus `autoRetryKey(websiteId)` |

- **Payer.** The payer is the website owner: `articleAllowanceRule().organizationId` comes from `websites.organizationId`, and `ownerOf()` does the same for requeues.
- **Job identity.** The job id is `article-generate:<first reservation id>`, and the reservations travel in `event.data.reservations`.

**In the job**, every `paidCall(reservations, …)` does this:

1. Run `beforeSpend` (the entitlement guard). A refusal throws `NonRetriableError` before anything is marked.
2. `holdReservation` for each reservation. A released row is re-taken, or the call throws `QuotaExhaustedError`.
3. Mark spend started (the spend-started marker).
4. Make the provider call.
5. Afterwards:
   - **Success:** every reservation is `consumed` ("paid").
   - **Ambiguous failure** (timeout, unknown error): every reservation is `consumed` ("ambiguous").
   - **Provable refusal** (an Anthropic API status error, `QuotaExhaustedError`, or `notBilled`): the marker is cleared and the reservation stays `reserved`.

**Consequences:**

- The first paid call that succeeds or ends ambiguously uses up every reservation of the run. `consumed` is final.
- **With research on**, that first call is the research search plan (`research-search-plan`), before any outline.
- **With research off**, it is the outline (`write-outline`).
- `article-format` pays with **no** reservation, so it never uses one up. Its comment (lines 494–498) says the slot "is given back … until the writing itself has been paid for", which is true only with research off. See "Separate items".
- **Swallowed errors.** The research, image, block and banner steps catch their own errors, including a refused guard or `QuotaExhaustedError` inside them. The run carries on, and the next guarded step refuses.

**Cleanup:**

- `onFailure` marks the article failed, calls `releaseUnspent(reservations, "job_failed_before_spend")`, and notifies `event.data.organizationId`.
- The outbox give-up path (`giveUpOn`, `src/lib/jobs/outbox.ts:296`) releases with `"dispatch_failed"` and restores or fails the row.
- A lost requeue claim releases with `"already_running"`.
- A release never frees a row whose spend had started: that row becomes `consumed` ("ambiguous") instead.

## Before you start

1. **Check the base.** `git fetch origin main`. If `main` has moved past `95a0b467`, list what changed under `src/inngest/functions/generate-article*`, `src/lib/billing/`, `src/lib/jobs/outbox*`, `src/lib/usage.ts` and `src/lib/articles/`. If anything there changed, stop and report it before rebasing.
2. **Coordination.** As of 5 Dec, no open PR, active branch or worktree has unmerged changes to these paths. If another session claims them later, that work lands first and this ticket starts again from the newer `main`.
3. Run nothing against production, Vercel or shared databases. PGlite only. Providers are faked as the existing job tests fake them.

## The change

1. **Characterisation tests first, against today's code, in their own commit.** They must pass on `95a0b467` unmodified.
2. **Then the refactor, in its own commit.**
   - The job gets its paying from **one place per run**, built once from the run's reservations and website. It offers two things:
     - pay using the run's allowance (today's `paidCall(reservations, …, { beforeSpend: guard })`);
     - pay **without** using the allowance, for `article-format` only (today's `paidCall(undefined, …)`), named so the exception is visible where it is used.
   - The guard (`requireEntitledForSpend(websiteId, { freeArticles: true })`) is written once, inside that place.
   - The nine steps that check before their paid call today keep that check, through the same place. Dropping it would change behaviour when no paid call follows, or when the step's own `catch` would swallow the refusal.
   - The `paid:` callbacks given to `planArticleBlocks`, `writeBanners` and the image calls use the same place.
   - Where it lives: next to the job, in `src/lib/articles/`, or as a local function in the job file. The implementer chooses. It must not be a new generic module in `src/lib/billing/`: `spend-quota.ts` is already the generic layer and stays as it is.
3. **Nothing else moves.** Admission, `onFailure`, the outbox and the step bodies keep their logic. Only how each paid step pays changes.

## Public test surface

**The article generation job as Inngest runs it.** Admit the article through `queueArticleForCalendarItem` or `requeueArticle`. Run `generateArticle`'s handler with a memoising step (the pattern in `generate-article.test.ts:405`). On failure, run its `onFailure`. Do all of this on PGlite, with the provider modules faked.

Assert on `spend_reservations` rows (`state`, `spend_outcome`, `release_reason`, `organization_id`), the article's `status`, and the `notify` target. Never assert that the new code calls a helper.

Put the tests in a new file, `src/inngest/functions/generate-article.allowance.test.ts`, reusing the existing seeds (`seedWebsite`, `seedCalendarItem`).

## Acceptance criteria

1. **Characterisation matrix, research off and on** (`vi.stubEnv("ARTICLE_RESEARCH_MODE", "on")` plus `ARTICLE_RESEARCH_WEBSITE_IDS`):
   | Case | Reservation ends up |
   |---|---|
   | a. First allowance-paying call refused by the provider (529), then `onFailure` | `released`, reason `job_failed_before_spend` |
   | b. First allowance-paying call times out, then `onFailure` | `consumed`, `ambiguous` |
   | c. Outline succeeds, body fails, then `onFailure` | `consumed`, `paid` |
   | d. Research on: research succeeds, outline refused, then `onFailure` | `consumed` (today's behaviour, recorded, not approved) |
   | e. Only `article-format` spent, then the outline is refused | `released` |
   | f. Entitlement lost between attempts: `build-brief` cached, plan made inactive, retry | the guard refuses before any paid call; job fails non-retriably; `released` |
   | g. Retry with cached steps after a refusal | the cached steps are not paid again, and the reservation outcome is the same as a single run |
   | h. Free article | both the allowance and the free-articles daily row behave together as in a–c |
   | i. Automatic retry (`retryFailedArticle`) | the rewrite and auto-retry rows behave together as in a–c |
   | j. `onFailure` run twice | the same final states, with no extra rows |
   | k. Invited-editor case | every reservation row's `organization_id` and the failure notice are the website owner's, never the actor's |
2. **Each new test proven able to fail.** For every row a–k, record in the PR one deliberate break that makes it fail. Examples:
   - make a research step pass `undefined`;
   - make `article-format` pass the reservations;
   - skip `releaseUnspent` in `onFailure`;
   - use the event's organization instead of the owner.

   Revert the breaks; they are not committed.
3. **Step ids pinned.** For each run in the matrix, a test records the ordered step ids the run actually executed. Steps are conditional, so each run executes a subset of the 34 ids below, and `body-image-N` is numbered. The refactor commit leaves those recorded sequences unchanged.
4. **Counts in the job file after the refactor.**
   - No direct `paidCall(` call in `generate-article.ts`.
   - `requireEntitledForSpend(` appears at most once in the job's paying code.
   - `article-format` visibly uses the "without allowance" way.
5. **Files that do not change:** `spend-quota.ts`, `src/lib/jobs/outbox.ts`, `src/lib/billing/entitled.ts`, `src/lib/usage.ts`, and lines 1723–2192 of the job file (admission, from `REWRITES_PER_WEBSITE_PER_DAY` to the end: `generationJob`, `queueArticleForCalendarItem`, `requeueArticle`), along with the job's `onFailure`. Show this with `git diff --stat`.
6. **Existing tests pass with no edited assertions:** `generate-article*.test.ts`, `spend-quota.test.ts`, `outbox.test.ts`, `two-step-delivery.test.ts`, `free-articles.test.ts`, `pace.concurrency.test.ts`. The real-Postgres suites (`pace.concurrency`, `two-step-delivery.postgres`) must pass in CI.
7. **Checks:** `npx next typegen`, `npx tsc --noEmit` and `npm run lint` pass. CI is green on the PR.

The 34 step ids, in order:

`build-brief`, `research-policy`, `research-search-plan`, `research-sources`, `research-brief`, `article-format`, `site-voice`, `site-pages`, `write-outline`, `write-body`, `check-format`, `correct-format`, `recheck-format`, `check-evidence`, `correct-evidence`, `recheck-evidence`, `correct-remaining-evidence`, `check-final-evidence`, `choose-library-pictures`, `generate-image`, `describe-body-images`, `body-image-${n}`, `recommended-articles`, `add-internal-links`, `plan-visual-blocks`, `make-article-graphic`, `write-banners`, `save-article`, `first-article-release`, `auto-publish`, `notify-team`, `notify-ready`, `email-first-article`, `end-free-trial`.

## Out of scope

- **When the allowance is used up.** Research keeps consuming it. The `article-format` comment stays as written. Both wait for the owner.
- **Admission.** Moving `queueArticleForCalendarItem` or `requeueArticle` out of the job file, or changing payer lookup.
- **Shared modules.** `paidCall`, `spend-quota.ts`, the outbox, `entitled.ts`, `usage.ts`, free-article rules, pace.
- **The credit wallet** (`creditLedger`, `src/lib/credits/spend.ts`).
- **The job's surface.** Step id renames or reordering, memoised result shapes, event or job ids, notifications.
- **Product and data.** Prompts, models, prices, plans, switches, migrations.
- **Other review candidates.** The release decision (candidate 1) and the link keep list (candidate 3).

## Separate items (not this ticket)

1. **Owner question: when is the article's allowance used up?**
   - The contradiction:
     - `spend-quota.ts` says any spend uses it up ("a job that paid for an outline and then failed on the body has spent").
     - The `article-format` comment says the slot is given back until the writing is paid for.
     - With research on, research uses it up before writing.
   - Decide whether a failed outline after research should give the slot back.
   - Where research is on in production is unverified. The code defaults it to off. An October guide says on for all websites, but that is not evidence of the live setting.
2. **Possible defect, not reproduced (review candidate 3):** `stripUnverifiedLinks` (`src/lib/articles/internal-links.ts:207-221`) keeps no Partner Network placements. This needs its own ticket and a reproduction.

## How to work

- **Never push, open or merge a pull request from this session.** Merging `main` deploys to production and needs the owner's explicit "merge".
- **Commits on this branch:** first the tests, then the refactor, then any review fixes.
- **While working:**
  - Run `npx vitest run src/inngest/functions/generate-article src/lib/billing/spend-quota.test.ts src/lib/jobs/outbox.test.ts`.
  - Run the whole suite once at the end.
  - Run one heavy suite at a time: another session uses the same machine.
- **Evidence for the PR:**
  - the commands and results;
  - the a–k break results;
  - what was faked: providers, Inngest, notify, email;
  - that Node 24 was used locally while CI runs Node 22.
