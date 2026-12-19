# RepGet Impact

One project, every place it was published, one report that says where each number comes from. Daniel's ticket of 19 December 2026; design RepGet-Impact-v11 (not v9).

Round 1 (this document) is the base: the data, the RepGet Network numbers, the daily totals and the live public report. Round 2 adds the parts listed at the end.

## Where things are

| What | Where |
| --- | --- |
| Tables | `src/lib/db/impact-tables.ts`, migration `0130_repget_impact` |
| Arithmetic (pure, shared by page, job and tests) | `src/lib/impact/calc.ts`, `chart.ts`, `csv.ts` |
| Network posts of a hashtag | `src/lib/impact/network-posts.ts`, `automatic-upvotes.ts` |
| Shares of Network posts | `src/lib/impact/shares.ts`, `share-beacon.ts`, `src/app/api/impact/share` |
| Daily totals | `src/lib/impact/snapshots.ts`, `src/inngest/functions/impact.ts` |
| Reading a public report, the list | `src/lib/impact/report.ts` |
| Making and changing a project | `src/lib/impact/projects.ts` (no screen yet) |
| Pages | `/impact/<project>`, `/network/impact`, both in six languages; `src/components/impact/` |
| Words | `src/lib/i18n/impact.ts` |
| Switch | `/admin/impact`, `src/lib/impact/switch.ts`, `admin.ts` |

## The switch

`platform_controls` key `impact_public`. A missing row is OFF. While it is off, `/impact/...` and `/network/impact` are a 404 for everybody except administrators, who see them with a line saying so. The daily totals run either way, because a chart can only show days that were measured. No menu leads to the pages yet, `/admin/impact` included.

## The data

- **`impact_projects`**: the workspace it belongs to, name, subtitle, "prepared by", address (`slug`), cover, one Network hashtag, period, report reference (`RGI-HORA-2026`), `visibility` (private unless the owner says public), `is_sample`, and the business results of round 2. The period is a text on the report; it does not filter publications.
- **`impact_publications`**: one post or article. Channel, relationship, publisher, handle, title, address, the post it reposts, five numbers (NULL = not known), who counted (`automatic`, `manual`, `youtube`), evidence and whether it is shared, the day of the numbers, `in_public_report`, `approval`. For a RepGet Network post the row only holds the owner's decision; its numbers are read live and never stored here.
- **`impact_commitments`**: how many publications were agreed per channel (round 2 shows it).
- **`impact_snapshots`**: the totals of one project on one UTC day.
- **`impact_post_shares`**: one share of one Network post.

Every table has row level security on and no policy, like its neighbours: only the server reads it. Every change goes through `managedProject`, which finds a project only for a member of its workspace (every role; round 2 decides whether some may only look). A public page gets `ReportRow`s: no account, no workspace, evidence only where the owner shares it.

## Relationships

| Stored | Shown | External engagement |
| --- | --- | --- |
| `owned` | Owned | no |
| `mention` | Independent mention | yes |
| `repost` | Repost | yes |
| `contributor` | Contributor | yes |
| `placement` | Partner placement | no |
| `unclassified` | Other | no |

## What each number means

- **N/A** is "nobody told us". It is never 0 and never counts as 0. A total of nothing known is N/A too. A real 0 stays 0.
- **Social posts and articles never mix.** An article's page views are shown beside it and are in no total.
- **Social views**: the views of all social posts that report them. The same person can be in it more than once. It is not reach.
- **Reported shares / Shares on originals**: without the shares on reposts. The repost is the share.
- **Interactions**: likes + comments + shares on originals + saves, of owned and external posts. A repost's likes, comments and saves count.
- **Engagement rate**: (likes + comments + shares) / views x 100, only over original posts that report all four and have more than 0 views. Saves are not in it. Worked out over the sums, not as an average of rates.
- **Profiles**: an account on a channel. One person on two channels is two.
- **RepGet Network share**: Network interactions / all social interactions.

"Sources & calculations" shows for each of the three main numbers which posts are in it and why the others are not. The design's sample (26 publications, 228,050 views, 16,124 interactions, 6.81%, 1,690 shares) is the test of all this: `src/lib/impact/hora-sample.ts`, `calc.test.ts`.

## Network numbers

A project has one hashtag. `#HORAproject`, `#horaproject` and `#HoraProject` are the same; `#horaprojects` is another one. Every visible post with it is found when the report is opened, the newest 500.

- Posts by the project's own profiles count at once: the workspace's profiles, and RepGet's own (team) profiles when their account owns the workspace.
- Posts by anybody else are **pending**: not in the report, not in a total, until the owner approves them (`decideNetworkPost`). The owner can also hide any post, or change its relationship.
- A deleted or removed post, a post of a hidden or unlisted profile and a post with a date still to come never count, whatever was decided before.
- A post linked by hand that its hashtag also finds is one publication, with the live numbers.

What is counted:

- **Views** are `club_post_stats` impressions: each time a post is shown in a list or opened. Bots and the author's own views are left out. The same person seeing it again counts again, because the Network does not store who saw what. The report says this; do not call it people or reach.
- **Likes** are upvotes without RepGet's automatic ones. One function decides it, `isAutomaticUpvote` in `src/lib/impact/automatic-upvotes.ts`. Assumption: an upvote given as a RepGet team profile is automatic. Migration 0131 marks them in `club_post_upvotes.automatic`; after both are merged the function can read that column. Until then a like a team member gives by hand is missing too: too low, never too high.
- **Comments** without deleted and removed ones. **Saves** as they are now.
- **Shares**: see below.

## Shares

Nothing was stored before this release, so older shares are not in the numbers, and the report says so. A share is counted when somebody uses Copy link, a share channel or the embed code of a post. Not counted: opening the menu, downloading the picture. Nobody can know whether the link was really posted afterwards.

At most one per person, post and UTC day. "Person" is the signed-in account, else the visitor's address, and is stored only as a keyed hash that includes the post and the day: it names nobody and cannot be followed to another post or day. Bots and calls from other websites are ignored. Without `BETTER_AUTH_SECRET` nothing is counted.

## Daily totals and the chart

The Inngest job `impact-snapshots-daily` runs at 23:10 UTC and writes one row per project for that day. Running it again on the same day replaces that row. Past days are never written: there is no way to know them.

The chart shows the stored days plus today's live number. A new project shows one dot and "The chart starts on ...". A missed day is a wider step, not an invented value. Private projects are measured as well, so their history is there when they go public. Samples are not measured.

## Public pages

- `/impact/<project>` is the report's one address in each language (`/it/impact/...`). Its canonical is the English address. `?section=` opens a section.
- `/network/impact` lists the public projects in the Network's frame, from the last stored totals, 12 a page. Members see it inside the dashboard, like the other Network pages (`lib/club/member-view.ts`, kind `impact`).
- `/network/impact/<project>` redirects to the report.
- Unknown, private, taken-down and switched-off are the same 404; the page's head does not name the project either.
- A sample says so on every section and in the list, and is never indexed. The list is not indexed while it has no real project.
- Links to other websites are `nofollow`.
- CSV: the selection on screen, with empty cells for N/A. A cell that looks like a formula is made text.

The wording follows where the numbers come from (`figuresOf`): made up, typed in, counted by RepGet, or both. Keep it that way: a manual number must never read as a RepGet count.

Left out until round 2 makes them work: "Check report", "Save full PDF", "Discover RepGet Impact", and the design's bar of pages above the report.

## Sample project

For a local test database only. The script refuses any other host and does not read `DATABASE_URL`:

```
node --experimental-strip-types scripts/impact-sample.mjs [workspace id]
```

The press articles in it are real; every social number is made up.

## Round 2 builds on this

- **Landing page `/impact`**: `/impact` itself is a 404 today. `RESERVED_SLUGS` keeps the words a page may need.
- **Workspace screens**: `createImpactProject`, `setImpactVisibility`, `decideNetworkPost` and `projectNetworkPosts` (it returns the pending posts too) are ready for them. Adding links by hand needs an action that uses `publicUrl` and `urlKey` from `links.ts`; the tables already refuse doubles, negative numbers and a repost that is not one.
- **Delivery & results**: `impact_commitments`, `result_*`, `results_note`.
- **Check a report**: look up `report_reference` (unique).
- **PDF**: print the same components; every section works from the same rows.
- **Portfolio**: `featured` on projects and publications.
- **YouTube numbers**: source `youtube` is known to tables, words and `figuresOf`.
- **Article clicks**: `workspace_clicks`, `report_clicks`.
- **Contributor links**: `approval = 'pending'` for what others send.
- **Menus, sitemap**: when the switch goes on, move `/network/impact` from `PRIVATE_TRANSLATED_PATHS` to `TRANSLATED_PATHS` (`src/lib/i18n/config.ts`), so each language is its own page in search, and add the public reports to the sitemap.
