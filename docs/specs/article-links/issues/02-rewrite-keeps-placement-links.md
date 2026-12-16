# 02 · A rewrite keeps the article's Partner Network links

Status: built, 16 Dec 2026 (`src/lib/backlinks/rewrite-links.ts`). Chosen: (a) the writer is asked for the link, then (b) a missing link is put back on its old words or in the most relevant paragraph, then (c) a drafted automatic link that nothing can carry waits for the next article, unless the article was already sent or an approved revision still has the link. Live links stay with the verifier. Team links and managed placements are kept the same way; a managed one is never sent back by itself.
Recorded: 7 Dec 2026, from the reproduction in [01](01-reproduce-placement-loss-in-link-fallback.md) ("Result"), on `main` at `e251ca13`.

Terms are as defined in 01: **placement**, **recorded placement**, **rewrite**, **link checking** and its **fallback**.

## The problem

Two gaps, both shown by `src/inngest/functions/generate-article.placements.test.ts`.

1. **The fallback drops recorded placements.**
   - When link checking fails during a rewrite, `stripUnverifiedLinks` unwraps a recorded placement's link that is in the new text.
   - `linkGeneratedArticle` keeps it.
2. **A rewrite is never told about the article's placements.**
   - The writer gets no recorded placement, so the new text usually has none of their links, whether link checking works or not.
   - The placement stays recorded on an article that no longer carries it.
   - **If it was drafted:** it ends *unverified* after publication, and the request is matched again. Nothing was charged.
   - **If it was live:** the requester stays charged for a link that is gone. Only an administrator can refund it, by removing the placement.

Rewrites include the traffic refresh of a published article. That is the article most likely to carry a *live* placement.

## The change

**1. The fallback keeps recorded placements.** No decision is needed.
- Pass `placementUrlsForArticle(articleId)` into the fallback's keep list, as `linkGeneratedArticle` does.
- The case "DEFECT today: when link checking fails…" turns round to expect the link kept.

**2. What a rewrite does with the article's placements. The owner chooses:**
- **(a) Tell the writer, then check.**
  - The rewrite's brief lists the article's recorded placements (URL and anchor) as links the text must carry, as a first article's pending backlink is today.
  - After the save, any recorded placement whose link is missing is handled as in (c).
  - This is closest to today's flow for a first article.
- **(b) Put the link back.**
  - After writing, a recorded placement whose link is missing is inserted on its anchor, the way an administrator places a managed link (`lib/backlinks/managed.ts`).
  - It does not depend on the writer. It may read less naturally.
- **(c) Give it up when it is gone.**
  - A *drafted* placement whose link is not in the saved text goes back to *pending*, for the next article.
  - A *live* one is listed for an administrator at once, rather than when the verifier next misses it.
  - The text is left alone. The partner waits, or is refunded by an administrator.

**Recommended:** (a), with (c) as its safety net. The writer keeps the promise in its own words, and a link it still leaves out is not left recorded as placed.

**Also to decide:** whether managed placements and team links (`articles.team_links`) follow the same rule. The 01 cases do not cover them.

## Must keep

- **Credits:** nothing charged before a link is seen live, every movement keyed once, and no automatic refund of a missing live link (client, 2026-10-01).
- **The approval of the exact revision.** Under two-step, a rewrite is new text and held for the team.
- **Every publishing gate.**
- **The allowance:** a rewrite takes its rewrite slot only.
- **Inngest step ids** and event ids.

## How to work

1. **Point 1 first, in its own commit:** the fallback case turned round.
2. **Point 2 as decided, in its own commit**, with a case per outcome:
   - a drafted placement;
   - a live placement;
   - link checking working and failing;
   - the two-step flow.
3. **No migration expected.**

## Out of scope

- The verifier's rules.
- Refunds.
- The publishing decisions refactor ([publishing 01](../../publishing/issues/01-consolidate-publishing-decisions.md)).
