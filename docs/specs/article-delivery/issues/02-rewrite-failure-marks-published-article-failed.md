# 02 · A failed rewrite marks a published article "failed"

Status: ready-for-agent (regression test first, then the owner decides the outcome)
Recorded: 5 Dec 2026, disclosed in [01 · A saved article is never marked failed](01-saved-article-not-marked-failed.md) (#221) as not changed there.

## What happens today

1. A customer rewrites an article that is already delivered: a draft, or published on their website.
2. `requeueArticle` claims the row and sets its status to `queued`. `build-brief` then sets `generating`.
3. The rewrite fails before its `save-article`, on every attempt: the provider refuses, the plan is cancelled, the body times out.
4. The job's `onFailure` sees `queued`/`generating` and treats it as an article never delivered. It:
   - marks it `failed`;
   - says "An article could not be written";
   - shows "We could not write this one" with Try again.

But the article was delivered before the rewrite. Its previous text is still in `bodyHtml` and its versions, and it may be live on the customer's site. "failed" hides that: the editor treats a failed article differently (`article-editor.tsx`, `status === "failed"`), and the publishing paths read the status.

**The allowance is already right.** The original slot stays consumed. The rewrite takes only the rewrite slot (`article-rewrite:<site>`, a RepGet cost limit), so no monthly slot is involved.

## The question for the owner

After a failed rewrite of a delivered article, what should it show?
- the status it had before the rewrite (`previousStatus` is already in the job's event data; the outbox uses it when a dispatch is given up); or
- a separate "rewrite failed" state over the unchanged article.

And what is the customer told ("The rewrite could not be finished; your article is unchanged")?

## This ticket

1. **A regression test through the job's public surface** (the harness in `generate-article.allowance.test.ts`):
   - a delivered article (published, with a `publish_logs` row);
   - a rewrite via `requeueArticle`;
   - every attempt fails before saving, then `onFailure`;
   - record what the status, the notice and the editor show today.
2. **Then the change the owner chooses, in its own commit.** That test changes its expectation; the earlier commit keeps today's behaviour as the baseline.

Must keep:
- the allowance (no monthly slot for a rewrite; the rewrite slot as today);
- the approval of the exact revision;
- every publishing gate;
- a never-delivered article's failure exactly as #221 leaves it.

## Out of scope

The requeue-during-late-retries case ([03](03-requeue-during-late-retries.md)). The publishing decisions refactor ([publishing 01](../../publishing/issues/01-consolidate-publishing-decisions.md)).
