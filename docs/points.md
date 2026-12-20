# Points and free Grow periods

Daniel, 19 December 2026. Members of the Network earn points and spend them on one thing: Grow, the RepGet plan, for a week or a month. Points are not credits. They cannot be bought, given away, or turned into anything else.

Switch: `platform_controls` key `network_points`, set in **Admin → Free Grow**, off until then. It covers the points, the Network's own sign-up choice and the locked dashboard ([network.md](network.md), "Joining with Free or Business Pro"). Periods that run keep running while it is off.

## What earns points

All amounts are in `src/lib/points/config.ts`. A day is a UTC day. Only an account with a confirmed email address earns. The balance belongs to the **account**, whatever the number of its websites and profiles.

| What | Points | Rule (`earn.ts`) |
|---|---|---|
| Come back on days in a row | 1, 2, 3, 4, 5, 6, 15 | The page with the box was opened. Day 8 is day 1 again, and so is the day after a missed one |
| Upvote or follow 5 businesses | +2 a day | Five different businesses of other accounts. A profile or post counts the first time it is ever upvoted or followed. One taken back does not count |
| A post or a comment | +3 a day | At least 20 letters and three different words, links left out. Not a text this account wrote before. Deleted the same day or removed by an administrator: taken back |
| Somebody opens your link | +2 a day | `/network/join/<handle>`, by a visitor never seen on this account's links. Not a bot, not a member of the business, not the member's own connection |
| A business joins through your link | +30 | Its email address is confirmed, RepGet has read its website, its Network profile is visible, and the website was in no other account before. Not the same mailbox, workspace or connection as the inviter. Looked at for 30 days after the account was made |

A day's task is settled, not added: when its ground goes, a row takes the points back, also when that leaves the balance lower than a reward.

**Known limits.** RepGet does not ask an invited business to prove that the website is its own. Opening one's own link from a second connection can earn the +2 of that day. There is no cap on invitations. Admin shows how many were paid.

## The ledger

Migration `drizzle/0132_network_points.sql`, tables in `src/lib/db/points-tables.ts`.

| Table | What |
|---|---|
| `point_ledger` | One row per change. The balance is the sum. Rows are never updated (a trigger refuses it). `(user_id, event_key)` is unique; an invitation's key names the domain and is unique for everybody |
| `point_gestures` | Each follow or upvote that was looked at, for ever |
| `point_link_opens` | Who opened a link, as a hash. `own` marks the member's own connection |
| `plan_grants` | The free Grow periods |
| `network_registrations` | Websites that joined with the Network's own choice |

Every write takes the account's advisory lock. The Network's actions call `hooks.ts`, which never throws: points cannot stop a follow or a post.

## Using points

250 points are 7 days of Grow, 800 are 30 (`redeem.ts`). One transaction, under the account's lock and one lock for all periods: the points are spent and the period runs, or neither. `redeem.concurrency.test.ts` runs it on real Postgres.

Refused, each with its own sentence in the box:

- the website pays for a plan, or its free trial is running;
- a period is already running on it, or on the same domain in another account;
- the month's total is used up. Points buy at most 20 weeks in a UTC month for all members together; 30 days count as 4 weeks. The number is in Admin (`credit_settings.free_grow_weeks_month`).

## What a period is

`src/lib/plans/grants.ts`. Either bought with points or given by an administrator for 1 to 366 days.

- **Allowances** follow the days, as in the free trial: a week has 7 of the month's 30 articles and the same share of the monthly credits, given once. Limits that are not monthly counts are the plan's.
- **The hook** is `grantedPlan` in `src/lib/usage.ts` `resolvePlan`: after a paid plan, before Free. Elsewhere ask `activeGrant(websiteId)`, `grantActiveSql(column)` or `workspaceHasGrant(orgId)`.
- **Two days before the end** the dashboard shows a notice on every page (`grow-period-notice.tsx`, read from the period, no job) and the Network's bell tells it once (`reminders.ts`).
- **At the end** the tools lock again. Nothing is deleted. A website on the Free plan is on Free again, and its Free month is counted from there.

**A period is never a payment.** It writes no subscription, so these do not see it: the blue Business mark, the followed link of a paid website, the paid number of messages a day, referral rewards, partner commissions, revenue, and joining the backlink exchange. Keep it so: ask `subscriptions` for "did they pay", and `checkLimit` or `isEntitledToSpend` for "may they use it".

## The box and the popup

`src/components/points/`. The box is in the Network's side column, on the dashboard of a website without a plan, and on Earn Credits (`#points`). A slim card opens it from the top of the feed, and on a phone's dashboard. Everything in it comes from `summary.ts`; opening it records the visit. All boxes on a page share one store (`points-store.ts`). Call `announcePoints()` after a gesture that may have earned.

**"What Pro gives"** (`pro-benefits.tsx`) opens from the box and, while points are on, from the Network's Pro buttons. Its facts are put together by `src/lib/points/benefits.ts` when it opens: the prices come from the plan rows and the Network's products, and a line shows only while its feature is on. A new line needs its feature in the code first. Business Pro lists only its own Network extras.

Words in six languages: `src/lib/i18n/network-points.ts`, `pro-benefits.ts`.

## Admin → Free Grow

`/admin/free-grow`, `src/lib/admin/free-grow.ts`. The switch, the monthly limit, the totals, a search by address or name, giving a period with a note, the periods that run and ended, and stopping one. Stopping gives no points back. Gifts do not count in the monthly limit. Every change is in the audit log (`free_grow.*`).
