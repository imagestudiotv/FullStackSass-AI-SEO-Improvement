# 03 · A requeue during a finished run's late retries is treated as not delivered

Status: ready-for-agent (reproduce first; the fix needs a decision on how a run knows it delivered)
Recorded: 5 Dec 2026, disclosed in [01 · A saved article is never marked failed](01-saved-article-not-marked-failed.md) (#221) as not changed there.

## What happens

1. Run A saves the article (`draft`, its slot consumed).
2. A step after the save fails, for example asking for publication. Inngest retries run A with backoff.
3. Meanwhile a person presses Rewrite (or Try again). `requeueArticle` claims the row: it is a `draft`, not `queued`/`generating`. It sets `queued` and enqueues run B. The function's concurrency key (`event.data.articleId`, limit 1) makes B wait for A.
4. Run A's last attempt fails, and its `onFailure` reads the status to decide whether it delivered (#221). It finds `queued`, set by B's requeue, and so treats A as not delivered. It then:
   - marks the article `failed`, over run B's queued claim;
   - calls `returnUndelivered`. A's slot is already consumed, so nothing changes;
   - says "An article could not be written".
5. Run B then starts on an article marked `failed`. The likely outcome is that B writes and saves it normally. Until then the customer sees "failed", for an article that was delivered and is being rewritten.

The window is the length of run A's remaining retries, usually seconds to minutes. Before #221, run A's `onFailure` marked the article failed in every case. This is not new, but #221's "was it delivered?" check depends on the status, and this case defeats it.

## This ticket

1. **Reproduce it with a test**, in the harness of `generate-article.allowance.test.ts`:
   - run A saves the article, then fails at `auto-publish` on its attempts;
   - before A's `onFailure`, `requeueArticle` for the same article;
   - then A's `onFailure`;
   - record the status, the notice, run B's event, and both runs' reservations.
2. **Choose a signal for "this run delivered" that a later requeue cannot overwrite.** For example:
   - `onFailure` compares the article's latest `article_versions` row with the run's start;
   - `save-article` records the run's event id on the row (needs an additive column and a migration, done by hand before merge);
   - or `onFailure` only acts on the row `where status in ('queued','generating')` **and** the row's claim belongs to this run.

   Decide with the owner; prefer no migration if a reliable signal exists.
3. **Fix it in its own commit**, with the reproduction as the regression test.

Must keep:
- the allowance (A's slot consumed once; B's reservations its own);
- the approval of the exact revision;
- every publishing gate;
- #221's outcomes for every other case.

## Out of scope

The failed-rewrite status ([02](02-rewrite-failure-marks-published-article-failed.md)).
