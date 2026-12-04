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
- **Upvotes**: anyone signed in can upvote a profile, once. Our 3 team profiles each upvote a new
  profile once, one per day (days 1-3); every upvote emails the owner (at most one upvote email
  per profile per UTC day, respecting "tips and reports" preferences).
- **Messages**: Free 10/day, paid 30/day (Pro also 30), per sending profile, per UTC day.
- **Posts** go live immediately; anyone signed in can report one; an administrator removes it.
- **Day-2 email** "get a dofollow link" to new non-paid owners on their second day, and once to
  existing non-paid owners (sent-marker on the profile).
- All 6 languages (en es fr it de ro) for the public pages and the emails.
- Ads in the feed: the blog's AdSense display unit (`NEXT_PUBLIC_ADSENSE_SLOT_ARTICLE_END`).

## Tables (`src/lib/db/club-tables.ts`, migration `drizzle/0109_network_base.sql`)

Every table is created through `lib/db/table.ts` `pgTable`, so RLS is enabled with no policy
(server-only access, like every other table; checked by `rls.postgres.test.ts`).

| table | what | key rules |
| --- | --- | --- |
| `club_profiles` | one public profile per website (or per team blog profile) | `handle` unique (lowercase `[a-z0-9-]`, 2-40); `website_id` unique; `blog_profile_id` unique; `visibility` `visible`/`hidden` |
| `club_profile_upvotes` | one per voter per profile | voter = `voter_user_id`; a team profile's upvote also has `team_profile_id` (-> `blog_profiles`), one per team profile and profile (partial unique indexes, like `blog_post_upvotes`) |
| `club_follows` | profile follows profile | unique pair, no self-follow |
| `club_posts` | the feed | body 1-3000 chars, optional `link_url`; `report_count`/`reported_at`; `removed_at`/`removed_by` (admin); `deleted_at` (author) |
| `club_post_upvotes` | one per user per post | |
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
| `links.ts` | `profilePath(locale, handle)` (`/@x`, `/it/@x`), `profileLinkRel` (dofollow -> no rel; else `nofollow ugc noopener`) (pure) |
| `dofollow-rules.ts` | `resolveDofollow` (pure: plan > purchase > badge > none, each with its end) |
| `dofollow.ts` | `syncDofollow` (stores the resolved state), `forceNofollowEnabled`, `paidWebsiteIds`/`paidWebsiteSql` |
| `ownership.ts` | `ownedProfiles(userId)`, `canActAs(userId, profileId)` |
| `profiles.ts` | create/ensure (`ensureClubProfileForWebsite`, `ensureTeamClubProfiles`, `backfillClubProfiles`), reads (`listDirectory`, `getProfileByHandle`, `miniRanking`), edits (`updateClubProfile`, `setVisibility`) |
| `feed.ts` | `listFeed`, `createPost`, `reportPost`, `removePost`/`restorePost` (admin), `togglePostUpvote`, `trendingTopics` |
| `messages.ts` | `sendMessage` (limit), `messageQuota`, `listThreads`, `listConversation`, `markRead`, `reportMessage` |
| `upvotes.ts` | `toggleProfileUpvote`, `teamUpvoteRound`, `upvotesReceivedSince`, `toggleFollow`, `followedProfiles` |
| `badge-rules.ts` | `badgeLinksToRepget(html)` (pure: any <a href> to repget.com) |
| `badge.ts` | `fetchHomepage` (safe fetch), `checkBadges` (weekly) |
| `time.ts` | "2h ago" in the page's language (pure) |
| `emails.ts` | the three lifecycle emails' sends (`sendProfileLiveEmails`, `sendUpvoteEmails`, `sendDofollowOffers`) |
| `email-copy.ts` | their words in six languages, merged into `LIFECYCLE_COPY` |
| `hide-token.ts` | signed one-click "hide my profile" token (HMAC, purpose-prefixed, per workspace) |
| `actions.ts` | `"use server"` actions the pages call (upvote, follow, post, report, message, edit, hide/show, hide-by-token) |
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
| `/network/explore`, `/<l>/network/explore` | directory | paid first, then upvotes; `?q=` search, `?category=` filter; AdSense in-list |
| `/@<handle>`, `/<l>/@<handle>` | public profile | **rewrite** (next.config.ts `beforeFiles`) to `/network/u/<handle>` - `@` folders are parallel-route slots. Falls back to the old customer-story showcase when only a Customer Stories profile has that slug |
| `/network/hide/<token>` | one-click hide page | GET shows a button (mail scanners must not hide anything); the POST hides every profile of the workspace |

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
| `club-daily` | cron `20 8 * * *` | ensures team profiles and profiles for websites of the last 3 days, `syncDofollow` all, team upvote round, upvote emails, day-2 offers |
| `club-badge-weekly` | cron `0 5 * * 1` | fetches each non-paid profile's website, looks for a link to repget.com, sets `badge_ok`, re-syncs dofollow |

Nothing here runs against production until the lead applies the migration and deploys; the
backfill only runs when an administrator presses its button.

## States

- Profile: `visible` (listed, `/@handle` live) | `hidden` (not listed, `/@handle` 404s, owner
  still sees it in the dashboard). Team profiles are never hidden by the backfill.
- Link: `dofollow` (source plan/purchase/badge, `until` in the future, switch off) | `nofollow`.
- Post: live | reported (still live, listed in admin) | removed (admin; hidden) | deleted (author).
- Message: unread | read; reported (listed in admin).

## For the next wave (Network Pro, promotions, rewards...)

- Pro membership: add a resolver beside `isPaidWebsite` (`lib/club/dofollow.ts`) and read it in
  `messageLimitFor` (`lib/club/messages.ts`) - limits are in `config.ts`.
- Dofollow purchase: write `purchased_dofollow_*`, call `syncDofollow([id])`. The buy buttons hide
  when the price is not configured.
- Promotions/boosts: `listDirectory` orders by `rank` = (paid first, then upvotes); add a boost term
  there and in `listFeed` (sponsored slot after the composer).
- Reputation/achievements/streaks: new tables keyed on `club_profiles.id`; the profile page has the
  tab strip ready (Overview / Posts) to add tabs.
- Verification: `badge_ok` is the link check; domain verification (DNS/meta) would be new columns.

## Notes and known gaps (base wave, 2026-12-04)

- **Where members see it.** The public pages (/network, /network/explore, /@handle) use the
  marketing shell for everyone; a signed-in member sees their profile card instead of the join
  panel and the menu unlocks. Messages and profile editing are app pages (dashboard shell), and
  the app sidebar has a "Network" entry (lib/nav-items.ts). The design's member view puts the
  whole feed inside the dashboard shell; that would need a cookie-based rewrite and is not built.
- **Acting profile.** A member with several websites acts as their first visible profile on the
  public pages; the messages page has an "as" selector, and /network/profile?id= edits each.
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
- **Old /discover code.** The /discover routes are removed (the redirects answer first); the
  directory component (`app/(marketing)/discover/discover-directory.tsx`) is now unused, and the
  profile showcase (`[slug]/profile-view.tsx`) still serves story-only addresses at /@slug.

## Wave 2: engagement (reputation, rewards, referrals, comments, polls, verification)

Branch `feat/network-engagement`, migration `drizzle/0110_network_engagement.sql` (13 new tables,
RLS on; the only change to an existing table is `club_reports.target_type` also accepting
`comment`). Tables: `src/lib/db/club-engage-tables.ts` (re-exported at the end of `schema.ts`).
Numbers and keys: `src/lib/club/engage-config.ts`; pure rules: `engage-rules.ts`; words (6
languages): `src/lib/i18n/network-engage.ts` + `network-engage-locales.ts`, re-exported from
`network.ts` as `ENGAGE_COPY`. Styles: `src/components/network/engage.css` (the design's rules for
these classes, scoped like `network.css`).

| table | what | key rules |
| --- | --- | --- |
| `club_rp_events` | reputation ledger, one row per earned event | `(profile_id, event_key)` unique = idempotent; `kind` milestone/vote/helpful/referral; `day` (UTC) for the caps; total = sum |
| `club_activity_days` | qualifying activity per UTC day (the streak) | `(profile_id, task, source_key)` unique; task contribution/upvote/helpful |
| `club_reward_claims` | milestone claimed | `(profile_id, milestone)` unique = once |
| `club_reward_grants` | what a reward grants (promo credits, Pro days, boost hours) | `idempotency_key` unique; `applied_at` set by the monetisation wave |
| `club_referrals` | sign-up through `/network/join/<handle>` | one per referred user; `validated_at` (verified email AND a website, not the referrer's own workspace) or `rejected_reason` "self" |
| `club_comments`, `club_comment_upvotes` | comments (one level of replies), "helpful" endorsements | body 1-1200; report/remove like posts; one endorsement per member |
| `club_saves` | saved posts/profiles per member | `(user, type, id)` unique |
| `club_notifications` | per profile | `(profile_id, dedupe_key)` unique (an upvote toggled twice notifies once) |
| `club_polls`, `club_poll_votes` | poll options per post; votes | one vote per profile and poll (unique), never the author's |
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

**Rewards** (`rewards.ts`): a live post, a genuine upvote received or a helpful endorsement
received makes the UTC day count; streak = consecutive days (alive until the end of the next day).
Milestones (best streak / validated referrals), each claimed once: 7 days = 5 promo credits, 14 = 10,
30 = 24-hour profile boost, 5 referrals = 7 days of Network Pro (one-time, no renewal). Grants go
through `promo-credits.ts` `grantPromoCredits` and `pro-grants.ts` `grantProTrialDays` /
`grantProfileBoost` - **stubs** (`// STUB: replaced by feat/network-monetisation`) that only record
the grant in `club_reward_grants`; the monetisation wave replaces them (same signatures) and applies
unapplied rows.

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
`/network/reputation` (reputation, rewards, achievements, invitations), `/network/challenges`,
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
