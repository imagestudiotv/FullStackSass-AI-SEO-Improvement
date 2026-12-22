# The Network ("Growth Club")

Daniel's ticket of 4 Dec 2026: "Let's start finally with our Growth Club, we will call it
network, and the url will be https://www.repget.com/network". The design is
`repget-network-rewards-edition.html` (a single-file prototype; its markup, CSS and copy are the
spec). This document is the map for everyone building on it: tables, routes, modules, states,
jobs, and what the next wave adds.

**Naming.** The product says *Network*. The code says **club** (`club_*` tables, `src/lib/club/`)
because "network" is already taken by the **Partner Network** (the managed backlink exchange:
`network_sites`, `lib/backlinks`, `/admin/network`). The two are unrelated.

## Rules (binding, from Daniel's answers)

- **One profile per website**, auto-created for every existing and new website (Free and paid).
  Business information only (name, website, description, logo, category, country) - never a
  person's details. Editable in the dashboard at any time; can be hidden and shown again.
- Obvious test or broken websites get no profile (`isListableWebsite`, `lib/club/handles.ts`):
  status `failed`, no domain, a name or domain like "test", HTML in the name, local/example hosts.
- **Dofollow**: paid plans (Grow, Scale, Grow + Visibility) are dofollow and listed first. Free is
  nofollow. Free becomes dofollow by buying it (EUR 4.99/year or EUR 24.99 forever - next wave) or
  by linking to RepGet from their site (the badge; rechecked weekly, a removed badge goes back to
  nofollow). **One admin switch** (`platform_controls` key `network_force_nofollow`, Admin ->
  Growth Club) turns every dofollow link into nofollow at once (Google link-scheme risk).
- **Upvotes**: anyone signed in can upvote a profile, once per profile they act as (below, "One account, several profiles"). Our 3 team profiles each upvote a new
  profile once, one per day (days 1-3); the first only once the profile is an hour old (hourly
  job `club-first-upvote`, Daniel 2026-12-08), and the team profiles never receive these
  automatic upvotes themselves. Every upvote emails the owner (at most one upvote email per
  profile per UTC day, respecting "tips and reports" preferences).
- **Business / Website** (Daniel 2026-12-08): a paid Network Pro profile (team, Grow/Scale plan, Pro
  membership - not the free 7-day referral reward; `businessProfileSql` in `lib/club/pro.ts`) is labelled **Business**, every other one
  **Website**. The product is called **Business Pro** in every language (code names stay `pro`).
- **Spam profiles**: an administrator removes one with the X on its Explore card (state
  `removed`, Restore in Admin -> Growth Club). Social networks and platforms
  (`PLATFORM_HOSTS`, `lib/club/handles.ts`) never get a profile.
- **Messages**: Free 10/day, paid 30/day (Pro also 30), per sending profile, per UTC day.
- **Posts** go live immediately; anyone signed in can report one; an administrator removes it.
- **Day-2 email** "get a dofollow link" to new non-paid owners on their second day, and once to
  existing non-paid owners (sent-marker on the profile).
- All 6 languages (en es fr it de ro) for the public pages and the emails.
- Ads in the feed: the blog's AdSense display unit (`NEXT_PUBLIC_ADSENSE_SLOT_ARTICLE_END`).

## Tables (`src/lib/db/club-tables.ts`, migration `drizzle/0110_network.sql`)

All three waves (base, monetisation, engagement) ship as ONE migration, `drizzle/0110_network.sql`
(28 new tables, RLS on every one; the only change to an existing table widens
`paypal_orders_purpose_check` with `club_purchase`). It follows `0109_dec4_blog_founder`.

Every table is created through `lib/db/table.ts` `pgTable`, so RLS is enabled with no policy
(server-only access, like every other table; checked by `rls.postgres.test.ts`).

| table | what | key rules |
| --- | --- | --- |
| `club_profiles` | one public profile per website (or per team blog profile) | `handle` unique (lowercase `[a-z0-9-]`, 2-40); `website_id` unique; `blog_profile_id` unique; `visibility` `visible`/`hidden`/`removed` (+ `removed_at`, `removed_by`: an administrator took it out, migration `club_profile_removed`) |
| `club_profile_upvotes` | one per voting profile per profile | voter = `voter_profile_id`, given by `voter_user_id` (null: the account itself); a team profile's upvote also has `team_profile_id` (-> `blog_profiles`), one per team profile and profile (partial unique indexes, like `blog_post_upvotes`) |
| `club_follows` | profile follows profile | unique pair, no self-follow; `automatic` (0131) |
| `club_posts` | the feed | body 1-3000 chars, optional `link_url`; `report_count`/`reported_at`; `removed_at`/`removed_by` (admin); `deleted_at` (author) |
| `club_post_upvotes` | one per voting profile per post | `voter_profile_id` (null: the account itself), `same_account`, `automatic` (given by a team profile's round, 0131) |
| `club_messages` | private messages between profiles | body 1-2000; `read_at`; `reported_at`/`reported_by` |
| `club_message_days` | daily send counter per sending profile (UTC day) | `(profile_id, day)` unique; the send claims a slot with `sent = sent + 1 where sent < limit` (atomic limit; club.postgres.test.ts fires 25 at once and 10 go) |
| `club_reports` | who reported what | `(target_type, target_id, reporter_user_id)` unique, so one person reports once |

### `club_profiles` columns worth knowing

- `organization_id` - the owning workspace (null for a team profile with no website). Who may
  edit / act as a profile: members of that workspace, or the owner of its `blog_profile_id`
  (`lib/club/ownership.ts`).
- `blog_profile_id` - set for RepGet's own profiles (RepGet, Dumitru Culiuc, Image Studio) so
  their blog comments link to `/@<slug>` and their upvotes come from that profile.
- `dofollow_source` (`plan` | `purchase` | `badge` | `none`) + `dofollow_until` - the **resolved**
  state, recomputed by `syncDofollow` (`lib/club/dofollow.ts`) from the facts below: daily, after
  a badge check, after creation, after a purchase. `plan` ends at the subscription's period end
  plus a grace (`PLAN_GRACE_DAYS`), `badge` at the last check plus `BADGE_GRACE_DAYS`, so a stale
  row expires by itself. Priority: plan > purchase > badge > none.
- `purchased_dofollow_until` / `purchased_dofollow_forever` - the purchase grant (EUR 4.99/year
  sets until = +1 year; EUR 24.99 sets forever). **Next wave writes these** (checkout), then calls
  `syncDofollow([profileId])`.
- `badge_ok`, `badge_checked_at`, `badge_ok_since` - the weekly badge check's result.
- `hide_email_sent_at` - marker: the "your profile is live, hide it in one click" email was sent.
- `dofollow_offer_sent_at` - marker: the day-2 "get a dofollow link" email was sent.
- `created_via` - `backfill` | `onboarding` | `team` | `sync`.

## Modules (`src/lib/club/`)

| file | what |
| --- | --- |
| `config.ts` | every number and key: limits (10/30 messages), paid statuses, grace days, page sizes, control keys, reserved handles, pinned handles. Change behaviour here. |
| `handles.ts` | `handleFromName`, `isValidHandle`, `allocateHandle`, `isListableWebsite` (pure) |
| `links.ts` | `profilePath(locale, handle)` (`/@x`, `/it/@x`), `profileLinkRel` (dofollow -> no rel; else `nofollow ugc noopener`); `profileOtherLinkRel`: the other links of a RepGet team profile (social, pages, contact, offers) are followed, everyone else's keep `nofollow ugc` / `sponsored` (pure) |
| `post-files.ts` | `deletePostFiles`: a post's photos, video, its still and its cover go when its author deletes it; kept when it was reported or removed (evidence) or another post shows them |
| `post-video.ts`, `lib/images/small-copy.ts` | smaller copies told from the file name, no column: `<base>-v1080.webp` has `<base>-w1080.webp` beside it, `<base>-p1080x1920.mp4` has the still `<base>-p1080x1920.jpg` (pure) |
| `dofollow-rules.ts` | `resolveDofollow` (pure: plan > purchase > badge > none, each with its end) |
| `dofollow.ts` | `syncDofollow` (stores the resolved state), `forceNofollowEnabled`, `paidWebsiteIds`/`paidWebsiteSql` |
| `ownership.ts` | `ownedProfiles(userId)`, `canActAs(userId, profileId)` |
| `profiles.ts` | create/ensure (`ensureClubProfileForWebsite`, `ensureTeamClubProfiles`, `backfillClubProfiles`), reads (`listDirectory`, `getProfileByHandle`, `miniRanking`), edits (`updateClubProfile`, `setVisibility`) |
| `feed.ts` | `listFeed`, `createPost`, `reportPost`, `removePost`/`restorePost` (admin), `togglePostUpvote`, `trendingTopics` |
| `messages.ts` | `sendMessage` (limit), `messageQuota`, `listThreads`, `listConversation`, `markRead`, `reportMessage` |
| `upvotes.ts` | `toggleProfileUpvote`, `teamUpvoteRound`, `upvotesReceivedSince`, `toggleFollow`, `followedProfiles` |
| `team-gestures.ts`, `team-gesture-log.ts` | `teamFollowRound`, `teamPostUpvoteRound`: what RepGet's own profiles give by themselves, each once ever (below, "RepGet's own profiles") |
| `badge-rules.ts` | `badgeLinksToRepget(html)` (pure: any <a href> to repget.com) |
| `badge.ts` | `fetchHomepage` (safe fetch), `checkBadges` (weekly) |
| `time.ts` | "2h ago" in the page's language (pure) |
| `emails.ts` | the three lifecycle emails' sends (`sendProfileLiveEmails`, `sendUpvoteEmails`, `sendDofollowOffers`) |
| `email-copy.ts` | their words in six languages, merged into `LIFECYCLE_COPY` |
| `hide-token.ts` | signed one-click "hide my profile" token (HMAC, purpose-prefixed, per workspace) |
| `actions.ts` | `"use server"` actions the pages call (upvote, follow, post, report, message, edit, hide/show, hide-by-token) |
| `business-connections.ts`, `connection-rules.ts`, `connection-actions.ts` | business connections: ask, accept, decline, end (16 Dec 2026, migration 0125) |
| `meet.ts`, `meet-rules.ts`, `meet-actions.ts` | Meet Businesses: visible, listed businesses in an order that stays the same for a UTC day, 20 at a time, never the one the member acts as |
| `passport.ts` | `passportSvg`: the business passport a profile downloads (pure) |
| `rankings.ts` | reputation earned this month or in all by Network businesses, the website listings after them, the side boxes |
| `network-screens.ts`, `screen-index.ts` | which of the redesign's screens are finished (menu, side boxes, sitemap), and when one may be indexed |
| `viewer.ts` | the signed-in viewer's state for a page (`loadViewer`: owned profiles, acting profile, unread; `viewerMarks`: upvoted/following/own ids) |

UI: `src/components/network/` - `network.css` (the design's CSS, generated and scoped under `.rgn`),
`shell.tsx` (3-column frame: join panel / member card, page, Network menu + rails), `menu.tsx`,
`feed-page.tsx`, `explore-page.tsx`, `profile-page.tsx`, `post-card.tsx`, `composer.tsx`,
`buttons.tsx` (upvote, follow, post menu, copy link), `message-form.tsx`, `profile-form.tsx`,
`hide-form.tsx`, `icon.tsx` (the design's icon set), `avatar.tsx`. Copy: `src/lib/i18n/network.ts`.
Admin: `src/lib/admin/growth-club.ts` + `src/app/(site)/admin/growth-club/`.

Emails go through the existing lifecycle sender (`lib/email/lifecycle.ts`): the kill switch, the
claim/dedupe row, the recipient's language and the "tips and reports" preference all apply. Kinds:
`network_profile_live` (essential: it tells an owner their business is public, with the hide link),
`network_upvote` (tips), `network_dofollow_offer` (tips). Copy: `lib/club/email-copy.ts`.

## Routes

Public (marketing roots, all 6 languages, `force-dynamic`, nonce CSP via `src/proxy.ts`):

| address | page | notes |
| --- | --- | --- |
| `/network`, `/<l>/network` | feed (the design's landing) | composer, posts, AdSense every 5 posts, right rail, left join panel for visitors |
| `/network/explore`, `/<l>/network/explore` | directory | Image Studio pinned, then Business, then Website, each by reputation; `?q=` search, `?type=` (`business` / `web`) and `?category=` filters; AdSense in-list; an administrator's X per card; the cards are `directory-cards.tsx`, shared with the feed |
| `/network/meet`, `/<l>/network/meet` | Meet Businesses | one business at a time (`meet-deck.tsx`): Previous, Message, Follow, Save, Skip, Next and the arrow keys; `?type=` as in the directory |
| `/@<handle>`, `/<l>/@<handle>` | public profile | **rewrite** (next.config.ts `beforeFiles`) to `/network/u/<handle>` - `@` folders are parallel-route slots. Falls back to the old customer-story showcase when only a Customer Stories profile has that slug |
| `/network/hide/<token>` | one-click hide page | GET shows a button (mail scanners must not hide anything); the POST hides every profile of the workspace |
| `/network/signed-out?to=<page>` | route handler | a public Network page reached with a dead session cookie: clears the Better Auth cookies, sets `rgn_public` (60 s: the proxy does not rewrite meanwhile) and returns to the public page (`lib/club/member-view.ts`) |
| `/network?filter=` | the feed's buttons | `businesses` (with `?q=` and `?type=`), `opportunity`, `growth` or `poll`, with the same sort, topic, paging and ads; the sponsored placement and the businesses' carousel only in the whole feed; `?compose=<format>` opens the post window (`lib/club/compose-fields.ts`) |
| `/network/opportunities`, `/<l>/network/opportunities` | Business Opportunities | open opportunities (posts of kind `opportunity`, `lib/club/opportunities.ts`): `?category=`, `?q=`, `?view=saved` / `mine` for a member, `?limit=`; "For You" puts what fits the member's profile first (the rule is in that file), a visitor sees the newest; answers are messages with the post attached; `?compose=opportunity` opens the post window |

Redirects (permanent, all languages, `lib/seo/network-routes.ts` `networkRedirects`; rewrites `networkRewrites`):
`/discover` -> `/network/explore`, `/discover/<slug>` -> `/@<slug>`. The backfill gives a website
whose domain matches a Customer Stories profile that profile's slug as its handle, and the team
profiles keep their blog slugs (`repget`, `dumitru-culiuc`, `image-studio`), so old addresses land
on the same business.

Signed-in app (dashboard shell):

| address | page |
| --- | --- |
| `/network/messages` | inbox + conversation + daily quota (`?with=<handle>` opens one) |
| `/network/profile` | edit your profile(s), hide/show, see link status (dofollow/nofollow and why) |

Admin: `/admin/growth-club` - the force-nofollow switch, reported posts (remove/restore),
reported messages, and the "create profiles for existing websites" button (sends the backfill event).

Menu: "Network" sits between Pricing and Blog in the main marketing menu (desktop and phone), and
in the app sidebar.

## Jobs (`src/inngest/functions/club.ts`)

| id | trigger | does |
| --- | --- | --- |
| `club-ensure-profile` | event `club/profile.ensure` `{ websiteId }` (sent at the end of website analysis) | creates the website's profile if it has none |
| `club-backfill` | event `club/backfill.requested` (admin button) | every listable website + team profiles; idempotent; then one `network_profile_live` email per workspace |
| `club-daily` | cron `20 8 * * *` | ensures team profiles and profiles for websites of the last 3 days, `syncDofollow` all, team upvote round (profiles at least an hour old, never team profiles), `teamFollowRound`, `teamPostUpvoteRound`, upvote emails, day-2 offers |
| `club-first-upvote` | cron `5 * * * *` | a new member profile's first team upvote and follow, and a new post's first team upvote, once it is an hour old (`FIRST_UPVOTE_MIN_AGE_MS`) |
| `club-badge-weekly` | cron `0 5 * * 1` | fetches each non-paid profile's website, looks for a link to repget.com, sets `badge_ok`, re-syncs dofollow |

Nothing here runs against production until the lead applies the migration and deploys; the
backfill only runs when an administrator presses its button.

## States

- Profile: `visible` (listed, `/@handle` live) | `hidden` (not listed, `/@handle` 404s, owner
  still sees it in the dashboard) | `removed` (an administrator's X: out of every list, the feed,
  search and the sitemap, `/@handle` 404s for everyone, the owner can neither show it nor act as
  it; Restore in Admin). Team profiles are never hidden by the backfill.
- Link: `dofollow` (source plan/purchase/badge, `until` in the future, switch off) | `nofollow`.
- Post: live | reported (still live, listed in admin) | removed (admin; hidden) | deleted (author).
- Message: unread | read; reported (listed in admin).

## For the next wave (Network Pro, promotions, rewards...)

- (Done in wave 2, see "Monetisation".) Pro membership: add a resolver beside `isPaidWebsite` (`lib/club/dofollow.ts`) and read it in
  `messageLimitFor` (`lib/club/messages.ts`) - limits are in `config.ts`.
- Dofollow purchase: write `purchased_dofollow_*`, call `syncDofollow([id])`. The buy buttons hide
  when the price is not configured.
- Promotions/boosts: `listDirectory` orders by `rank` = (paid first, then upvotes); add a boost term
  there and in `listFeed` (sponsored slot after the composer).
- Reputation/achievements/streaks: new tables keyed on `club_profiles.id`; the profile page has the
  tab strip ready (Overview / Posts) to add tabs.
- Verification: `badge_ok` is the link check; domain verification (DNS/meta) would be new columns.

## Notes and known gaps (base wave, 2026-12-04)

- **Where members see it.** Visitors see the public pages (/network, /network/explore,
  /network/trending, /@handle, /post/<id>) in the marketing shell. A request with a session cookie
  is rewritten by the proxy (src/proxy.ts, lib/club/member-view.ts) to the internal route
  app/(site)/(app)/network-in-app, so a member sees the same pages inside the dashboard (sidebar,
  header, bell) at the same address, as in the design's member view. The app pages (messages,
  notifications, ...) are in the dashboard shell too, and the app sidebar has a "Network" entry
  (lib/nav-items.ts).
- **Acting profile** (`lib/club/acting-choice.ts`, Daniel 2026-12-08). The Network acts as the
  profile of the website selected in the dashboard (the `site` cookie); the account popup in the
  Network menu has an "Act as" switcher: a profile with a website becomes the selected website, one
  without (a team profile) is remembered (`rgn_as`) while the same website stays selected. With
  neither, the first visible profile. The messages page keeps its "as" selector.
- **Feed slots** (`post-rules.ts feedSlots`): AdSense after every 5th post; "Businesses you might
  like" (`businesses-carousel.tsx`, `lib/club/businesses.ts`) once after the 5th post of the
  unfiltered feed, and the ad that would sit there moves one post down. A post's discussion page
  carries the unit under the thread. Comments in the feed open in place (`thread-actions.ts`).
  The carousel shows at least 4 cards (`carouselBusinesses`, 22 Dec 2026): while there are fewer
  Business profiles than that, the empty places go to other listed members, ones the viewer does
  not follow first; never the profile acted as.
- **Team upvotes** go to every visible profile created in the last 7 days (backfilled ones
  included), one team profile a day, the active blog profiles in their order (at most 3 -
  RepGet, Dumitru Culiuc, Image Studio; `TEAM_UPVOTERS`).
- **Emails** only go while Admin -> Emails is on (the lifecycle kill switch). The day-2 offer goes
  to every visible non-paid profile whose website is at least a day old, once (existing ones on
  the first daily run after the profiles exist). Upvote emails are a daily digest (one per
  profile per UTC day), sent by the daily job right after the team's round.
- **Pinned profile.** `PINNED_HANDLES` keeps Image Studio first in the directory (the client's
  2026-11-19 /discover rule); empty the list to drop it.
- **Not built in this wave** (design features for the next agent): post comments, saved posts,
  views, notifications page, photos/video/background/poll posts, profile feedback, featured
  services, contact card, socials, Network Pro, promotions, rewards/streaks, reputation,
  achievements, challenges, verification, the EUR 4.99/24.99 dofollow checkout, analytics.
  (Wave 2 built Network Pro, promotions, promo credits, the dofollow checkout, the Pro contact
  options and showcase, and analytics: see "Monetisation" below.)
- **Old /discover code.** The /discover routes are removed (the redirects answer first); the
  directory component (`app/(marketing)/discover/discover-directory.tsx`) is now unused, and the
  profile showcase (`[slug]/profile-view.tsx`) still serves story-only addresses at /@slug.

## Monetisation (wave 2, 2026-12-04)

Everything the Network sells: the dofollow link upgrade, Network Pro, promo credits, paid
promotions and the two editorial requests. Migration `drizzle/0110_network.sql`
(tables in `src/lib/db/club-pay-tables.ts`, re-exported by `schema.ts`; RLS on like every table;
it also widens `paypal_orders_purpose_check` with `club_purchase`). Every price, duration and
allowance is in `src/lib/club/pay-config.ts`.

### Products (`pay-config.ts` `CLUB_PRODUCTS`)

| product | price | what it does |
| --- | --- | --- |
| `dofollow_year` | EUR 4.99 / year | card: a Stripe subscription (renews); PayPal: one prepaid year. Writes `purchased_dofollow_until` (period end + 3 days) and calls `syncDofollow` |
| `dofollow_forever` | EUR 24.99 once | writes `purchased_dofollow_forever = true`, `syncDofollow` |
| `pro_month` / `pro_year` | EUR 9 / month, EUR 79 / year ("save 27%") | a `club_memberships` row (product `pro`); card renews, PayPal = one prepaid period |
| `showcase` | EUR 4.99 once (Pro only) | unlocks the three-item "Products & services" showcase on the public profile (shown while Pro) |
| `credits_5` / `_10` / `_25` | EUR 1 per credit | promo credits into the profile's wallet |
| `quick_boost` | EUR 2.99 or 3 credits | 24 h "Sponsored" in Explore |
| `featured_profile` | EUR 9.99 or 10 credits | 7 days "Featured" in Explore |
| `visibility_plus` | EUR 24.99 or 25 credits | 30 days "Sponsored" in Explore |
| `promote_post` | EUR 4.99 or 5 credits | 3 days "Sponsored" in the feed (one of the buyer's own live posts) |
| `sponsored_article` | EUR 99 (money only) | request form; paid -> admins emailed, handled by hand |
| `newsletter_spotlight` | EUR 19 or 19 credits | request form; paid -> admins emailed, handled by hand |

Credits price = the euro price rounded up (`creditsPrice`).

### Network Pro (`pro-rules.ts`, `pro.ts`)

A profile is Pro when it is one of RepGet's team profiles, its website's paid plan is a tier in
`PRO_INCLUDED_TIERS` (`grow`, `scale`, `grow_visibility` - a Launch/legacy paid plan keeps the
paid dofollow and 30 messages but not Pro), or it has a live Pro membership (status
active/trialing/past_due and period end + `MEMBERSHIP_GRACE_DAYS` ahead). Pro gives:

- 30 messages a day (`messageLimitFor(paid, pro)`; `isPaidProfile` in `messages.ts` also asks `isProProfile`);
- ad-free Network pages (`components/network/pay/sponsored.tsx` `networkAdFor`: no AdSense unit when any of the viewer's profiles is Pro);
- `PRO_MONTHLY_CREDITS` (5) promo credits per UTC month (`grantProAllowance`, key `pro_allowance:<profile>:<YYYY-MM>`; the daily job and the credits page both call it);
- additional contact options (`club_profile_contacts`: business email, phone, contact page, booking link; edited on /network/pro, shown on /@handle while Pro);
- the optional showcase (EUR 4.99 once, `club_showcase_items`, edited on /network/showcase);
- analytics ranges of 30 and 90 days (Free sees 7) and the engagement panel.

### Promo credits (`promo-credits.ts`) - for the engagement wave

A wallet per **profile**, separate from the app's credits. The balance is the sum of
`club_promo_ledger` rows; every row has a unique `idempotency_key`; a spend takes
`pg_advisory_xact_lock(hashtext('club-promo:<profileId>'))` and checks the sum first, so the
balance never goes below 0 (tested with 12 concurrent spends on real Postgres).

```ts
import { grantPromoCredits } from "@/lib/club/promo-credits";

await grantPromoCredits({
  profileId,               // or organizationId: the workspace's first visible profile is the wallet
  amount: 5,               // whole credits, 1..PROMO_GRANT_MAX (1000)
  reason: "Validated referral",  // shown in the wallet's history
  idempotencyKey: `referral:${referralId}`, // the same key never grants twice
  // kind: "reward" (default) | "purchase" | "pro_allowance" | "refund" | "adjustment"
}, tx /* optional: commit with the reward's own rows */);
// -> { ok: true, profileId, granted: boolean, balance } | { ok: false, error: "no_profile" | "amount" | "key" }
```

`spendPromoCredits(tx, { profileId, amount, idempotencyKey, reason })` must run inside a transaction.

### Promotions (`promotions.ts`, `promotion-rules.ts`)

`club_promotions` (one per purchase): kind, label (`sponsored` | `featured`), `starts_at`,
`ends_at`. Bought again while one runs, the next starts when it ends. Reads only take rows with
`starts_at <= now < ends_at` and not cancelled, so they expire by themselves (no job).
Placement is NOT part of the organic order: `placeSponsored` puts at most
`SPONSORED_SLOTS.explore` (positions 0 and 6) / `SPONSORED_SLOTS.feed` (0 and 8) items into fixed
slots, removes the same item from the organic list on that page, and labels each one
("Sponsored" / "Featured" chip). Only the unfiltered first view gets them (no search, category,
topic, and the feed's "Recommended" sort). Several running promotions rotate hourly
(md5 of id + hour).

### Payments (`purchases.ts`, `pay-actions.ts`, `fulfil.ts`, `stripe-club.ts`, `paypal-club.ts`)

1. `checkPurchase` (ownership via `canActAs`, team profiles refused, Pro/dofollow already owned,
   showcase needs Pro, post must be the buyer's own live post, request form validated) and a
   `club_purchases` row `pending` with the server's price.
2. Card: Stripe Checkout with the product's price id (`mode: payment`, or `subscription` for Pro /
   yearly dofollow), metadata `clubPurchaseId` (also on `subscription_data`). PayPal: the existing
   one-off order flow (`lib/paypal/orders.ts` purpose `club_purchase`, reference = purchase id).
   Promo credits: purchase + spend + grant in ONE transaction.
3. Grant only from the verified payment: `lib/billing/stripe-events.ts` sends sessions,
   subscription events and invoices carrying `clubPurchaseId` (or a known Network subscription
   id) to `stripe-club.ts` before anything else, so a Network subscription never reaches the plan
   sync; PayPal's settle (return page, webhook, sweep) calls `fulfilClubPayPalOrder`.
   `fulfilInTransaction` locks the purchase (`for update`), refuses a session/order that is not
   the purchase's own, and moves `pending -> paid` with the grant in the same transaction: a
   replayed or concurrent webhook grants nothing (tested: 8 concurrent deliveries = 1 grant).
   Renewal invoices are recorded in `payments` (Admin -> Payments) once.
4. Price ids come from the environment; a product without one shows "Coming soon" and no buy
   button (`pay-prices.ts` `payMethodsFor`), so nothing can be bought before the owner creates it.
   Promotions stay payable with promo credits.

Card subscriptions can be stopped from /network/pro and /network/link ("Cancel renewal" =
`cancel_at_period_end`). A cancelled promotion or a refund is handled by hand (Admin).

### Analytics (`stats.ts`)

`club_profile_stats` (profile, UTC day, views, clicks): a view is counted when /@handle renders
for someone who does not own it (bots by user agent left out); a website click by a beacon
(`components/network/pay/click-beacon.tsx` -> `POST /api/network/click`) from any element with
`data-club-click`, so the website link itself stays a direct (dofollow) link. Upvotes and new
followers come from their own tables. No visitor is stored. Not built: discovery sources,
referral analytics (the engagement wave's referrals can add a panel), CSV export.

### Pages (signed-in app, dashboard shell, all 6 languages - `src/lib/i18n/network-pay.ts`)

| address | page |
| --- | --- |
| `/network/pro` | Free vs Pro, monthly/yearly toggle, buy, membership state, cancel renewal, Pro tools (contact options) |
| `/network/promote` | the six offers, the "Create your campaign" dialog (target, credits/card/PayPal, request form), your campaigns |
| `/network/credits` | promo-credit balance, packs, history (Pro allowance granted on arrival) |
| `/network/analytics` | views, clicks, upvotes, followers; 7 days (Free) / 30 / 90 (Pro); chart; top posts |
| `/network/link` | link state; free badge (light/dark, copy HTML) OR EUR 4.99/year OR EUR 24.99 forever |
| `/network/showcase` | Pro: unlock (EUR 4.99) then edit the three placements |

Each takes `?id=<profile id>` (a member with several websites gets a switcher) and shows the
`?paid=success|pending|cancelled|failed` line after a checkout. The public profile shows the
owner a mini "Turn on the dofollow link - free with the badge, or 4,99 EUR without the badge"
card (and Promote) while the link is nofollow, and shows Pro contact options and the showcase.
The Network menu has a "VISIBILITY" group (Analytics, Promote, Website link, Promotional credits,
Network Pro) - `components/network/pay/menu-group.ts`.

### Admin -> Growth Club

`PaySections` (`app/(site)/admin/growth-club/pay-sections.tsx`): what is on sale now, paid
sponsored-article / newsletter requests (status new / in progress / done / declined + note),
Pro and dofollow memberships, running promotions (Stop), the latest purchases, promo-credit
grants and a "grant promo credits by hand" form. All audited (`club.request_updated`,
`club.promotion_cancelled`, `club.promo_credits_granted`). The force-nofollow switch overrides
purchased dofollow too (`isDofollow` checks it first; tested).

### Jobs

`club-pay-daily` (`src/inngest/functions/club-pay.ts`, cron `40 8 * * *`): Pro's monthly promo
credits for every Pro candidate. Promotions need no job; the bought dofollow's end is re-checked
by `club-daily`'s `syncDofollow`.

### Owner setup (before selling)

Create these in **Stripe (live mode)**, currency EUR, then set the env var on Vercel
(Production) to the price id (`price_...`). A product without its env var stays "Coming soon".
PayPal needs nothing new (the existing PayPal credentials; it charges the amounts in
`pay-config.ts`), but it is offered only for products whose Stripe price id is set.

| env var | Stripe product / price |
| --- | --- |
| `STRIPE_PRICE_NETWORK_PRO_MONTHLY` | "RepGet Network Pro" - EUR 9.00, recurring monthly |
| `STRIPE_PRICE_NETWORK_PRO_YEARLY` | same product - EUR 79.00, recurring yearly |
| `STRIPE_PRICE_NETWORK_DOFOLLOW_YEARLY` | "Network dofollow website link" - EUR 4.99, recurring yearly |
| `STRIPE_PRICE_NETWORK_DOFOLLOW_FOREVER` | "Network dofollow website link (forever)" - EUR 24.99, one-time |
| `STRIPE_PRICE_NETWORK_SHOWCASE` | "Network profile showcase" - EUR 4.99, one-time |
| `STRIPE_PRICE_NETWORK_CREDITS_5` | "Network promotional credits x5" - EUR 5.00, one-time |
| `STRIPE_PRICE_NETWORK_CREDITS_10` | "Network promotional credits x10" - EUR 10.00, one-time |
| `STRIPE_PRICE_NETWORK_CREDITS_25` | "Network promotional credits x25" - EUR 25.00, one-time |
| `STRIPE_PRICE_NETWORK_QUICK_BOOST` | "Network Quick Boost (24 h)" - EUR 2.99, one-time |
| `STRIPE_PRICE_NETWORK_FEATURED_PROFILE` | "Network Featured Profile (7 days)" - EUR 9.99, one-time |
| `STRIPE_PRICE_NETWORK_VISIBILITY_PLUS` | "Network Visibility Plus (30 days)" - EUR 24.99, one-time |
| `STRIPE_PRICE_NETWORK_PROMOTE_POST` | "Network Promote a Post (3 days)" - EUR 4.99, one-time |
| `STRIPE_PRICE_NETWORK_SPONSORED_ARTICLE` | "RepGet blog sponsored article" - EUR 99.00, one-time |
| `STRIPE_PRICE_NETWORK_NEWSLETTER` | "Network Newsletter Spotlight" - EUR 19.00, one-time |

Also: the existing Stripe webhook endpoint must keep sending `checkout.session.completed`,
`checkout.session.async_payment_succeeded/failed`, `customer.subscription.*`, `invoice.paid`,
`invoice.payment_failed` (it already does for plans). The amounts set in Stripe should match
`pay-config.ts`; a different amount is still granted but logged. Apply migration 0110 (backup
first) before deploying.
## Wave 2: engagement (reputation, rewards, referrals, comments, polls, verification)

Branch `feat/network-engagement`, migration `drizzle/0110_network.sql` (13 of its tables,
RLS on; the only change to an existing table is `club_reports.target_type` also accepting
`comment`). Tables: `src/lib/db/club-engage-tables.ts` (re-exported at the end of `schema.ts`).
Numbers and keys: `src/lib/club/engage-config.ts`; pure rules: `engage-rules.ts`; words (6
languages): `src/lib/i18n/network-engage.ts` + `network-engage-locales.ts`, re-exported from
`network.ts` as `ENGAGE_COPY`. Styles: `src/components/network/engage.css` (the design's rules for
these classes, scoped like `network.css`).

| table | what | key rules |
| --- | --- | --- |
| `club_rp_events` | reputation ledger, one row per earned event | `(profile_id, event_key)` unique = idempotent; `kind` milestone/vote/helpful/referral; `day` (UTC) for the caps; total = sum |
| `club_activity_days` | qualifying activity per UTC day (the former streak) | `(profile_id, task, source_key)` unique; task contribution/upvote/helpful |
| `club_reward_claims` | milestone claimed | `(profile_id, milestone)` unique = once |
| `club_reward_grants` | what a reward grants (promo credits, Pro days, boost hours) | `idempotency_key` unique; `applied_at` set by the monetisation wave |
| `club_referrals` | sign-up through `/network/join/<handle>` | one per referred user; `validated_at` (verified email AND a website, not the referrer's own workspace) or `rejected_reason` "self" |
| `club_comments`, `club_comment_upvotes` | comments (one level of replies), "helpful" endorsements | body 1-1200; report/remove like posts; one endorsement per profile |
| `club_saves` | saved posts/profiles per member | `(user, type, id)` unique |
| `club_notifications` | per profile | `(profile_id, dedupe_key)` unique (an upvote toggled twice notifies once) |
| `club_polls`, `club_poll_votes` | poll options per post; votes | one vote per profile and poll (unique), the author's own included (Daniel 2026-12-08) |
| `club_challenge_progress` | joined/complete per profile and challenge | self-reported: no reputation |
| `club_verifications` | domain ownership token + result | verified = `verified_at` set AND domain = the profile's current website domain |

**Reputation** (`reputation.ts`, `engage-hooks.ts`): first post +20, complete profile +50 (name,
category, country, tagline, About >= 20 chars), verified domain +100, genuine post upvote +5 (max 5
a day), helpful comment endorsement +10 (max 3 a day), validated referral +100. Anti-abuse: no
reward when the voter may act as the author's profile; the voter must own a Network profile; keys
per (post, voter) so toggling never counts twice; withdrawing an upvote takes it back; an admin
removing a post takes back its upvote reputation; caps are serialised per profile with an advisory
lock. Levels: Newcomer 0, Contributor 500, Established 2,000, Advanced 5,000, Elite 15,000 (design
`RP_LEVELS`); a level-up writes a notification once. Never bought, never spent, never a backlink.

**Rewards**: the milestones (promo credits, a boost, Pro days for a streak or for invitations) ended on 19 Dec 2026;
points took their place ([points.md](points.md)). Nothing new can be claimed. What was claimed stays valid: a grant in
`club_reward_grants` (unique idempotency key) that could not be applied yet is still retried by `club-pay-daily`
(`reward-grants.ts` `applyPendingRewardGrants`), in one transaction that locks the row. Pro days are a
`club_memberships` row with provider `reward` that never renews. `club_activity_days` is still written, so a later
feature can count on it; nothing reads it now.

**Referrals** (`referrals.ts`): `/network/join/<handle>` (route handler) sets `repget_network_ref`
(profile id + time, 30 days) and redirects to `/sign-up`; the Better Auth user-create hook
(`lib/auth.ts`) records the referral for a NEW account; `validateClubReferrals` (daily job and after
a website's profile is created) validates it: +100 reputation and 5 promo credits to the referrer.
Separate from `?ref=` partner links and `/r/` credit referrals.

**Verification** (`verification.ts`): DNS TXT (root or www), `<meta name="repget-verification">` on
the homepage, or `/repget-verify.txt`, checked on the server (system DNS resolver; `safeFetch`,
public internet only); 30-second cooldown; "Verified" chip on the profile. The badge (link to
RepGet) is shown on the same page with a "check now" (same check as the weekly job).

Routes (signed-in, dashboard shell like messages; `?as=<profile id>` for another profile):
`/network/reputation` (reputation, achievements, invitations), `/network/challenges`,
`/network/verify`, `/network/notifications` (`?filter=unread`), `/network/saved` (`?tab=profiles`).
Public pages: post cards gain the author's reputation emblem (levels modal), polls, comments,
bookmark; the composer a Poll tool; profiles a level tag, the Verified chip, Save and an
Achievements section; the rail the member's daily progress; the menu Reputation, Saved,
Notifications and a "Grow your visibility" group (Verification & badge, Challenges).

Admin: reported comments in Admin -> Growth Club (`lib/admin/growth-club-comments.ts`), audited
as `club.comment_removed` / `club.comment_restored`.

Not built (no data source yet): achievements for profile views, website clicks, profile feedback,
collaborations and the weekly editorial award; the design's demo buttons; the credits wallet card
(monetisation); post editing (posts cannot be edited, so a poll never changes after a vote).

## The redesign (16 Dec 2026)

Migration `drizzle/0125_network_dec17.sql` (additive), tables in `src/lib/db/club-redesign-tables.ts`.
Styles: `network-dec17.css` (tokens `--n17-*` and shared classes, loaded by the shell) and one file per
screen. Words: `src/lib/i18n/dec17-network*.ts`, 6 languages. Pages use `ScreenFrame`
(`screen-page.tsx`): the menu, the side columns, the page head. A screen is linked and may be indexed
only when `network-screens.ts` says it is finished and `screen-index.ts` finds something real on it.

| table / column | what |
| --- | --- |
| `club_posts.kind`, `.title`, `.details` | a post, or an introduction, opportunity, launch, growth story or poll (`post-kinds.ts`) |
| `club_opportunities` | an opportunity's category, place, design and whether it is open |
| `club_connections` | one row per pair of businesses: pending, accepted or declined |
| `club_weekly_picks` | Business of the week, by week; **unused since 19 Dec 2026** (Business Discovery removed) |
| `club_collections`, `club_collection_items` | a member's named lists of businesses; **unused since 19 Dec 2026**, kept with their rows (also the `collection` type of `club_saves` and `club_reports`) |
| `club_profiles.open_to` | what the business is open to (`OPEN_TO_KEYS`); written by Edit profile, and added to by a published introduction (`profiles.ts` `addProfileOpenTo`); read by the search |

| address (public, 6 languages) | page | code |
| --- | --- | --- |
| `/network/meet` | one business at a time | `meet-page.tsx`, `meet-deck.tsx`, `lib/club/meet.ts` |
| `/network/explore` | the directory | `explore-page.tsx`, `directory-cards.tsx` (also the search's Businesses tab and the feed's "Explore businesses") |
| `/network/opportunities` | Business Opportunities: categories, search, "Saved" and "Yours" for a member | `opportunities-page.tsx`, `opportunity-cards.tsx` (also the search's Opportunities tab), `lib/club/opportunities.ts` |
| `/network/rankings` | reputation earned this month or in all (`?period=all`), "Trending" = the last 7 days (`?tab=trending`) or the last 30 (`&period=30`), both rolling | `rankings-page.tsx`, `lib/club/rankings.ts` |
| `/network/search` | one search over businesses, posts, opportunities, stories, polls and products (`?q`, `?type`, filters); "/" opens it, on phones also the magnifier beside "Menu"; a profile opened from it says "Back to search" (`search-return.ts`); never indexed; a limit per visitor (`search-limit.ts`) | `search-page.tsx`, `search-workspace.tsx`, `lib/club/network-search.ts` |
| `/@<handle>` | the dark Business Passport header, its download, Business in focus with Connect | `profile-page.tsx`, `passport-button.tsx`, `profile-focus.tsx` |

**Business Discovery** (`/network/discovery`: Business of the week, Business Match, collections, the list of
connections) was removed on 19 Dec 2026 (Daniel: too similar to Explore Businesses), with its menu item, words,
admin sections and code. The address redirects permanently to `/network/explore` in every language. Connect itself
stays: on introductions and profiles, and a request is answered on the other business's profile, where its
notification leads.

**Rankings** use `club_rp_events` only. Podium and positions are for Network businesses that earned
something in the period; every website listing follows them with "—", by its points (`rankings.ts` `listingsAfterRanking`),
within the same "Show more" pages.

**The post window** (`composer.tsx`, `compose-modal.tsx`, `compose-form.tsx`, `compose-preview.tsx`): nine
formats beside a live preview, opened by the composer's tools, `?compose=<format>` or `compose-open.tsx`;
the fields and their checks are in `compose-fields.ts` and `post-kinds.ts`. The kinds with fields of their
own are saved by `kind-posts.ts` and drawn by `post-feature.tsx`, the same card in the feed, on the post's
page and in the preview. A growth story's numbers are the member's own and say so. An answer to an
opportunity is a private message with the post attached (`opportunities.ts` `respondToOpportunity`).
Opportunities start empty: none are made up.

## One account, several profiles (18 Dec 2026)

Migration `drizzle/0128_network_acting_profile.sql`. One login may run several businesses and acts as one
at a time (`acting-choice.ts`). Towards the others it is like any visitor: `viewerMarks` gives `own`, the
acting profile alone ("You", no Follow or Message), and `manage`, every profile of the account (Edit and
Delete in the post menu and on comments, naming the author). Their profile pages offer "Act as ...".

- **Votes belong to a profile** (`voting.ts`): `voter_profile_id` on the upvotes of posts, profiles and
  comments and on feedback's. Null is a vote of the account itself: a member without a profile, or a row
  written before. Those count as the account's first profile's (`ownership.ts` `ownedProfiles`), so nobody
  votes twice. The migration moved the old votes to that profile; no count changed.
- **Nothing inside one account counts** (`ownership.ts` `sameAccount`): an upvote, comment, follow or
  feedback between profiles that one person runs is shown, but gives no reputation, streak activity,
  notification or email. Such votes are written with `same_account` and left out of the feed's recommended
  order, trending, the directory and the rankings. Several profiles of one login that upvote somebody
  else's post reward and notify its author once.
- **The comment box** says "Commenting as" and lets a member with several profiles choose. The server
  refuses a profile that is not theirs. The same on the blog ([blog.md](blog.md), "Comments").

**Top posts** (`top-posts.ts`, `club_top_posts`): up to ten posts chosen and ordered in Admin -> Growth Club,
each change in the audit log. The choice is separate from the place: with `TOP_POSTS_ON_FEED` (`config.ts`)
they open the Community Feed, unfiltered and in its recommended order, with no label. A deleted or hidden
one is skipped. The post promoted above the feed is left out of the stream, so no post is there twice.

**Ads**: a profile's Posts tab has the feed's unit at the feed's places (`feedSlots`), by the same rules
(`pay/sponsored.tsx` `networkAdFor`), and none on the pages of one's own profiles.

**Videos** without a still (before 16 Dec 2026) ask for their first picture with `#t=0.1`
(`post-video.ts` `firstPicture`), as phones show none by themselves; only the metadata is loaded before Play.

## Joining with Free or Business Pro (19 Dec 2026)

While `network_points` is on ([points.md](points.md)), someone who signs up for the Network chooses there, after the website
step: **Free** or **Business Pro**. It is the Network's branch of `/onboarding/plan` (`network-join-step.tsx`), so it shows
only to a sign-up that came for the Network; the RepGet plans are one link away. While the switch is off that branch is the
former one.

- **Free** goes straight on to the profile review. **Business Pro** opens the Network's checkout (`startClubCheckoutAction`)
  with the prices of `pay-config.ts` and comes back to the same review. Without a Stripe price or PayPal plan the card says
  "Available soon" and the server refuses it.
- The choice is a row in `network_registrations` (`registration.ts`): `pro` is what was chosen, not proof of payment. Pro
  itself is the membership (`pro.ts`). Neither is a RepGet plan and neither starts the Free plan.

### The dashboard without a plan

Such a website, and one whose plan or free Grow period ended, keeps the whole dashboard menu (`src/lib/plans/locked-dashboard.ts`
`keepsLockedDashboard`). Somebody who came for a plan and has not chosen one is still sent to the plan step.

- **Open**: the Network, Earn Credits, Website Improvements, Website Redesign, New website. The improvement scan looks at these
  websites once, by the rule and the daily limits of Free ones (`opportunities/service.ts` `planSql`).
- **Locked**: the tools in `locked-tools.ts`. The menu item has a lock and opens `/locked/<tool>`: what the tool does, its clip,
  and one button to the plans. A tool's own address opens the same view (`billing/require-plan.ts`).
- `/dashboard` is a page of its own: what is open, the points, the tools of a plan (`components/locked/network-home.tsx`).

**The lock is only a picture.** What refuses is the server behind each tool: `checkLimit`, `isEntitledToSpend`, `socialAccess`,
`videoAccess`. `locked-dashboard.test.ts` asks them all for such a website. Settings that spend nothing (connecting Google, brand
colours, a publishing connection) never asked for a plan and still do not.

## RepGet's own profiles (19 Dec 2026)

Migration `drizzle/0131_network_team_gestures.sql`. The three team profiles (the active blog profiles in their
order, `teamUpvoters`) do two things by themselves besides the profile upvotes (`team-gestures.ts`):

- **They follow every member profile**, Free and Pro: one a day, the first an hour after the profile appears.
  Never a team profile, a hidden or unlisted one, or one of the same account. The profile gets the normal
  in-app notification; no email.
- **They upvote every live post** of the last 30 days: one a day, three in all, the first an hour after it is
  published. A profile never upvotes its own post, so a post by a team profile gets the other two. Nobody is
  notified.

**Once each, ever**: `club_team_gestures` keeps a row for each, also after the follow or the upvote is taken
back; a person who takes one back as a team profile writes the row too (`team-gesture-log.ts`), and what was
given by hand counts. What is older than a few days is caught up by the daily run, at most 50 follows and 100
post upvotes a run (`config.ts` `TEAM_FOLLOW`, `TEAM_POST_UPVOTE`).

**They count as nothing a person gave**: `automatic` on `club_follows` and `club_post_upvotes`. The numbers on
the cards include them. Reputation, streaks, achievements, the order of "Recommended" and of Trending
(`upvoteWeight`) and RepGet Impact leave them out: every post gets the same three, so they say nothing about it.

## A post's text, photos and video (19 Dec 2026)

- **A hashtag is shown once**: it is a link in the text. Only while "See more" hides some are those listed as
  links below (`post-rules.ts` `hiddenTopics`, `post-text.tsx`); opened, they are gone again.
- **Several photos at once**: the field says so; chosen together, dropped anywhere on the post window or pasted,
  up to the limit, in the order given. Those over it are counted in the message. Files chosen before the limit
  has arrived wait for it.
- **A video's cover** (`video-cover.tsx`, `club_posts.video_cover_url`): the slider takes a moment of the video, or
  the author uploads a picture; also when editing the post. It stays in the browser until Publish or Save and
  is then sent like a photo (`/api/network/post-image`, "use" = "cover": checked and re-encoded, no thumbnail).
  A picture of another shape is put whole on a dark frame of the video's shape, so the player keeps its size.
  Without a choice the automatic still is shown.

**Phones**: the fixed bottom bar's room is under the site's footer (`shell.css`), not between the page and the
footer; "Recommended / Latest" stands beside "Community feed".

## Daniel's ticket of 22 Dec 2026

### Polls never close

"Pool votes should not having expiring vote time. Make sure also old pool can be voted for unlimited time." A poll
takes votes for as long as its post is live (`polls.ts` `votePoll` has no time check). The post window has no
"Voting duration" any more and no card says "Voting closes". Migration `0136_network_polls_open` clears the end of
the polls published between 16 and 22 Dec 2026 (`club_polls.ends_at` stays in the table, always null; safe to run
twice). A poll can still be edited only until its first vote.

### Editing only in the first 30 minutes

"Posts can be edited within 30 minutes, after this period clients can't edit posts anymore." `config.ts`
`NETWORK_POST_EDIT_MINUTES` (30), rule in `edit-window.ts` (pure): open while `now < created_at + 30 min`; an edit
does not move the window. The server refuses later edits of every kind (`feed.ts` `updatePost`, `kind-posts.ts`
`updateKindPost`: error `edit_closed`, after the ownership check, before a poll's "nobody voted yet" check), and the
post window says so (`DEC22_NETWORK_COPY.edit.closed`, 6 languages). The post's "..." menu offers "Edit post" only
inside the window, with "You can edit it for N more minutes." under it (worked out when the menu opens). An
administrator's remove/restore is not limited.

### The new "Find us on RepGet Network" badge

"For future mentions we need to update our graphic, this current already shared don't remove - we need to make the
'R' our favicon." `badge-markup.ts`: `badgeMarkup` (offered on /network/link from now on) draws RepGet's mark
(traced from the logo, `BRAND_MARK_PATHS`, the brand orange gradient) as an inline SVG in place of the orange letter
R; the words, the sizes, the link (`/@handle`, `rel="nofollow"`) and the arrow stay. It loads nothing (no image, no
script), so it works on any website. `classicBadgeMarkup` is the former snippet, byte for byte (tested): the copies
already on websites are theirs and keep working, and the weekly badge check finds both (`badge-rules.ts`: any link
to repget.com). The in-app tiles (`pay/badge-tiles.tsx`) show the same mark.

### @mentions

"Mention other businesses by typing @business name, it searches once you start writing, same as Facebook."

- **Typing** (`components/network/mention-box.tsx`, in the post window's main text of every format and in the comment and
  reply boxes): "@" and a letter (at the start or after a space, up to 3 words) asks `GET /api/network/mention?q=`
  (signed-in only, search limit per visitor) after 220 ms; up to 8 visible, listed businesses whose name or a word of it,
  or whose handle, starts with what was typed. Up/Down, Enter or Tab, Escape (closes the list only), click or tap. The box
  shows "@Business name"; the chosen ones are kept beside the text (`ComposeFields.mentions`) and sent as tokens.
- **Stored** in the text as `@[Business name](<profile id>)` (`mention-rules.ts`). Before saving, the server rewrites
  every token (`mentions.ts` `cleanMentions`, in `createPost`, `updatePost`, `createKindPost`, `updateKindPost`,
  `addComment`): the name becomes the profile's real one; a hidden, removed, unlisted or unknown profile, or one past
  `MENTIONS_MAX` (10 different businesses), becomes plain "@name". A token typed by hand cannot put one name on another
  business's link.
- **Shown** as a link (`post-text.tsx`, class `post-mention`) to `/network/m/<id>?l=<locale>`, which redirects (307,
  noindex) to the business's current `/@handle`, or to Explore when it cannot be shown: renames and new handles never break
  it. Search rows, the post page's description and Admin's top posts show "@name" (`mentionsToPlain`). "See more" never
  cuts a token.
- **Told**: a notification of kind `mention` ("{name} mentioned you", in a post / in a comment) to each mentioned
  business, once per post or comment (dedupe key `mention:post:<id>` / `mention:comment:<id>`; an edit within the 30
  minutes tells only new ones), never to profiles of the writer's own account. The Network has no blocking between
  businesses; hidden and removed profiles are left out.

### Tagging businesses on a post

"To be possible to tag persons in the network. So it shows for example imagestudio & dumitruculiuc like on other
socials." Migration `0137_network_post_tags` (table `club_post_tags`, `src/lib/db/club-dec22-tables.ts`).

- **The post window** (`compose-tags.tsx`, every format, members only): "Tag businesses", a search with the @mention
  suggestions, chips with x, up to `TAGS_MAX` (10). Sent as `tagIds`; `feed-actions.ts` saves them after the post
  (`post-tags.ts` `setPostTags`: only visible, listed businesses, never the author, in the chosen order; an edit
  replaces the list).
- **The post's head** (`post-tags.tsx` `TaggedNames`, also in the preview): "Image Studio & Dumitru Culiuc",
  "A, B & C", "A, B, C & D"; more than 3: "A, B, C & 2 more", which opens the whole list. Each name links to the
  profile. Read with every post (`feed.ts` `tagsJson`): visible profiles whose tag is on.
- **Told**: a notification `tag` ("{name} tagged you in a post") to each newly tagged business, once per post, never to
  the author's own profiles.
- **Taking a tag off**: a tagged business (any profile of its account) has "Remove my tag" in the post's menu
  (`removeTagAction`). The row keeps `removed_at`, so the author's next edit does not put it back.

### Photos and videos in the same post

"To be possible adding in the same post photos and videos." Migration `0138_network_mixed_media` adds
`club_post_images.kind` (`photo` by default, so every older row stays a photo; `video`).

- **The rule** (`post-rules.ts`): a post's list holds up to `NETWORK_POST_MAX_IMAGES` (10) items in the order chosen, at
  most `NETWORK_POST_MAX_VIDEOS` (2) of them videos; both are constants Daniel may change. A video item must be a video
  file of the member's own upload folder (`feed-actions.ts` `mediaIsTheirs`); its still and size are read from its own
  address (`post-video.ts` `videoStill`), never taken from the browser. `club_posts.image_url` keeps the first photo
  (`firstPhoto`); a list of videos only has none. The Video format is unchanged: one video with its chosen cover, alone.
- **Admin's switch** `network_multi_photo` works as before: off, a post has one item and the Photo format takes photos
  only; on, the Photo format says "Choose photos or videos" and also takes MP4, MOV or WebM videos of up to 50 MB
  (chosen, dropped or pasted), uploaded like the Video format's video (`post-video-upload.ts`, with its automatic
  still).
- **The post window** (`compose-photos.tsx`): a video's tile shows its still or first picture, a "Video" mark and
  "Uploading the video..." while it uploads (no percentage: the upload does not report one); it moves, gets alt text and
  is removed like a photo. The live preview draws the same gallery.
- **The feed** (`post-gallery.tsx`): the same layouts as photos; a video's tile shows its still (or the first picture
  the browser draws) with a play mark; nothing plays by itself. The lightbox plays it with its controls; there a swipe
  or an arrow key on the video works the video, not the lightbox.
- **Deleting a post** (`post-files.ts`): the videos of its list go with their stills, as the Video format's video.
- **Not built**: a chosen cover for a video inside a mixed post (it uses the automatic still, or the first picture).

### Automatic comments from the team profiles

"To add auto comments from our 3 profiles on each repget network post, but just do it randomly time, 1 in about
15-28min, a second one in about 1.5-4, and third one 4.4-7 hours so they all look natural." Migration
`0139_network_team_comments` (table `club_team_comments`, `src/lib/db/club-dec22-tables.ts`).

- **Admin switch** `network_team_comments` (Admin -> Growth Club, "Automatic comments from the team profiles", next to
  the multi-photo switch): OFF by default (a missing row is off). Off, nothing is queued; every step of a run asks
  again, so turning it off stops the runs under way.
- **When**: every post published through the post window (`feed-actions.ts` `publishFeedPostAction`, `actions.ts`
  `publishPostAction`) calls `scheduleTeamComments` (`team-comments.ts`), which queues `club/post.team-comments` (event
  id per post). Posts written by other code (for example RepGet's own social publishing) get comments only if that code
  calls `scheduleTeamComments` too.
- **The job** (`src/inngest/functions/club-team-comments.ts`): `plan` -> `write` -> for each comment `sleepUntil` its
  time -> `comment-N`. The plan draws how many comments the post gets: 1, 2 or 3, equally likely
  (`teamCommentCount`; Daniel, 22 Dec 2026: "not natural to having everywhere number 3 ... randomly 1-3 comments from
  our profiles always, and all the same day"). It picks that many different team profiles (the active blog profiles'
  visible Network profiles, at most `TEAM_UPVOTERS`) in a random order and a uniform random time in each of the first
  windows (`team-comment-rules.ts` `TEAM_COMMENT_WINDOWS`: 15-28 min, 90-240 min, 264-420 min after the post's
  `created_at`; so all within 7 hours), stored in `club_team_comments`, so a replay reads them back.
- **Skipped**: a post of a team profile; a post of a business of the same account as a team profile (that profile is
  left out, and with none left the post is skipped); polls (our choice: a comment that does not answer the question
  reads oddly, and answering means voting, which the team does not do by itself); a post with almost nothing to read
  (fewer than 3 words in its title, text and pictures' alt text: a comment could only guess); a post removed, deleted
  or whose business is hidden (checked at the plan and again before each comment).
- **Writing**: one AI call per post (`askClaude`, `MODELS.GENERATION` = Claude Opus 5.5, effort low) writes the
  comments, one per planned profile, in the post's language: 1-2 short sentences about something specific in the post,
  different from each other, no hashtags, links or @mentions, no sales talk, never a made-up experience. Each answer
  is checked (`checkedTeamComment`: 20-280 characters, no address, @ or hashtag, no sales words); one that fails is
  not posted (its row is skipped "no_text"). Its cost is recorded in Admin -> Spending as `network_team_comments`.
  Without `ANTHROPIC_API_KEY` nothing is written and nothing posted.
- **Posting** (`postTeamComment`): with the row locked, once: the comment goes through `addComment` (mentions,
  the "comment" notification to the post's business) but not the members' daily limit (`team: true`); the row keeps
  `comment_id`, or `skipped` with the reason (off, gone, no_text, profile). A retried or replayed step finds the row
  done and posts nothing.
