# 04 · A plugin hand-over that expires: no notice says so

Status: needs reproduction (untested concern, not a demonstrated defect)
Recorded: 7 Dec 2026, from the review of [01 · A saved article is never marked failed](01-saved-article-not-marked-failed.md) (#221). Kept out of #221 on purpose.

## The concern

#221's recovery skips the article's "ready to review" notice once publishing of that run's article was attempted: any dispatch of its revision that was claimed, whatever its outcome. The reasoning is that the publishing path then tells the customer what happened:
- the publish job's success ("is live" / "was saved as a draft", `notify-published`) and its `onFailure` ("An article could not be published");
- the WordPress plugin's report (`src/app/api/plugin/published/route.ts`), for both outcomes.

A plugin hand-over that is never acknowledged is different. When its lease runs out, `lib/publishing/dispatch.ts` settles it as `expired`. A send with no outcome recorded before the in-flight timeout becomes `uncertain`, which waits for a person's decision. Reading the code, nothing on that path writes a customer notice. If so, an article whose ready notice failed, and whose only attempt since its save was an expired hand-over, would leave the customer with neither notice.

This is from reading the code only. No test shows it.

## This ticket

1. **Reproduce it, or show it cannot happen.** Use the recovery's real-Postgres suite (`src/inngest/functions/after-delivery-recovery.concurrency.test.ts`). The scenario:
   - a saved article;
   - a plugin dispatch of its revision, settled `expired` by the in-flight timeout;
   - the ready-notice recovery.

   Record which notices exist, and what the article page shows.
2. **If it reproduces, choose with the owner:**
   - count only attempts whose outcome the customer is told of (`sent`, `failed`) as "publishing attempted";
   - or have the expiry itself tell the customer.

   The first is local to the recovery. The second changes publishing, and belongs with the publishing work.
3. **Do not claim** that publishing notices cover every outcome until this is settled.
