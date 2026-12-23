# RepGet Impact

One project, every place it was published, one report that says where each number comes from. Daniel's ticket of 19 December 2026; design RepGet-Impact-v11 (not v9).

Round 1 was the base: the data, the RepGet Network numbers, the daily totals and the live public report. Round 2 added the dashboard, the plans, YouTube and the administrators' pages.

## Where things are

| What | Where |
| --- | --- |
| Tables | `src/lib/db/impact-tables.ts`, migrations `0130_repget_impact`, `0133` (publisher briefs, when YouTube was asked) |
| Arithmetic (pure, shared by page, job and tests) | `src/lib/impact/calc.ts`, `chart.ts`, `csv.ts` |
| Network posts of a hashtag | `src/lib/impact/network-posts.ts`, `automatic-upvotes.ts` |
| Shares of Network posts | `src/lib/impact/shares.ts`, `share-beacon.ts`, `src/app/api/impact/share` |
| Daily totals | `src/lib/impact/snapshots.ts`, `src/inngest/functions/impact.ts` |
| Reading a public report, the list | `src/lib/impact/report.ts` |
| Making a project, plan limits | `src/lib/impact/projects.ts`, `limits.ts`, `free-grow.ts` |
| Everything the dashboard changes | `src/lib/impact/manage.ts`, called by `manage-actions.ts`; `manage-types.ts` |
| Dashboard screens | `/dashboard/impact`, `/admin/impact`; `src/components/impact/manage/`; words in `src/lib/i18n/impact-manage/` |
| YouTube | `src/lib/impact/youtube.ts` |
| Connected accounts | `src/lib/impact/connected.ts`, what each platform gives in `src/lib/impact/calc.ts` (`CONNECTED_READS`), link keys in `src/lib/impact/links.ts` (`postKeys`), bundle.social calls in `src/lib/social/bundle.ts`, migrations `0134` (source `connected`) and `0135` (`import_asked_at`, one import a link) |
| Covers and evidence | `src/lib/impact/pictures.ts`, `src/app/api/impact/upload`, `.../evidence` |
| Article clicks | `src/components/impact/article-clicks.tsx`, `src/app/api/impact/click` |
| Pages | `/impact`, `/impact/<project>` and the pages around it, `/network/impact`, all in six languages; `src/components/impact/` |
| What the pages around a report read | `src/lib/impact/public-pages.ts`, `portfolio-rules.ts`, `page-links.ts` |
| The built-in sample | `src/lib/impact/sample-report.ts`, from `hora-sample.ts` |
| Words | `src/lib/i18n/impact.ts` (report, list), `impact-pages.ts` (the other pages, the PDF) |
| Switch | `/admin/impact`, `src/lib/impact/switch.ts`, `admin.ts` |
| Readers' suggestions and feedback | `src/lib/impact/suggest.ts`, `suggest-actions.ts`, `src/components/impact/report-asks.tsx`, `manage/suggestions.tsx`; words in `src/lib/i18n/impact-suggest.ts`; migration `0144_impact_suggestions` |

## The switch

`platform_controls` key `impact_public`. A missing row is OFF. While it is off, `/impact/...` and `/network/impact` are a 404 for everybody except administrators, who see them with a line saying so. The daily totals run either way, because a chart can only show days that were measured. The same switch opens the dashboard and its menu item "Impact"; administrators always have both.

While it is on, these lead to the pages (`src/lib/impact/menu.ts`): the header's Features menu, the footer, the Network's menu and the sitemap. While it is off, none does, for administrators neither: they open `/impact` by its address. The prebuilt public pages carry the menu of their last build, so changing the switch in `/admin/impact` rebuilds them (`revalidatePath("/", "layout")`). Changed by hand in the database, the menus follow only at the next deploy.

## The data

- **`impact_projects`**: the workspace it belongs to, name, subtitle, "prepared by", address (`slug`), cover, one Network hashtag, period, report reference (`RGI-HORA-2026`), `visibility` (private unless the owner says public), `is_sample`, and the business results. The period is a text on the report; it does not filter publications.
- **`impact_publications`**: one post or article. Channel, relationship, publisher, handle, title, address, the post it reposts, five numbers (NULL = not known), who counted (`automatic`, `manual`, `youtube`, `connected`), evidence and whether it is shared, the day of the numbers, `in_public_report`, `approval`. For a RepGet Network post the row only holds the owner's decision; its numbers are read live and never stored here.
- **`impact_commitments`**: how many publications were agreed per channel.
- **`impact_snapshots`**: the totals of one project on one UTC day.
- **`impact_post_shares`**: one share of one Network post.
- **`impact_briefs`**: a text for a publisher with its sources (Backlinks tab). RepGet sends nothing.

Every table has row level security on and no policy, like its neighbours: only the server reads it. Every change goes through `inProject` in `manage.ts`: one transaction that holds the project's row and finds it only for a member of its workspace (every role) or an administrator. Anybody else gets the answer an unknown project gets. What an administrator changes in somebody else's workspace is written to the activity log in the same transaction. A public page gets `ReportRow`s: no account, no workspace, evidence only where the owner shares it.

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
- Posts by anybody else are **pending**: not in the report, not in a total, until the owner approves them (`decidePosts`). The owner can also hide any post, or change its relationship.
- A deleted or removed post, a post of a hidden or unlisted profile and a post with a date still to come never count, whatever was decided before.
- A post linked by hand that its hashtag also finds is one publication, with the live numbers.

What is counted:

- **Views** are `club_post_stats` impressions: each time a post is shown in a list or opened. Bots and the author's own views are left out. The same person seeing it again counts again, because the Network does not store who saw what. The report says this; do not call it people or reach.
- **Likes** are upvotes without RepGet's automatic ones. One function decides it, `isAutomaticUpvote` in `src/lib/impact/automatic-upvotes.ts`: it reads `club_post_upvotes.automatic` (migration 0131). A like a team member gives by hand counts.
- **Comments** without deleted and removed ones. **Saves** as they are now.
- **Shares**: see below.

## Shares

Nothing was stored before this release, so older shares are not in the numbers, and the report says so. A share is counted when somebody uses Copy link, a share channel or the embed code of a post. Not counted: opening the menu, downloading the picture. Nobody can know whether the link was really posted afterwards.

At most one per person, post and UTC day. "Person" is the signed-in account, else the visitor's address, and is stored only as a keyed hash that includes the post and the day: it names nobody and cannot be followed to another post or day. Bots and calls from other websites are ignored. Without `BETTER_AUTH_SECRET` nothing is counted.

## Daily totals and the chart

The Inngest job `impact-snapshots-daily` runs at 23:10 UTC and writes one row per project for that day. Running it again on the same day replaces that row. Past days are never written: there is no way to know them.

The chart shows the stored days plus today's live number. A new project shows one dot and "The chart starts on ...". A missed day is a wider step, not an invented value. Private projects are measured as well, so their history is there when they go public. Samples are not measured.

## Public pages

- `/impact` says what RepGet Impact is. Its card, steps and numbers are the sample's, worked out by the report's own functions, and marked as sample data. "Get started free" and "Join RepGet free" lead to the registration of a paid plan with its trial, because Impact is in the paid plans only (Daniel, 20 December 2026).
- `/impact/<project>` is the report's one address in each language (`/it/impact/...`). Its canonical is the English address. `?section=` opens a section.
- `/network/impact` lists the public projects in the Network's frame, from the last stored totals, 12 a page. Members see it inside the dashboard, like the other Network pages (`lib/club/member-view.ts`, kind `impact`).
- `/network/impact/<project>` redirects to the report.
- Unknown, private, taken-down and switched-off are the same 404; the page's head does not name the project either.
- A sample says so on every section and in the list, and is never indexed. The list is not indexed while it has no real project.
- `/impact/sample` (and `/network`, `/portfolio` under it) is the built-in example, reference `RGI-HORA-SAMPLE`. It is in the code, needs no database row, is marked as a sample everywhere and is never indexed.
- `/impact/portfolio/<handle>`: one Network profile's public projects, featured first, then the newest, 6 a page, with "Selected coverage": the articles marked as featured, or all of them while none is marked. A workspace with one profile has one portfolio. With several, a project belongs to the profile named in "Prepared by"; one that names none is in no portfolio, and its report shows no link to one.
- `/impact/<project>/network`: the report's approved Network posts under its hashtag, with a link to the live topic. Not indexed: the posts and the topic have their own pages.
- The bar above a report names only the pages this report has.
- Links to other websites are `nofollow`.
- CSV: the selection on screen, with empty cells for N/A. A cell that looks like a formula is made text.

The wording follows where the numbers come from (`figuresOf`): made up, typed in, counted by RepGet, or mixed, which names YouTube and the connected Instagram as well. Keep it that way: a manual number must never read as a RepGet count.

A report that is not public opens for the people of its workspace and for administrators ("Preview"), with a line saying so. Everybody else gets the 404.

### Check a report

`/impact/verify?report=<reference>` finds a public report by its reference and lists what a reader can check: linked articles and posts, evidence, what RepGet counted, what is in the rate. It says what it does not prove: that the figures of other platforms are right, or that a PDF is unchanged.

- A private, unknown or taken-down report gives the same answer.
- 30 lookups per visitor and hour (`CHECKS_PER_HOUR`), counted before the answer. When the counter cannot be read there is no answer.
- The parameter is `report`, not `ref`: `?ref=` is a partner's link on every page, and `next.config.ts` sends it through `/go`.

### The PDF

"Save full PDF" opens the browser's print window, where the reader chooses "Save as PDF"; the report says so. There is no PDF library and nothing is sent anywhere. Ctrl+P gives the same result.

What prints is not the open section but `Paper` (`src/components/impact/paper.tsx`): every section and every shared row, the press addresses as text, and the reference, date, live address and page number at the foot of each page. It is made when it is first needed and only shown on paper. The site's header and footer are left out, and a dark page prints light. Browsers without page margin boxes (Safari, older Firefox) print the reference, date and address at the start and end only.

To look at the pages after a change: print `/impact/sample` with Chrome's `Page.printToPDF` (`preferCSSPageSize: true`), in colour and in grey.

## The dashboard

`/dashboard/impact` lists a workspace's projects; `/dashboard/impact/<id>?tab=` is one project: cover, eleven tabs, dialogs, as in the design's Admin part. `/admin/impact/<id>` is the same screen in English for administrators, with a line naming the workspace.

- **Totals** in the dashboard count every approved publication, also private ones; the Overview says how many of them the public report shows. The report's rows are cut out of the same rows by `publicRowsOf`, so the same selection gives the same numbers (tested).
- **Waiting posts** (other people's, under the hashtag) and hidden ones are in no total. Ticking "Public" on a waiting post approves it.
- **New links are private** until somebody ticks them. RepGet Network posts by the project's own profiles are in the report from the start.
- **Find posts** only finds RepGet Network posts. The design's search on other networks was a simulation; the dialog says those posts are added by link.
- **Order of the Overview** (client, 22 Dec 2026: social proof first): the four cards (Social views, Interactions, Engagement rate, Article mentions) and the charts come first; the counts row (Publications, External mentions, Reported shares, Identified reposts, Contributors) sits just above "By publisher", in the public report (and its PDF) and in the dashboard. The labels are unchanged for now (a rename of "Article mentions" is waiting for the client).
- **The line over time** is the public report's, one total a day. With a filter, or before the second day, the Overview shows bars instead.
- **Links**: http(s) and public hosts only. Access tokens, signatures and session ids are taken out of a link and the person is told. A link is one publication however it is written (`urlKey`: www, tracking parameters, youtu.be, Shorts).
- **Evidence** is a link or a screenshot in the private bucket `impact-evidence`. Readers get it only when it is shared, its row is in the report and the report is public. New numbers make it private again until somebody has looked at it.
- **Link clicks** of articles: opened from the dashboard or from the public report. Not unique readers.
- Limits: 1,000 publications and 100 briefs a project, 50 links a paste, 300 new publications an hour, 90 changes a minute per person.

## Suggestions and feedback

Daniel, 23 Dec 2026: two buttons on the right of a public report's tabs.

- **Send feedback** opens RepGet's own feedback form. A reader is not signed in, so it asks for an email. The message goes to Admin > Feedback with source `impact` (plain text in `feedback.source`, no migration) and the report's address as its page.
- **Suggest a publication** takes a link and, if the reader wants a reply, an email. It is kept as a publication with approval `pending`, `suggested_at` and `suggester_email` set and source `manual`. Like every waiting row it is in no number and not in the public report. Only full public links (the same rules as the dashboard's), no RepGet Network posts (they come in under the hashtag), no short links of connected platforms, no link the project has already (`urlKey`). Only on public reports of real projects: a sample, a private preview or a removed report has no suggest button and the action refuses.
- **Bots**: a hidden field, and a form sent less than 2 seconds after it opened, are thanked and nothing is kept.
- **Limits** (spend ledger, like feedback): 5 an hour and 20 a day per visitor, 50 a day per report, 200 an hour for RepGet as a whole ("busy"). 1,000 publications a project counts suggestions too.
- **The owner** sees them in the project's dashboard, box "Suggested by readers" on Overview, Publications and Tables. "Add to report" approves the link and puts it in the report (its numbers are entered like any other row's); "Dismiss" deletes it, so the same link may be suggested again.
- **Email**: the daily Impact job tells the project's maker (else the workspace owner), in their language, at most once a day per project and only about suggestions newer than the last email (`impact_projects.suggestions_mailed_at`). A send that fails gives the day back.

## Plans

| Plan | Projects |
| --- | --- |
| Starter | 1 |
| Grow, Grow + Visibility, a free Grow period | 5 |
| Scale | 20 |
| none, Free | 0: the page shows what Impact is and leads to the plans |

A trial counts as its plan; every paid website of a workspace adds its own. Samples do not count. RepGet's own workspaces (an administrator owns them, or agency workspaces) have no limit. The limit is checked while creating, under a lock per workspace. Over the limit after a downgrade everything stays as it is, public and editable; only a new project waits.

## YouTube

The official Data API v3 (`videos.list`), key in `YOUTUBE_API_KEY`. Up to 50 videos a request, 1 unit each of the 10,000 a day. Read right after a link is added, every day before the totals are stored, and with "Refresh" (once in 15 minutes per project, 200 videos).

Views, likes and comments come from YouTube; shares and saves are not public and stay the owner's. A number YouTube does not give never replaces one that is there. Without a key, or when YouTube refuses, nothing changes and people enter numbers by hand; the screen says which of the two it is. Each row shows its source and day.

## Connected accounts

Instagram 21 Dec 2026 (Daniel: "manual work is tedious"), Facebook, TikTok, LinkedIn, Threads, Pinterest, Reddit and Bluesky 22 Dec. The numbers of a workspace's own posts come from the accounts it connected in RepGet: the same bundle.social Connect as for publishing (Instagram, Facebook, TikTok: a website's Social Content page, Settings; LinkedIn, Threads, Pinterest, Reddit, Bluesky: Social Distribution, the connections box). No platform app of our own. X is left out on purpose: every X import and refresh is paid from X credits and imported X posts are never refreshed. Quora and Google Business cannot be imported. Google Business Profile is no longer offered as a channel at all (22 Dec 2026, `RETIRED_CHANNELS` in config.ts): Google Maps links go to Other, and a project that already has such rows or a commitment keeps the channel.

- bundle.social's post history import (`POST /post-history-import/`) copies an account's posts, also the ones made in the platform's app, with their numbers. The first import of a platform takes the newest 20 (Instagram's first took 50); a link that matches nothing later starts one of the newest 10, at most once in 12 hours a team and platform. **One import a link** (22 Dec 2026, `import_asked_at`, migration `0135`): a link still not found after the import it started never starts another, until the link is changed, so a post that is never there (another account's, an old one, a format that does not match) cannot use up the allowance; its numbers stay as typed. A link saved while an import was running, or within the 12 hours, keeps its one import for later. Every imported post counts against the workspace's import allowance (Pro: 100 a month, all platforms together).
- A link matches an imported post by a shared key (`postKeys` / `importedKeys`): Instagram's post code, TikTok's and Pinterest's numeric id, Threads' code, Reddit's post id, Bluesky's record key, LinkedIn's URN number, Facebook's post or video id (or pfbid). A short link (vm.tiktok.com, pin.it, lnkd.in, facebook.com/share) has no key: it is never matched, starts no import, and the table says to paste the address from the browser.
- What each platform gives (`CONNECTED_READS`, from bundle.social's platform pages): "always" numbers are written at every read and cannot be typed over until the link changes; "withViews" numbers (insights) are written only when the platform gave views, since 0 views means none were given yet (an imported post gets them from bundle.social's refresh, the paid add-on, or a forced refresh, which RepGet asks for). Everything else stays as typed. No saves from TikTok, LinkedIn, Threads, Reddit; no shares from Pinterest (its views and saves are of the last 30 days); Bluesky has no real views (its "views" are likes + replies + reposts), so views stay typed. LinkedIn: company Pages only, and numbers only for posts of the last 30 days. The link people copy has the post's activity number, while the account can give the same post by its share or ugcPost number; when no key matches, the one imported post made within 5 seconds of the moment in the link's number (id >> 22 = ms), by its own number or bundle.social's `publishedAt`, is the post (`linkedinByTime`, links.ts). Two posts that close: none. Threads: no numbers before April 2024. Facebook: the Page connection must be renewed every 60 days.
- Read right after a link is added, every day before the totals are stored, and with "Refresh" (once in 15 minutes per project and platform). Numbers older than 36 hours, or without views where the platform has views, are asked for fresh (`POST /analytics/post/force`, 6 a post per 24 hours at bundle.social), at most 20 posts a workspace and platform at a time.
- **Look for older posts** (23 Dec 2026; a two-week-old Facebook reel of the connected Page was never imported, because a link imports only the newest posts): shown under a connected platform's table while one of its links has no platform numbers. bundle.social's import takes only a count from the newest (no offset, no date range: https://api.bundle.social/swagger-json, `POST /post-history-import/`), so it asks for `OLDER_STEP` (30) more than are already imported, never more than the account's remaining import room (`remainingCapacity` of `GET /post-history-import/posts`), at most once in 24 hours a platform (an import with `onlyLatest: false` and more than 20 asked counts), and only when pressed (`importOlderPosts`, connected.ts). bundle.social counts import room per connected account (`GET /organization/usage/imports`: `limitPerSocialAccount`); whether posts imported again use room again is not documented.
- **What {platform} sent** (administrators only, under the same table, in English): the posts bundle.social imported for the workspace's accounts on that platform as it gives them (address, external id, publishing time, kind, numbers, short plain extra data with nothing named like a secret), which ones a link of the project opens, each link's keys, the latest imports and the import room left (`connectedSent`). Reads only.
- **bundle.social plan**: Pro, and the imported-posts add-on (10 USD a month, flat; on since 21 Dec 2026) for ongoing numbers of imported posts, on every platform. Only the standard numbers are used, never the raw ones.
- Instagram allows this for **Business and Creator** accounts only. Somebody else's post, or one older than the imports, keeps the numbers typed in. Without bundle.social, without a connected account, or when it does not answer, nothing changes; each platform's table says which, with a "Connect" button when none is connected.

## Administrators

`/admin/impact`: the switch, and every project with search by name, address, owner or workspace. Open works on it like its owner. Feature puts it first in the lists. The sample mark makes the report say its numbers are made up, and takes its Network posts and daily totals out. Take down closes the public report (404) until it is put back; the owner keeps the project and sees why. All of it is in the activity log.

## Sample project

For a local test database only. The script refuses any other host and does not read `DATABASE_URL`:

```
node --experimental-strip-types scripts/impact-sample.mjs [workspace id]
```

The press articles in it are real; every social number is made up.

## Still to do

- **Contributor links**: `approval = 'pending'` is ready for links that others send; today the invitation is a text to copy.
- **A PDF layout** for the portfolio, topic and check pages: only the report has one.
