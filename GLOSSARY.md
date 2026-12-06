# RepGet glossary

The words RepGet's code and its owner use, what each means in the code, and the rule that must hold. Use these terms in tickets, tests and code. Checked against `main` at `9a6dbc99` (3 December 2026); paths are under `src/` unless shown otherwise.

Where a word has two meanings, both are listed. **Open questions** at the end are product decisions nobody has made yet; do not settle them in code.

## People, workspaces and websites

**Workspace** — a Better Auth `organization`. Sign-up creates one, with the new user as `owner` (`lib/auth.ts`). Members are rows in `member`. Credits belong to a workspace.

**Website** — a `websites` row. Its `organization_id` is the workspace that **owns and pays for** it.

**Website owner** — any member of the workspace that owns the website (`requireWebsite` returns `access: "owner"`, `lib/tenant.ts`). The member's workspace role is not checked here.

**Invited editor / viewer (guest)** — a person from another workspace invited to one website through `website_members` (`role` is `editor` or `viewer`; owners are never stored there). Viewers cannot write (`lib/websites/require-editor.ts`). `isGuestContext(ctx)` is true when the actor's workspace is not the owner's.

**Payer: `ownerOrgId` vs `actorOrgId`** — in `WebsiteContext` (`lib/tenant.ts`):

- `ownerOrgId`: the website's workspace. Use it for **anything that costs money or belongs to the site**: credits, allowances, usage, job ownership, owner notifications.
- `actorOrgId`: the caller's own workspace. Authorization and audit only. Never billing.
- `orgId`: legacy name, always equal to `actorOrgId`. About 150 call sites still read it. New code names `ownerOrgId` or `actorOrgId` explicitly.

> **Invariant:** an invited editor's action bills the website owner's workspace, never the editor's. (Guests were once charged on their own workspace; see the comment on `ownerOrgId`.)

**Selected website** — the `site` cookie (`lib/websites/selected.ts`): a remembered preference, not a permission. The URL wins over the cookie.

**"Team member"** — two meanings. In the partner program, a user invited into someone else's workspace (they never earn commission). In blog engagement code, RepGet's own staff. Say which.

## Credits

**Credit balance** — the sum of a workspace's `credit_ledger` rows. There is no stored counter. Ledger types: `plan_grant`, `daily_grant`, `purchase`, `referral`, `reward`, `partner_commission`, `link_given`, `link_received`, `refund`, `adjustment`, `spend`, `spend_refund`. Details: [docs/credits.md](docs/credits.md).

**Available credits** — balance minus credits held by open backlink requests (`backlink_requests.credits_reserved` with status `pending` or `matched`; `walletOf` in `lib/credits/spend.ts`). Backlinks are the only credit hold.

**Spend / charge** — `chargeCredits` / `spendCredits` (`lib/credits/spend.ts`): a `credit_spends` row and a negative `spend` ledger row, written **inside the caller's transaction** under the advisory lock `credits:<org>`. Priced actions: `audit_rerun`, `social_post`, `video_post`, `video_ideas`, `chat_message` (`lib/credits/prices.ts`; prices are admin settings).

**Charge key** — `credit_spends.idempotency_key` is unique: a repeated key returns the earlier spend instead of charging again.

**Refund** — `refundSpend` marks the spend `refunded_at` once and writes one `spend_refund` row.

> **Invariants:** a repeated request key creates at most one charge; a failed operation is refunded once, never twice; a charge runs in a transaction (the lock ends with the statement otherwise).

**Kinds of credit** — none expire ([docs/credits.md](docs/credits.md), `lib/credits/daily.ts`):

- *Monthly plan credits* (`plan_grant`): `plans.monthly_credits`, granted per subscription per period, only while the subscription is `active` (not trialing, not past due).
- *Daily credits* (`daily_grant`): a manual check-in, once a day. Three amounts, all admin settings: paid plans (`daily_free`), trial days 1–3 (`trial_daily_free`), Free plan (`free_daily_free`).
- *Purchased*: packs and quote top-ups (`/credits/buy`).
- *Earned*: referrals, Earn Credits rewards ([docs/earn-credits.md](docs/earn-credits.md)), backlinks given, partner commission taken as credit.

**Allowance** — a plan limit, **not** a credit balance. Articles per website per monthly window (`plans.article_limit`) and keywords (`keyword_limit`), enforced in `lib/usage.ts`. Allowance capacity is held in `spend_reservations` (`reserved` → `consumed` | `released`), which despite the name are **not** credit reservations. `plans.social_post_limit` is shown to customers but not metered: posts cost credits. Videos have no allowance; each make costs `video_post` credits.

## Plans and billing

**Plan row** — one tier at one interval in `plans`, unique per (`tier`, `interval`, `catalog_version`). A row is **never repriced**: subscribers keep their row's limits and price. Defined in `scripts/plan-catalog.mjs`; [docs/plan-catalog.md](docs/plan-catalog.md).

**Current vs legacy catalog** — `catalog_version` 2 is on sale (`grow`, `scale`, monthly and annual, plus the monthly `grow_visibility` bundle). `launch` is retired from sale (`RETIRED_FROM_SALE_TIERS`, `lib/plans/free-plan.ts`) but its rows remain. Version 1 rows remain for existing subscribers. A customer's displayed plan can therefore differ from what is on sale today.

**Subscription** — per **website**: each `subscriptions` row has a `websiteId`. There is no workspace-wide subscription. Statuses that give allowance: `active`, `trialing`, `past_due`.

**Free plan** — not a plan row: `FREE_TIER = "free"` with limits in code (`lib/plans/free-plan.ts`) and accounts in `free_plan_accounts`.

**Trial** — `TRIAL_DAYS = 3` (`lib/plans/features.ts`). No monthly credits; trial daily credits and free trial videos (`lib/video/trial-free.ts`) instead.

**Launch price** — the `LP40_*` coupons on every payment, behind `REPGET_OFFER_ENABLED=1`.

## Approvals

**Article approval** — `articles.review_status`: `null` | `pending` | `approved`. The approval is tied to a hash of title, slug, meta description, body HTML, image URL and image alt (`reviewHash`, `lib/articles/review.ts`). **Any edit to those fields returns it to `pending`.**

**Approved revision** — `articles.approved_revision`: the exact content that was approved (or last published). When the working copy is not approved as it stands, the approved revision is what gets sent (`sendableRevision`).

> **Invariant:** an edit never publishes content that was not approved.

**Two-step articles** — the team edits first, the customer then sees a ready version. Behind the admin switch `platform_controls.two_step_articles`, off after a deploy ([docs/two-step-articles.md](docs/two-step-articles.md)).

**Research approval** — the customer approving an article's research before writing (`researchApprovedHash`, `lib/articles/research-actions.ts`); refused while two-step is on.

**Video approval** — two different things:

- `video_ideas.status = "approved"`: the customer chose to make the video, and paid for it.
- `video_ideas.review_status`: `none` | `required` | `approved`, a content review for unverified claims or sensitive topics (`lib/video/review.ts`). It is tied to a content fingerprint and only blocks **automatic** publishing.

## Videos and social

**Video idea** — a `video_ideas` row. Status path: `new` → `approved` → `making` → `ready` → (`draft`) → `scheduled` → `posting` → `posted`, or `failed`; also `skipped` and `deleted`. [docs/videos.md](docs/videos.md).

**Made video (asset)** — an idea with files: `videoUrl`, or `slideUrls` for a carousel. A make that failed **without** files is "returned": its credit came back and the idea is offered again.

**Saved Videos** — the list of videos being made or made but not scheduled or published: status `approved`, `making`, `ready` or `draft`, or `failed` with files; updated in the last 30 days (`savedVideosWhere`, `lib/video/lists.ts`). Closing the publishing window any way other than publishing is "save for later".

**Mark as posted** — the customer says they posted it themselves: the destination is written `{status: "posted", manual: true}` and nothing is sent to a provider.

**Provider publication** — an actual post through bundle.social (`publishVideoIdea`, `lib/video/publish-actions.ts`), tracked per platform in `destinations` (`pending`, `scheduled`, `posting`, `posted`, `failed`, `skipped`).

> **Invariants:** saving for later dispatches nothing; one make charges once; a replayed job never renders or charges twice.

**Social suggestions** — the daily post and reply ideas ([docs/social-media.md](docs/social-media.md)); statuses `new`, `draft`, `scheduled`, `posting`, `posted`, `failed`, `dismissed`.

## Articles and publishing

**Article status** — `articles.status`: `queued`, `generating`, `draft`, `published`, `failed`. There is no stored `scheduled` or `held` status.

**Derived article states** — "scheduled" (a draft on a site with auto-publish, or a CMS post with a future date), "held" (waiting for the team or for research review), and the dashboard's labels (`lib/dashboard/overview.ts`) are computed, not stored.

**Draft in WordPress** — delivered to the CMS as a draft: the article stays `draft` in RepGet but has a `published_url`. Likewise `publish_logs.status = "published"` means **delivered**, not live.

**Delivered** — two senses; say which.
- *An article is delivered* (allowance): written and saved, its allowance used. `save-article` commits it, and its `spend_reservations` row becomes `consumed` with outcome `delivered` (`lib/articles/spending.ts`). From then on a failure of a later step never marks the article `failed` ([article-delivery 01](docs/specs/article-delivery/issues/01-saved-article-not-marked-failed.md)).
- *Delivered to the CMS* (publishing): sent to the website; `publish_logs.status = "published"`, see *Draft in WordPress*.

**Publishing mode** — per website: `review`, `draft` or `live` (`lib/publishing/policy.ts`).

## Switches

**Rollout switch** — a feature that is merged but off until configured. Examples: `QUALITY_V2` with `QUALITY_V2_WEBSITE_IDS` and `QUALITY_V2_SINCE` (`lib/quality/switch.ts`), `ARTICLE_RESEARCH_MODE` with `ARTICLE_RESEARCH_WEBSITE_IDS`, and admin switches in `platform_controls`. Source code does not show whether a switch is on in production.

## Open questions

These were found while writing this glossary. They need the owner's decision; until then the code's current behaviour stands.

1. **`plans.site_limit`**: each website now has its own subscription. Is a per-plan website limit still meant to apply?
2. **`QUALITY_V2_SINCE`**: with `*`, an unreadable date currently means *every* website. Should it mean *none*?
3. **Free plan documentation**: the Free plan (limits, daily credit, what it can make) is in code but in no guide. Which document should own it?
