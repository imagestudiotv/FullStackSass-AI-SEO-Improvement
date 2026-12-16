# 01 · Reproduce Partner Network placement loss in the link-checking fallback

Status: fixed 16 Dec 2026, see [02](02-rewrite-keeps-placement-links.md). reproduced, 7 Dec 2026, on `main` at `e251ca13` (see "Result"). The tables below describe the behaviour before the fix.
Recorded: 5 Dec 2026, from the AI Hero architecture review of `main` (candidate 3), checked against `main` at `261d0c52`.

## Suspected defect

The article job's `add-internal-links` step (`src/inngest/functions/generate-article.ts`) makes one of two passes.

**When link checking works**, `linkGeneratedArticle` (`src/lib/articles/internal-links.ts`, around line 186) keeps these outside links (`unwrapOutsideLinks` `keep`):
- the backlink the article was asked to carry (`backlinkUrl`);
- **every placement already recorded for the article** (`placementUrlsForArticle(articleId)`; the comment: "A rewrite keeps any placement already recorded for this article");
- the website's social links.

**When link checking fails** (the `catch`), the job uses `stripUnverifiedLinks` (`internal-links.ts:207-221`). That keeps only `backlinkUrl` and the social links. **It does not look up the article's recorded placements.**

So the suspected defect: a **rewrite** of an article that already carries a Partner Network placement, written while link checking fails (a timeout, DNS, the checker throwing), would unwrap that placement's link into plain text. The placement record stays "drafted" or "placed", but the article no longer contains the link.

## What this ticket does

Reproduce it, or show it cannot happen. Change no production code.

1. **A test through the job's public surface.** Use the pattern of `src/inngest/functions/generate-article.allowance.test.ts`, on PGlite, with providers faked:
   - an article with a recorded placement (`placements` row with `articleId`, its link in the article's text);
   - a rewrite through `requeueArticle`;
   - the writer returns text that still contains the placement link;
   - link checking made to fail (mock `verifyUrls`/`fetchPage` to throw so `linkGeneratedArticle` throws);
   - assert whether the saved `bodyHtml` still contains the placement's link.
2. **The same test with link checking working**, as the control: the link must be kept.
3. **Check the other paths that run `unwrapOutsideLinks` or `guardLinks` on stored text** (`prepareStoredArticle` at publication, managed placements in `lib/backlinks/managed.ts`) for the same gap. Note each one; don't fix it.
4. **Record the result in this ticket:** reproduced (with the failing test committed as `it.fails` or skipped, linked) or not reproducible (why). If reproduced, propose the fix as a separate ticket. It's likely small (pass the recorded placements into the fallback's `keep`), but the owner decides.

## Out of scope

Any change to link checking, placement records, publishing, or the generation job's behaviour. No production data is read.

## Not combined with

[article-delivery 01 · A saved article is never marked failed](../../article-delivery/issues/01-saved-article-not-marked-failed.md) (its own PR).

## Result (7 Dec 2026)

**Reproduced, and the reproduction found a wider gap.** Production code is unchanged. The cases are in `src/inngest/functions/generate-article.placements.test.ts` (PGlite, the job as Inngest runs it). Each asserts what happens **today**, so a fix makes it fail and it is turned round with the fix.

### Terms

- **Placement:** a Partner Network link promised to a requester and hosted in one of this website's articles (`placements`). Its states are pending → drafted → published → live (`lib/backlinks/placements.ts`).
- **Recorded placement** of an article: a placement with that `article_id`, in any state that is or may be in the text (`placementUrlsForArticle`).
- **Rewrite:** a new run for an article that already exists, through `requeueArticle` (Rewrite, Regenerate, Try again, the traffic refresh, the automatic retry).
- **Link checking:** `linkGeneratedArticle`, in step `add-internal-links`. Its **fallback** is `stripUnverifiedLinks`, which the step uses when link checking throws.

### How the cases are set up

- **A real placement:** the first article takes a real *pending* placement at brief time. The writer (faked) puts its link in the text, and the job marks it *drafted*.
- **A real rewrite:** `requeueArticle` of that article.
- **Link checking fails** the way it can in production: one of its database queries errors. The verdict cache, `provider_cache`, is renamed away for the `add-internal-links` step only, and the case asserts that this is the error the step logged.
- **What does not trigger the fallback:** a failed fetch (timeout, DNS). `verifyUrls` turns every network failure into an "unavailable" verdict and goes on. So the fallback runs only on an unexpected error: a database query failing mid-step, or a bug.

### What happens today

| Case | Link checking | Writer told of the placement | Placement's link after the save | Placement record |
|---|---|---|---|---|
| First article, its pending placement | works | yes (the brief's backlink) | kept | drafted on the article |
| First article, its pending placement | **fails** | yes | kept (the fallback keeps the brief's backlink) | drafted |
| Rewrite, the new text still has the link (control) | works | no | **kept**: `linkGeneratedArticle` keeps every recorded placement | drafted |
| Rewrite, the new text still has the link | **fails** | no | **unwrapped to plain text**: the suspected defect, **reproduced** | still drafted |
| Rewrite, the writer writes without the link | works | **no** | **gone** | still drafted |
| Rewrite, the writer writes without the link | fails | **no** | **gone** | still drafted |

**1. The suspected defect: reproduced.**
- `stripUnverifiedLinks` keeps only the brief's backlink and the social links, never the article's recorded placements.
- A rewrite's brief carries no backlink: `build-brief` takes only a *pending* placement, and this one is drafted.
- So when link checking fails during a rewrite, a placement link that is in the text becomes plain text.
- **Sensitivity check:** with the fallback temporarily given the recorded placements, exactly this case failed and the other five passed. The change was not kept.

**2. Wider, found while reproducing: a rewrite is never told about the article's placements.**
- A rewrite is written from scratch, and nothing given to the writer names the recorded placements. The case checks every outline and body request the writer received.
- So the new text carries a placement's link only if the writer writes it by chance. In practice it is lost on **either** path, whether link checking works or not.
- The keep list of `linkGeneratedArticle` only protects a link the text already has.
- The record stays *drafted* on an article whose text no longer contains it.
- The fix in point 1 does not cover this: both of these cases still passed with it.

### What follows, from reading the code (not covered by these cases)

- **Drafted placement, article not yet published.**
  - Without two-step, publication marks it *published* whatever the text (`recordArticlePublication`). The verifier then never sees the link, so it ends *unverified*.
  - Nothing was charged, and the request is matched again. The partner waits longer for their link.
  - Under two-step, a drafted placement whose link is not in the sent text is left drafted (`placementsOutsideSentText`). Whether it stays so for good, keeping the requester's credits held, is not checked.
- **Live placement** (requester charged, host paid), its article rewritten or refreshed and sent again.
  - The link is gone from the page, and nothing refunds it automatically (client, 2026-10-01).
  - It is listed for administrators (`missingPlacements`), and stays paid until an administrator removes it.
- **Not covered here:** managed placements and team links (`articles.team_links`) are recorded placements too, and a rewrite is told of neither.

### Step 3: the other paths that strip links

| Path | Placements |
|---|---|
| `prepareStoredArticle` (publication repair) and `auditArticleLinks` | Safe: `guardLinks` checks only the site's own links and skips outside links |
| Translations (`lib/articles/translations.ts`) | Safe: it keeps `placementUrlsForArticle` |
| Managed placements (`lib/backlinks/managed.ts`) | Removes a link only on purpose, when an administrator withdraws it |
| `stripUnverifiedLinks` (the job's fallback) | **The gap in point 1** |

### Commands

```bash
npx vitest run src/inngest/functions/generate-article.placements.test.ts   # 6 passed
```
