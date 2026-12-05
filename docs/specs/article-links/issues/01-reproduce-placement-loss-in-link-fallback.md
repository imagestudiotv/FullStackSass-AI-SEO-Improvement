# 01 · Reproduce Partner Network placement loss in the link-checking fallback

Status: ready-for-agent (reproduction first; no fix in this ticket)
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
