# 02 · An article slot is used when the article is delivered

Status: in progress
Depends on: [01 · Article spending in one place](01-article-spending-in-one-place.md), branch `refactor/article-quota-boundary` (not merged when this started). This branch, `feat/article-slot-on-delivery`, is stacked on it; merge 01 first.

- **Base:** `refactor/article-quota-boundary` at `ded59004`, itself on `main` at `95a0b467`. `main` has since moved to `8195e5a0` (PR #217, Network): no file this ticket touches changed there.
- **Kind:** behaviour change, decided by the owner on 5 Dec 2026.
- **Coordination:** the other active RepGet session confirmed on 5 Dec that none of its running or queued work touches these files.

## The owner's decision

> A customer should use one monthly article slot only when generation produces a complete, usable article that is successfully saved and accessible to them. Research, an outline, or a placeholder article does not count as a delivered article. If generation ultimately fails before delivering the article, return the monthly article slot.

## What changes, and what does not

**Before (01's recorded behaviour):** the first paid call that succeeded, or ended ambiguously, used up every reservation of the run. With research on, that was the research; otherwise the outline. A run that failed after that kept the customer's slot used.

**After:**

| Moment | The customer's monthly slot (`articles:<websiteId>`) |
|---|---|
| Admission | reserved, under the website's lock, as today: concurrent requests cannot exceed the allowance |
| Research, format, outline, body, checks, pictures (any paid call) | still held, and checked before each call (a slot given back meanwhile is re-taken or the call refused); **never used up by the call** |
| The article is saved (`save-article`) | used up (`consumed`, outcome `delivered`), **in the same transaction that saves the article** |
| A later step fails (pictures already in, notification, publishing, emails) | stays used: the article was delivered |
| The run fails for good before the save | given back once (`released`, reason `article_not_delivered`), by `onFailure` |

**The success boundary** is the `save-article` step's transaction: the article's text, status (`draft`) and first version commit there, and from that moment the customer can open it. Approval, the team's review, publishing and notifications come after it and are not needed for the slot to count.

**Not the customer's slot, so unchanged:** the other reservations a run may carry are RepGet's own cost limits, not an article the customer is owed:

- `free-articles:global`: free articles started per day, across every account;
- `article-rewrite:<websiteId>`: rewrites per website per day;
- `article-auto-retry:<websiteId>`: automatic retries of a failed article (`AUTO_RETRIES` counts the ones that reached a paid call).

They keep the rule from 01 (used up by the first paid call that succeeded or may have been billed). Changing them would change what bounds RepGet's AI spending, which the decision does not ask for.

**Provider costs stay recorded.** Every paid call still writes its usage event (`track`), and returning a slot deletes nothing. The article job never touches the credit wallet (`creditLedger`), so nothing there is refunded or charged.

## A retry needs a slot again

Under 01, a failed article usually kept its slot used, so trying it again (a person's "retry", or `retryFailedArticle`) took only a rewrite slot. Now a failed article has given its slot back, so a retry that delivers it must use a slot again, or the article would be delivered without one. `requeueArticle` therefore looks at the article's own slot rows (key `articles:<websiteId>`, by `subject_id` or `metadata.articleId`):

| The article's own slot | The retry |
|---|---|
| used (`consumed`, any outcome, including `legacy`) | takes no monthly slot (it was paid for), as before |
| still reserved (a run that died without `onFailure`, taken over after `STALE_CLAIM_MS`) | carries that reservation into the new run |
| given back (`released`) | reserves one again, under the current period's rule; refused with the allowance message when the month is full |
| none (written before the ledger, or a translation) | takes no monthly slot, as before |

The new slot row has operation `article.generate`, no `subject_id` (the unique index allows one per article per operation, and the original row keeps it) and `metadata.articleId`, so the baseline, the pace and the reconciliation reports still see it as this article's. A lost claim gives back only the reservations this request made, never a carried one.

## Things noted, not changed here

1. **The abandoned-reservation sweep** releases a reserved row with no spend-started marker 6 hours after it was created. Under 01, the first paid call set that marker; the customer's slot no longer gets one. A run still going after 6 hours re-takes its slot at its next paid call or at the save (or is refused if the month filled up meanwhile), so the allowance is never exceeded. Runs take minutes, so this is an edge.
2. **`onFailure` marks a saved article "failed"** when a later step (publishing, notification) fails on every attempt. The slot correctly stays used, but the customer sees "failed" on an article that was written. This predates the ticket; it needs its own decision.
3. **Past articles are not changed.** Rows consumed under the old rule stay consumed. No bulk refund, no production data change.

## Tests

`src/inngest/functions/generate-article.allowance.test.ts` (01's characterisation file) changes its expected allowance outcomes where the policy changes them, keeping every case; 01's commits remain the historical baseline. Added:

- research off and on: failure after research, at the outline, at the body, at a later paid step; success;
- success after a temporary failure (retry with cached steps); exhausted retries and `onFailure` run twice;
- a saved article followed by a notification or publishing failure;
- duplicate execution of the same event (two runs) and a returned slot used again by another article;
- retries of a failed article: a slot taken again, delivered once, refused when the month is full, a carried reservation, a lost claim;
- the owner's organization on every row, for an invited editor's article;
- the provider's usage events survive a returned slot; the credit wallet is untouched;
- real Postgres: concurrent requests and deliveries consume no more than the allowance (CI runs it).

## Checks

`npx next typegen`, `npx tsc --noEmit`, `npm run lint`, the affected `vitest` files, the full suite, and CI on Node 22 with Postgres (`REQUIRE_TEST_POSTGRES=1`).

## How to work

- Never merge or deploy from this session; merging `main` needs the owner's explicit "merge".
- No production data is read or changed by this work.
