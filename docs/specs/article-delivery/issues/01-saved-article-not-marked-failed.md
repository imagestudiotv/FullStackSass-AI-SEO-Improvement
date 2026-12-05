# 01 · A saved article is never marked failed

Status: in progress
Base: `main` at `261d0c52` (after #219 and #218). Branch `fix/saved-article-not-failed`.
Coordination: the other active RepGet session confirmed on 5 Dec 2026 that none of its work touches these files.

## Problem

The article job (`src/inngest/functions/generate-article.ts`) saves the article in `save-article`, then:
- asks for publication (`auto-publish`);
- emails the team;
- sends the customer's ready notice (`notify-ready`);
- emails the first article;
- may end a free trial.

If any later step fails on every attempt, Inngest runs the job's `onFailure`. Before this change, that:
- marked the **saved** article `failed`;
- told the customer **"An article could not be written"**;
- showed **"We could not write this one"** with **Try again** on the article page. Try again writes the whole article again.

The slot correctly stayed used ([ticket 02 of article-allowance](../../article-allowance/issues/02-article-slot-used-on-delivery.md)), but everything else said the opposite of what happened.

## What the code has today, and what it does not need

- **The publish job** (`publish-article.ts`) already handles its own failures correctly. It writes a `failed` row in `publish_logs` (shown in the article's publishing history) and the error on the article, tells the customer "An article could not be published", and does not touch the status. Nothing changes there.
- **The dispatch claim** (`lib/publishing/dispatch.ts`) keeps one revision from going out twice and checks the review gate and the exact approved revision at every attempt.
- **A successful publish clears `articles.error`**, whether from the publish job or a Publish press.
- **Steps that already catch their own errors** and never fail the run: `first-article-release`, `notify-team` (`emailTeamArticleHeld`), `email-first-article`, `end-free-trial`.
- **The steps that can throw after the save:**
  - `auto-publish`: `inngest.send`, the plugin nudge, its reads;
  - `notify-ready`: `notify`.

## The change

1. **Was the article delivered?** `onFailure` reads the article's status.
   - `save-article` is the only step that moves an article out of `queued`/`generating`, in the transaction that uses its slot.
   - **Not delivered** (still `queued`/`generating`, `failed` by an earlier `onFailure`, or deleted): exactly as before. Mark it `failed`, return the unused slot, and say "could not be written".
   - **Delivered** (anything else): see 2.
2. **After delivery, `onFailure` leaves the article as saved**, with its slot used, and records what failed. The recovery is **resumable and idempotent** (review of #221): each part is done unless it already is, and the failure is marked handled only after the last part succeeded. Run again after stopping anywhere, it finishes what is left; run again after finishing, it does nothing. The parts:
   - record the failure (`afterDeliveryRecord`: `pending`);
   - add the history entry, unless one for this failure exists;
   - write the notice, which must actually be written (see 3);
   - mark it handled: `told` (publishing; still shown on the article) or `sentAgain` (the ready notice; not shown).

   Stopped between a notice written and its mark, the next run writes the notice again: at least once, never zero.
   - **The publish request failed:**
     - `articles.error` = "Publishing could not be requested: …";
     - a `failed` row in `publish_logs` (the publishing history shows it);
     - the notice "An article could not be published" ("It is written and saved. Open it to publish it.").
     - The retry is Publish on the article page: no rewrite, no slot, and every publishing gate as it is.
   - **The ready notice failed:**
     - `articles.error` = "The article-ready notice could not be sent: …";
     - the notice is sent once more from `onFailure`;
     - only once the notice is actually written, the record becomes "Sent again after: …", which the page does not show.
3. **`notify()` answering `false` is a failure where recovery depends on it.** `notify()` is best-effort: it never throws, and answers `false` when the notice was not written (`lib/notifications/create.ts`).
   - `notify-ready` throws on `false`, so Inngest retries it and `onFailure` then recovers it.
   - The recovery throws on `false` instead of marking anything handled.
   - Only an explicit `false` counts. `notify()` and its other callers are unchanged, including the not-delivered "could not be written" notice, which stays best-effort.
4. **The two steps name their operation** in the error they throw (`lib/articles/after-delivery.ts`: `afterDelivery`, `afterDeliveryOperation`).
   - The name travels in the message, because Inngest serialises errors.
   - Step ids are unchanged, and Inngest still retries them: a retry replays the saved steps and runs only what was left.
5. **One publication request per run.** `auto-publish` sends `article/publish.requested` with the id `article-publish:<generation event id>`, so a retry after a lost answer is dropped by Inngest. The dispatch claim still guards the revision.
6. **The article page shows the failed operation.**
   - The server classifies `articles.error` (only the kind reaches the browser, as for generation failures).
   - A saved article shows a warning: "Saved, not published", or "Saved and ready" with "We could not send you the notice that it was ready".
   - Both are in the six languages of `lib/i18n/messages.ts`.
   - No "could not write" and no Try again; Publish stays.

No migration. No new status. Allowance and approval rules unchanged.

## Not changed, noted

- A rewrite of a published article that fails before its save still marks it `failed`, as before. The previous text stays in its versions. Regression ticket: [02](02-rewrite-failure-marks-published-article-failed.md) (#220).
- If a person requeues the article while a finished run's later step is still retrying, that run's `onFailure` sees `queued` and treats it as not delivered. This was the case before too. Regression ticket: [03](03-requeue-during-late-retries.md) (#220).
- Customer notices are English, as every `notify` title is today.

## Tests

`generate-article.allowance.test.ts`:
- **Failure before saving:** `failed`, the slot returned, only "could not be written", no version, no publish log.
- **Publication request failing on all three attempts:**
  - a draft, the slot used, one version, outline and body paid once;
  - the same request id on every attempt;
  - `onFailure` twice gives one `publish_logs` row and one "could not be published" notice;
  - the stored error is classified `publish_request`.
- **Ready notice not written (`notify` answers `false`, its real contract) on all attempts:**
  - `notify` answers `true` by `onFailure`: one ready notice, recorded as sent again, the page shows nothing;
  - `notify` keeps answering `false`: every `onFailure` throws, it is never recorded as sent, the article stays a draft, nothing says it was not written; when `notify` answers `true` again, the notice goes once.
- **Recovery stopped after recording, before the history entry** (the entry blocked once): the next recovery adds it and tells, once.
- **Recovery stopped after the history entry, before the notice** (`notify` `false`): the next recovery tells, without a second entry.
- **Repeated recovery after success:** no further history entry or notice.

`article-editor.render.test.ts`: each warning's text, Publish present, no "could not write", no Try again. A failed article keeps its writing failure.

`after-delivery.test.ts`: naming and reading back.

## Separate tickets (not this PR)

- [Reproduce Partner Network placement loss in the link-checking fallback](../../article-links/issues/01-reproduce-placement-loss-in-link-fallback.md)
- [Consolidate publishing decisions, same behaviour](../../publishing/issues/01-consolidate-publishing-decisions.md)
