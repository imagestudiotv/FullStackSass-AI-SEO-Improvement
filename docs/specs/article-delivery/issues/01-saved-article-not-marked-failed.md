# 01 · A saved article is never marked failed

Status: in review (#221, draft)
Base: `main` at `261d0c52` (after #219 and #218). Branch `fix/saved-article-not-failed`. `main` has since gained #222 (`release.ts`, admin pages), which touches none of these files.
Coordination: the other active RepGet session confirmed on 5 Dec 2026 that none of its work touches these files.

## Terms

- **Delivered** (an article): written, saved, its allowance used: `save-article` commits it, and its `spend_reservations` row is `consumed` with outcome `delivered` ([article-allowance 02](../../article-allowance/issues/02-article-slot-used-on-delivery.md)). Not the publishing sense, "delivered to the CMS" (`publish_logs.status = "published"`). Both senses are in the glossary's **Delivered** entry: GLOSSARY.md is added by #210 and is not yet on `main`. Code and tests in this ticket mean the article sense.
- **Recovery**: the part of the job's `onFailure` that runs for a delivered article (`deliveredButNotFinished`).
- **This run's save**: the moment `save-article` committed: the `consumed_at` of the run's article slot reservation (written with the app's clock in that transaction).
- **Sent since saved**: a dispatch of this article claimed at or after this run's save, and sent (delivered to the CMS, live or as a WordPress draft) and not `late`. It covers this run's article and later revisions of it. A publication of an earlier version does not count.
- **Exhausted**: a recovery that failed on both of Inngest's attempts, leaving its record pending.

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
   - **Not delivered** (still `queued`/`generating`, `failed` by an earlier `onFailure`, or deleted): exactly as before. Mark it `failed`, return the unused slot, and say "could not be written" (best-effort `notify`).
   - **Delivered** (anything else): the recovery, below.
2. **The recovery leaves the article as saved**, with its slot used, and says what actually failed:
   - **The publish request failed:**
     - `articles.error` = "Publishing could not be requested: …";
     - a `failed` row in `publish_logs` (the publishing history shows it);
     - the notice "An article could not be published" ("It is written and saved. Open it to publish it.").
     - The retry is Publish on the article page: no rewrite, no slot, and every publishing gate as it is.
   - **The ready notice failed:**
     - `articles.error` = "The article-ready notice could not be sent: …";
     - the notice is sent once more;
     - with it, the record becomes "Sent again after: …", which the page does not show.
3. **One recovery at a time per article, all or nothing** (owner, 6 Dec 2026, after the review of #221). The recovery is one transaction holding the article's row lock (`SELECT … FOR UPDATE`), and reads the row again under it:
   - **Overlapping recoveries** (Inngest retrying an attempt that timed out while it still runs, or a person's re-run) go one after the other; the second sees what the first did. One history entry, one notice.
   - **The lock is `FOR NO KEY UPDATE`**: it serialises recoveries and holds up writes to the article row, but not rows that only reference the article (a dispatch settling, history entries, version snapshots).
   - **Nothing to do** (and a pending record of this failure is cleared) when:
     - the article is gone or back in the writing (`queued`/`generating`/`failed`): newer work has it;
     - this failure is already handled (`… (customer told)` / `Sent again after: …`);
     - the article carries an error this failure did not write: a later failure, already reported by whoever wrote it, kept as it is;
     - **the article is `published` now, or was sent since saved** (see Terms): publication was not requested, but the article went out anyway, or the customer published it;
     - **ready notice only:** publishing was attempted since the save (any dispatch claimed since). The article is past "ready to review", and the publishing notices say what happened;
     - **publication request only:** this failure's history entry exists but its record was cleared since, by a publication or by a person's or an operator's "not on the site" decision (`lib/publishing/actions.ts`, `lib/admin/network-operations.ts`). Entry and record are written together, so it was handled.
   - **"This run's save"** comes from the run's own article slot reservation, from the event's `reservations`. For an event without reservations (an older build's), it is the first version written after the event's `ts`, failing that the latest version. A snapshot written during the writing (adding links, `lib/articles/internal-links.ts`) is not mistaken for the save, and neither is an edit after it.
   - **Otherwise:** the failure recorded (pending), its history entry unless it has one, then the notice and the handled mark in a savepoint, so they commit together or not at all.
   - **The notice is written through the recovery's transaction, explicitly:** `recordNotification(tx, …)` (`lib/notifications/create.ts`) throws when it cannot write. `notify()` now calls it with the global db and is otherwise unchanged: best-effort, `false` on failure, for every other caller. The global db is never enlisted in a transaction by itself.
   - **A publication that happens while the recovery runs:**
     - its dispatch settles at once;
     - its write to the article waits for the row lock, then clears the error and sets the article published.

     The customer may have the "could not be published" notice from just before, and the article ends published with nothing saying otherwise.
   - If the notice cannot be written, the record and the history entry commit, and the recovery throws so Inngest tries again. If the history entry cannot be written, nothing commits.
4. **`notify-ready` treats `notify()` answering `false` as a failure**, so Inngest retries the step and the recovery then sends it. `notify()` is best-effort: it never throws, and answers `false` when the notice was not written.
5. **The two steps name their operation** in the error they throw (`lib/articles/after-delivery.ts`: `afterDelivery`, `afterDeliveryOperation`).
   - The name travels in the message, because Inngest serialises errors.
   - Step ids are unchanged, and Inngest still retries them: a retry replays the saved steps and runs only what was left.
6. **One publication request per run.** `auto-publish` sends `article/publish.requested` with the id `article-publish:<generation event id>`, so a retry after a lost answer is dropped by Inngest. The dispatch claim still guards the revision.
7. **The article page shows the failed operation.**
   - The server classifies `articles.error` (only the kind reaches the browser, as for generation failures).
   - A saved article shows a warning: "Saved, not published", or "Saved and ready" with "We could not send you the notice that it was ready".
   - Both are in the six languages of `lib/i18n/messages.ts`.
   - No "could not write" and no Try again; Publish stays.

No migration. No new status. Allowance and approval rules unchanged.

## When the recovery cannot finish

**Its attempts.** Inngest runs `onFailure` as its own function, `generate-article-failure`, which the SDK registers with `retries: { attempts: 1 }`: one retry, so **two attempts** in all. It is not configurable from our code. Checked in the installed SDK, `inngest` 4.18.1:
- `node_modules/inngest/components/InngestFunction.js`, `getConfig`;
- printed from the real SDK's config: the job registers `{"attempts":2}` (`retries: 2`: three attempts), and the failure function `{"attempts":1}` with no concurrency key.

Nothing else runs the recovery: there is no sweep or schedule. The owner ruled on 6 Dec 2026 that no scheduled recovery goes into this change; one would be a separate ticket.

**If the notice cannot be written on either attempt**, the recovery is **exhausted**:
- the article stays a saved draft with its slot used;
- `articles.error` keeps the pending record, and the article page shows the warning;
- the publishing history has its entry;
- **no notice is sent.** The customer learns of it only by opening the article, until someone re-runs the recovery.

Nothing guarantees that a notice eventually goes out.

**Detecting it:**
- in Inngest, a **Failed** run of `generate-article-failure`; its log reads "Article saved, then a later step failed after all retries";
- in the database, a pending record with no completion mark:
  ```sql
  select id, website_id, error, updated_at from articles
  where (error like 'Publishing could not be requested: %' and error not like '% (customer told)')
     or error like 'The article-ready notice could not be sent: %';
  ```

**Re-running it safely:** once notices can be written again, rerun that failed `generate-article-failure` run from the Inngest dashboard. It replays the same failure event, so the recovery does what is left:
- a recovery that finished does nothing;
- one that ran halfway adds no second history entry and writes the notice once, with its mark;
- an article published, or sent to the CMS since this run saved it, gets nothing written over it;
- a ready notice is not sent once publishing has been attempted since the save;
- a handled failure whose record a person or an operator cleared since is not told again;
- an article back in the writing, or carrying a newer error, is left alone.

Re-runs at the same time are serialised by the row lock. A notice and its mark commit together, so a re-run does not write a notice that already went. This is a promise about rows in our notifications table only. Nothing here promises that the customer reads a notice, or that any email goes out.

## Not changed, noted

- A rewrite of a published article that fails before its save still marks it `failed`, as before. The previous text stays in its versions. Regression ticket: [02](02-rewrite-failure-marks-published-article-failed.md) (in #220, not yet on `main`).
- If a person requeues the article while a finished run's later step is still retrying, that run's `onFailure` sees `queued` and treats it as not delivered. This was the case before too. Regression ticket: [03](03-requeue-during-late-retries.md) (in #220).
- A history entry is matched on the failure's text: a later run failing with the very same text gets its notice, but shares the earlier entry. Recorded in #221 as an optional improvement.
- Customer notices are English, as every `notify` title is today.

## Acceptance criteria, and how each was checked

| # | Criterion | Checked by |
|---|---|---|
| 1 | Fails before saving: `failed`, slot returned, "could not be written" | allowance suite, "before saving" |
| 2 | Fails after saving: stays a draft, slot used, one version, written and paid once, never "could not be written" | allowance suite, every "saved, then …" case (`failsAfterSaving`) |
| 3 | The failed operation is recorded and shown on the article page | allowance suite (`afterDeliveryOperation` of the stored error); `article-editor.render.test.ts` |
| 4 | One publication request per run (same event id on every attempt) | allowance suite, "publication could not be requested" |
| 5 | `notify()` answering `false` fails `notify-ready`; "Sent again" only once a notice was written | allowance suite, the two ready-notice cases |
| 6 | Interrupted recovery: nothing half-done when the history entry fails; the next run does it all once | allowance suite, "the history entry could not be written" |
| 7 | A notice and its handled mark commit together | allowance suite, "the notice and its handled mark commit together" |
| 8 | Exhausted recovery: recorded, in history, no notice, found by the query above; a later re-run tells once | allowance suite, "the notice could not be written"; real Postgres, "exhausted …" |
| 9 | Overlapping publishing recoveries: one history entry, one notice | real Postgres, "two publishing recoveries at once" |
| 10 | A completed mark is never set back to pending (a second recovery arriving while the first records) | real Postgres, "a second ready-notice recovery …" (every change of `articles.error` audited) |
| 11 | Published before the recovery: nothing recorded, no notice | real Postgres, "published before the recovery ran" |
| 12 | Published while the recovery runs: ends published with no error; a later recovery adds nothing | real Postgres, "published while the recovery is being processed" |
| 13 | Exhausted, then published, then re-run: the published article is left alone | real Postgres, "exhausted, then the customer published" |
| 14 | An earlier version's publication is not this run's: still recorded and told | real Postgres, "only an EARLIER version was published" |
| 15 | An unrelated, later error is kept, nothing added over it | real Postgres, "an unrelated error written after the save is kept" |
| 16 | `notify()` stays best-effort for every other caller | `lib/notifications` suite; `notify` unchanged but for calling `recordNotification(db, …)` |
| 17 | "This run's save" is its slot reservation: a snapshot during the writing, with an earlier version sent after it, is not this run's; still told | real Postgres, "a snapshot written while the run was writing …" |
| 18 | Sent to the CMS as a draft after the save, then edited: this run's article went out; nothing said, the pending record cleared | real Postgres, "sent to WordPress as a draft after the save, then edited" |
| 19 | An event without reservations falls back to the first version after the event | real Postgres, "an event without reservations" |
| 20 | Told, then a person cleared the record ("not on the site"): a re-run tells no one again | real Postgres, "publication: told, then a person confirmed …" |
| 21 | Ready notice sent again, then published: a re-run sends nothing more | real Postgres, "ready notice: sent again, then the article was published" |
| 22 | Ready notice after a publication attempt since the save: no "ready to review" | real Postgres, "ready notice: publishing was attempted since the save" |
| 23 | The lock holds up the article row, not rows that only reference it (a dispatch settles at once, the article write waits) | real Postgres, "published while the recovery is being processed" |

## Tests and evidence

**Evidence kinds:**
- integration tests at the job's public boundary: its handler and `onFailure`, as Inngest calls them;
- on PGlite, and on real Postgres (each party on its own connection) where locks and races are involved.

Assertions are on the article row, `publish_logs`, the `notifications` table, `spend_reservations` and the allowance. Faked: every paid provider, the Inngest queue (`inngest.send`), email, and `notify()` for the job's steps only (with its real contract: `false`, never a throw). The recovery's notices are real rows. A publication is simulated with the writes `publish-article.ts` makes on success: a `sent` dispatch, a `published` history entry, and the article set published with its error cleared.

**Failing signal first** (review of 46930238): the review's demonstration, then the permanent tests, all run against 46930238's recovery:
- **two overlapping publishing recoveries** gave 2 history entries and 2 notices. Unslowed, it happened in 35 of 40 rounds;
- **a second recovery** set a "Sent again" mark back to pending;
- **a re-run after the customer published** wrote "… (customer told)" on the published article and sent "could not be published";
- **of the new and changed cases, 18 fail on 46930238**:
  - all 6 real-Postgres cases that cover a defect;
  - 12 PGlite runs (6 cases, research off and on), where the notice now commits with its mark.

  The 2 real-Postgres cases that guard the other direction (an earlier version's publication; an exhausted recovery re-run later) pass on both.

**Failing signal, second round** (the spec review of 176b90e3): 5 of the 14 real-Postgres cases fail on 176b90e3's recovery:
- the article write during a recovery (its `FOR UPDATE` also held up the dispatch settling);
- a snapshot during the writing taken for the save;
- re-telling after a person cleared the record;
- the ready notice re-sent after publication;
- the ready notice sent after a publication attempt.

The 2 that pass there (sent as a WordPress draft then edited; an event without reservations) guard against the "latest version" anchor, as the breaks show.

**Deliberate breaks**, one at a time, not committed. Each fails the case written for it:

| Break | Fails |
|---|---|
| no row lock | 2: overlapping publishing recoveries; marker set back to pending |
| `FOR UPDATE` instead of `FOR NO KEY UPDATE` | 1: published while the recovery runs (the dispatch could not settle) |
| a published article, or one sent since the save, ignored | 3: published before the recovery; sent as a draft then edited; event without reservations |
| any publication counts (earlier versions too) | 2: only an earlier version published; snapshot during the writing |
| "saved" = the latest version | 2: sent as a draft then edited; event without reservations |
| "saved" = the first version after the event | 1: snapshot during the writing |
| ready notice ignores a publication attempt since the save | 1 |
| a handled failure whose record was cleared is told again | 1 |
| a later, unrelated error overwritten | 1: unrelated error kept |
| a notice that cannot be written rolls back the record and the history entry (no savepoint) | 8 |

The earlier breaks (#221, 5 Dec 2026) still apply to the parts they cover.

**Commands and results** (local, Windows, Node 24; CI runs Node 22 with Postgres):

| Command | Result |
|---|---|
| `npx next typegen`, `npx tsc --noEmit` | clean |
| `npm run lint` | 0 errors; 19 warnings, all in files this change does not touch |
| `npx vitest run src/inngest/functions/ src/lib/articles/ src/lib/publishing/ src/lib/i18n/ "src/app/(site)/(app)/websites/" src/lib/notifications/` | 130 files and 2,279 tests passed; 7 files skipped (the real-Postgres and opt-in suites, run next). With the machine under outside load (74% CPU), 22 files first timed out in their database setup (`beforeAll`, 60 s) with no test failing; re-run with `--maxWorkers=2`, all 22 passed (439 tests) |
| `TEST_POSTGRES_URL=… npx vitest run --no-file-parallelism --maxWorkers=1 postgres.test concurrency.test cutover.test` | 40 files and 252 tests passed, including `after-delivery-recovery.concurrency.test.ts` (14 of 14). 2 failed in `src/lib/db/rls.postgres.test.ts`: the known local-only password-auth failure (`28P01`, docs/agents/testing.md); CI's Postgres uses trust auth |

CI on #221 runs the whole suite with `REQUIRE_TEST_POSTGRES=1`. Its results are recorded on the pull request.

**Release needs:** none. No migration, no environment setting, no switch, no provider change.
