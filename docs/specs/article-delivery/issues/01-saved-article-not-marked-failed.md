# 01 · A saved article is never marked failed

Status: in review (#221, draft; third round, 7 Dec 2026)
Base: `main` at `261d0c52` (after #219 and #218). Branch `fix/saved-article-not-failed`. `main` has since gained #222 (`release.ts`, admin pages), which touches none of these files.
Coordination: the other active RepGet session confirmed on 5 Dec 2026 that none of its work touches these files.

## Terms

- **Delivered** (an article): written, saved, its allowance used: `save-article` commits it, and its `spend_reservations` row is `consumed` with outcome `delivered` ([article-allowance 02](../../article-allowance/issues/02-article-slot-used-on-delivery.md)). Not the publishing sense, "delivered to the CMS" (`publish_logs.status = "published"`). Both senses are in the glossary's **Delivered** entry: GLOSSARY.md is added by #210 and is not yet on `main`. Code and tests in this ticket mean the article sense.
- **Recovery**: the part of the job's `onFailure` that runs for a delivered article (`deliveredButNotFinished`).
- **Generation run** (or **run**): one admission of the article job, from the event that queues it to its last attempt and its `onFailure`. A new article, a retry and a rewrite are each a run. Inngest's retries of a run, and a person's re-run of its failed `onFailure`, are the same run.
- **Rewrite**: a new run for an article that already exists, queued by `requeueArticle` (Rewrite, Regenerate, Try again, or the automatic retry). A rewrite of a delivered article is admitted with its rewrite allowance only (`article-rewrite:<websiteId>`): the article's monthly slot was used by the run that first delivered it.
- **Run identity**: the run's job id, `article-generate:<id of its first reservation>` (`generationRunOf`, the same id `generationJob` gives the event). The first reservation is a new article's monthly slot, or a retry's or rewrite's own rewrite allowance, so each admission has its own; every attempt and delivery of it shares it. An event without reservations (from before reservations existed) has none.
- **Save mark**: the run identity and the saved revision's hash (`reviewHash`, as a dispatch records the revision it sends), written by `save-article` on the version row it inserts, in the transaction that saves (`article_versions.generation_run`, `revision_hash`).
- **This run's save**: the version its save marked. A run whose save has no mark (saved by the build before this one, or an event without reservations) falls back to the earlier rule: its article slot's `consumed_at`, then the first version after its event's `ts`, then the latest version.
- **Superseded**: the article's latest marked save belongs to another run. Runs of one article never save at once (the job's concurrency key is the article), so the latest mark is the latest run's save. Marks began with this build, so a marked save is newer than an unmarked one, with two exceptions: a rollback window (see "Migration 0112"), and an event without reservations, which no current build sends.
- **Claimed** (a dispatch): `lib/publishing/dispatch.ts` admitted one delivery of one revision to the CMS, through every publishing gate, and recorded that revision's hash. **Late**: a dispatch that settled after a newer dispatch of the article existed: history, not the current delivery, so it does not count as sent.
- **Sent since saved**: a claimed dispatch of this run's saved revision, or of the article as it is now (a later edit of that revision), that was sent (delivered to the CMS, live or as a WordPress draft) and is not late. No clock is compared: text sent before the save, or while the run was writing, is another revision and does not count. For an unmarked save: a dispatch claimed at or after the save, as before.
- **Pending / told / sent again**: the recovery's record on `articles.error`. Pending is the failure itself ("Publishing could not be requested: …", "The article-ready notice could not be sent: …"); told (`… (customer told)`) and sent again (`Sent again after: …`) mark it handled, written in the same savepoint as its notice.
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
3. **One recovery at a time per article, all or nothing** (owner, 6 Dec 2026, after the review of #221). The recovery is one transaction holding the article's row lock (`SELECT … FOR NO KEY UPDATE`), and reads the row again under it:
   - **Overlapping recoveries** (Inngest retrying an attempt that timed out while it still runs, or a person's re-run) go one after the other; the second sees what the first did. One history entry, one notice.
   - **The lock is `FOR NO KEY UPDATE`**: it serialises recoveries and holds up writes to the article row, but not rows that only reference the article (a dispatch settling, history entries, version snapshots).
   - **Nothing to do** when any of the following holds. A pending record of this run's failure is cleared then, except when the article is superseded: then nothing at all is touched.
     - the article is gone or back in the writing (`queued`/`generating`/`failed`): newer work has it;
     - **the article is superseded** (see Terms): a newer run has saved it since. This run's recovery leaves that run's text, record, history and notices alone, whenever it runs (a late retry, a person's re-run);
     - this failure is already handled (`… (customer told)` / `Sent again after: …`);
     - the article carries an error this failure did not write: a later failure, already reported by whoever wrote it, kept as it is;
     - **the article is `published` now, or was sent since saved** (see Terms): publication was not requested, but the article went out anyway, or the customer published it;
     - **ready notice only:** publishing of this run's article was attempted since the save (a dispatch of its revision claimed, whatever its outcome). The article is past "ready to review". The publish job and the plugin's report tell the customer when a send succeeds or fails; a plugin hand-over that expires unacknowledged has no notice of its own, untested: follow-up [04](04-plugin-hand-over-expiry-notice.md);
     - **publication request only:** this run's own history entry exists (`publish_logs.generation_run` is its run identity) but its record was cleared since, by a publication or by a person's or an operator's "not on the site" decision (`lib/publishing/actions.ts`, `lib/admin/network-operations.ts`). Entry and record are written together, so this run's failure was handled. Another run's entry, even with the very same words, is not this run's.
   - **"This run's save" is its save mark** (see Terms), read under the row lock. It works the same for a new article, a retry that took a monthly slot, and a rewrite that took only its rewrite allowance. A rewrite's allowance is used at its first paid AI call, long before the save, so its `consumed_at` is never taken for the save. A snapshot written while the run was writing (the publish job's link repair keeps the text it changes, `lib/articles/internal-links.ts`; an edit keeps the text it replaces) has no mark, and text sent then is another revision.
   - **Unmarked saves** (a run in flight at the deploy, saved by the earlier build; an event without reservations) keep the earlier rules for that run only: "saved" by time as above, and its history entry matched by its words. A marked save of another run still supersedes it.
   - **Otherwise:** the failure recorded (pending), its history entry (carrying its run identity) unless this run has one, then the notice and the handled mark in a savepoint, so they commit together or not at all.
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

8. **The save is marked** (Terms: save mark). `save-article` writes the run identity and the saved revision's hash on the version it already inserts, in the transaction that saves: nothing else in the save changes. The job's event id now comes from the same `generationRunOf`, unchanged.

One additive migration, `drizzle/0112_generation_run.sql` (below). No new status. Allowance, approval and publishing rules unchanged; step ids and event ids unchanged.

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
- an article back in the writing, or carrying a newer error, is left alone;
- an article a newer run has saved since is left alone: an earlier run's re-run never writes over it.

Re-runs at the same time are serialised by the row lock. A notice and its mark commit together, so a re-run does not write a notice that already went. This is a promise about rows in our notifications table only. Nothing here promises that the customer reads a notice, or that any email goes out.

## Migration 0112: rollout and rollback

`drizzle/0112_generation_run.sql` adds three nullable `text` columns: `article_versions.generation_run`, `article_versions.revision_hash`, `publish_logs.generation_run`. No default, no backfill, no index, no constraint: each is a catalogue change, instant, with no table rewrite. Numbering checked on 7 Dec 2026: `main` ends at 0111, no branch has 0112, and both other active sessions confirmed they add no migration.

**Order:**
1. The owner applies 0112 to production by hand (the migration runbook, as for every migration), before the merge, after rehearsing it on a restored copy if the release process calls for that. Nothing in this change applies it. Here it was applied only to fresh test databases.
2. Merge #221. The new build writes the columns from its first save.

**Before the merge**, the running build ignores the new columns: it reads only the columns its schema names, and its inserts leave them null.

**Runs in flight at the deploy:**
- their events already carry reservations, so they have a run identity;
- one that saved under the earlier build has no mark, and its recovery keeps the earlier rules (Terms: this run's save), as tested;
- one that saves under the new build is marked.

**Rollback:** revert the code; leave the columns. The earlier build ignores them, and the earlier recovery reads `articles.error`, `publish_logs.error` and slot times, which this change still writes as before. Dropping the columns is never needed; if wanted later, it is a new migration.

**After a rollback and a roll-forward:** a run saved while the earlier build was back is unmarked, so it does not supersede a run marked before the rollback. If that earlier run's failed recovery were re-run after the newer save, it could record and tell its own failure on the newer text. That needs a rollback, a newer save during it, and then a re-run of an older failed recovery. If it happens, look before re-running failed `generate-article-failure` runs from before the rollback.

## Not changed, noted

- A rewrite of a published article that fails before its save still marks it `failed`, as before. The previous text stays in its versions. Regression ticket: [02](02-rewrite-failure-marks-published-article-failed.md) (in #220, not yet on `main`).
- If a person requeues the article while a finished run's later step is still retrying, that run's `onFailure` sees `queued` and treats it as not delivered. This was the case before too. Regression ticket: [03](03-requeue-during-late-retries.md) (in #220).
- **A revision sent between two later edits.** "Sent" counts this run's saved revision and the article as it is now. Take a saved draft that is sent to WordPress as a draft (say after the publish job's link repair) and edited again before the recovery runs. It is still a draft, and neither hash matches what went out, so the customer is told "could not be published" though an edited copy of it went out. The error goes towards telling, never towards silence. A clock-based rule would close it, but it would reopen the save-boundary race and count the two-step flow's older approved text.
- **Text restored after the save.** If a person puts back text that was sent before the save, that dispatch matches the article as it is now and counts. What the site has is then what the article says.
- **A rewrite in flight at the deploy, saved by the earlier build,** keeps the earlier rule for that run only, including the review's first defect: no article slot, so "saved" is the first version after its event. This applies only to rewrites admitted before the deploy whose failure handler runs after it.
- **Ticket 03 now has its signal.** The save mark is the "save-article records the run's id" option ticket 03 lists. Using it there (an `onFailure` that finds the article `queued` by a newer run) is a decision for that ticket, not made here.
- **The two-step flow:** `auto-publish` and `notify-ready` do nothing under it, so the recovery runs there only if reading the switch itself fails. Its Publish press may send the stored approved revision while a newer copy waits for the team: a different revision, so it is not counted as this run's article going out.
- **A plugin hand-over that expires** unacknowledged counts as an attempt (the ready notice is skipped), and no publishing notice says so. Untested; follow-up [04](04-plugin-hand-over-expiry-notice.md).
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
| 17 | A rewrite (its rewrite allowance only): a snapshot kept while it was being written, and earlier text sent after it, before its save, are not this run's; still told | real Postgres, "a rewrite (its rewrite allowance only) …"; allowance suite, "a rewrite whose publication could not be requested …" (real `requeueArticle`, real `claimDispatch`) |
| 18 | Sent to the CMS as a draft after the save, then edited: this run's article went out; nothing said, the pending record cleared | real Postgres, "sent to WordPress as a draft after the save, then edited" |
| 19 | An event without reservations (its save unmarked) falls back to the first version after the event | real Postgres, "an event without reservations …" |
| 20 | Told, then a person cleared the record ("not on the site"): a re-run tells no one again | real Postgres, "publication: told, then a person confirmed …" |
| 21 | Ready notice sent again, then published: a re-run sends nothing more | real Postgres, "ready notice: sent again, then the article was published" |
| 22 | Ready notice after a publication attempt since the save: no "ready to review" | real Postgres, "ready notice: publishing was attempted since the save" |
| 23 | The lock holds up the article row, not rows that only reference it (a dispatch settles at once, the article write waits) | real Postgres, "published while the recovery is being processed" |
| 24 | A rewrite's ready notice not written, while only earlier text went out during its writing: the notice is sent | allowance suite, "a rewrite whose ready notice was not written …" |
| 25 | A rewrite's own text sent after its save (as a WordPress draft): nothing told, nothing recorded | allowance suite, "a rewrite whose OWN text was sent after its save" |
| 26 | Edited after the save, and the edit sent: counted as this run's article going out | real Postgres, "edited after the save, and the EDIT sent" |
| 27 | Two runs of one article failing with exactly the same words: each recorded, its own history entry, told; neither told twice | allowance suite and real Postgres, "two runs … exactly the same words" |
| 28 | An earlier run's recovery, run late after a newer run saved: the newer run's text, record, history and notices left alone | allowance suite, "an earlier run's recovery, re-run after a newer run saved"; real Postgres, "an earlier run's recovery, run late …" |
| 29 | An earlier run's recovery reaching the article while a newer run is saving it: waits for that save's commit, then leaves it alone | real Postgres, "… while a newer run is saving it" (the save's transaction held open until Postgres shows the recovery waiting) |
| 30 | A save by the earlier build (unmarked), then a newer run's marked save: the earlier run's recovery leaves it alone | real Postgres, "a save by the earlier build, then a newer run's marked save" |
| 31 | A run in flight at the deploy, saved by the earlier build: the earlier rule (its slot's use is the save) | real Postgres, "a run in flight at the deploy …" |
| 32 | Overlapping and repeated recoveries of one run, with marked saves: one history entry, one notice, no mark set back to pending | real Postgres, rows 9, 10; "two runs …" re-runs B's recovery on a second connection |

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

**Failing signal, third round** (the review of d30eede7, two defects, each reproduced before it was fixed):
- **A rewrite took earlier text for its own.**
  - The setup: a rewrite of a delivered article (admitted by the real `requeueArticle`, its rewrite allowance only) failed to request publication. While it was being written, a Publish press's job repaired a link in the old text (keeping a snapshot) and sent the old text: the real `claimDispatch` admitted it with the article `queued`.
  - The recovery recorded nothing and told no one. The same happened to the ready notice.
  - Without the snapshot, the same steps were told correctly; the rewrite's own text sent after its save was correctly counted.
- **A later run of the same article, failing with exactly the same words, was silenced** by the earlier run's history entry: no record, no entry, no notice. With different words it was told.

Of this round's new cases, **13 fail on d30eede7's recovery** (its `generate-article.ts`, with the new columns present so the setup runs):
- 5 on real Postgres: the rewrite's snapshot and earlier text; an earlier run's late recovery, while a newer run is saving, and after an unmarked save; two runs with the same words;
- 8 PGlite runs (4 cases, research off and on): the rewrite's publication and ready notice; two runs with the same words; an earlier run's re-run after a newer run saved.

Three new cases pass on d30eede7 too, by design:
- the rewrite's own text sent after its save (the control);
- an edit sent after the save;
- a run saved by the earlier build.

They guard the rules that stay unchanged.

**Deliberate breaks, third round**, one at a time against the fix, not committed. Each fails the cases written for it:

| Break | Fails |
|---|---|
| a newer run's save not noticed (no "superseded") | 5: every "earlier run's recovery" case, on both databases |
| `save-article` writes no mark | 8: the rewrite cases, the same-words runs, the late re-run (PGlite) |
| marks ignored for publication (the time rule) | 5: the rewrite cases on both databases |
| only the saved revision counts, not a later edit of it | 1: an edit sent after the save |
| history matched by its words again | 3: two runs with the same words, on both databases |
| the run's identity left off its history entry | 7: every case that re-runs a publication recovery |

**Deliberate breaks** (the first two rounds), one at a time, not committed. Each fails the case written for it:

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

The earlier breaks (#221, 5 Dec 2026) still apply to the parts they cover. Since the third round, the time-anchor breaks ("any publication counts", "saved = the latest version", "saved = the first version after the event") cover the unmarked rule only.

**Commands and results**, third round (local, Windows, Node 24; CI runs Node 22 with Postgres):

| Command | Result |
|---|---|
| `npx next typegen`, `npx tsc --noEmit` | clean |
| `npm run lint` | 0 errors; 19 warnings, none in the changed files (`npx eslint` on them alone: clean) |
| `npx vitest run src/inngest/functions/ src/lib/articles/ src/lib/publishing/ src/lib/i18n/ "src/app/(site)/(app)/websites/" src/lib/notifications/ src/lib/db/ --maxWorkers=3` | 132 files and 2,297 tests passed; 9 files skipped (the real-Postgres and opt-in suites, run next) |
| `TEST_POSTGRES_URL=… npx vitest run --no-file-parallelism --maxWorkers=1 postgres.test concurrency.test cutover.test` | 39 files and 257 tests passed, including `after-delivery-recovery.concurrency.test.ts` (20 of 20). 3 failed, none in code this change touches: 2 in `src/lib/db/rls.postgres.test.ts`, the known local-only password-auth failure (`28P01`; CI's Postgres uses trust auth); 1 in `src/lib/reporting/reporting.postgres.test.ts`, run at 22:47 UTC: it filters up to today's UTC date while the local Postgres clock (UTC+2) was already on the next day |
| the new cases against d30eede7's `generate-article.ts` (columns present) | 13 failed, as listed above; every other case passed |
| deliberate breaks, third round | 6 of 6 caught, as listed above |
| `drizzle-kit generate` (with a placeholder `DIRECT_URL`; it connects to nothing) | exactly the three `ADD COLUMN` statements of 0112: schema and snapshots agree |

The migration was applied only to throwaway test databases: PGlite and the local test Postgres, by the suites' own setup.

CI on #221 runs the whole suite with `REQUIRE_TEST_POSTGRES=1`. Its results are recorded on the pull request.

**Release needs:** migration `0112_generation_run.sql`, applied to production by the owner before the merge (see "Migration 0112"). No environment setting, no switch, no provider change.
