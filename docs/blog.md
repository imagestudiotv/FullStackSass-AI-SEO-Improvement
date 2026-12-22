# Blog (admin-written)

RepGet's own blog at `/blog` is written in the admin panel: **Admin → Blog** (`/admin/blog`). Until September 2026 the posts were constants in `src/lib/blog/posts.ts`; migration `0046_blog_posts` moved the three published posts into the `blog_posts` table, unchanged apart from the byline (now "RepGet team").

## Writing a post

- **New post** opens an empty editor. The first save creates the post.
- **Fields:**
  - title
  - in the "Search and cards" panel:
    - optional SEO title: the page's HTML title and social previews, exactly as typed; blank uses "title | RepGet"
    - description (see below)
    - optional primary keyword and secondary keywords (up to 30, comma-separated), with checks on where they appear
    - optional breadcrumb label; blank uses the title
  - address (slug), made from the title when left empty
  - category: one of the blog's categories (see Categories below)
  - author
  - description: shown in search results and on cards; about 160 characters
  - short answer: optional, plain text, shown above the article
  - the text, in the same editor as articles, with image upload
  - FAQ rows and sources: optional
- **Preview** shows the post exactly as the blog renders it, unsaved changes included (`components/blog-article.tsx` is shared by the preview and the public page).
- **Buttons follow the post's state:**
  - A draft: **Save draft**, **Publish**, **Delete**.
  - A published post: **Save changes** (goes live at once), **Unpublish**, and a link to the live post.
- Reading time is counted from the words: about 200 a minute, never less than one.

## Rules (enforced on the server, `src/lib/admin/blog.ts`)

| Rule | Why |
|---|---|
| Admins only; every action is in the audit log (`blog.post_*`) | Same as the rest of the admin panel |
| Only `published` posts are public (`src/lib/blog/posts.ts`); a draft's address is a 404 | Unfinished posts are not one guessed URL away |
| Publishing needs a description and some text | Search results and cards show the description |
| The address is unique, not a blog path (`category`), and **locked once published**, even after unpublishing | Changing it breaks every link and loses the post's ranking |
| Each save carries the version it started from; a save from an older copy is refused | Two admins cannot overwrite each other |
| Text and FAQ answers are sanitised like article text; links to RepGet stay normal links, other sites get `nofollow` and open in a new tab | The HTML is published on RepGet's own site |
| Structured data (JSON-LD) is escaped for a script block | Posts are typed by people now |
| Only a post that is not published can be deleted | A live post is unpublished first |
| A change to a live post's content, saved on a later day, shows "Updated <date>" and sets `dateModified`; a change to the search fields alone does not | What readers and search engines use; a new SEO title is not new content |

Pictures inserted in a post are stored in the article-image bucket under `blog/posts/`, since 2026-10-15 in a folder per language (`blog/posts/it/...`): the post's language, or the one chosen next to Upload on Admin -> Blog -> Images (none is preselected while all languages are shown). The editor's picture button suggests the pictures in the post's language, with "All languages" one click away. A picture is in the languages of the posts that use it or, while no post does, in the language it was uploaded for (a new post starts in English, so pictures can go in before its language is set). A translation starts as a copy of its English post, pictures included, so a translation's use does not count for a picture its English post still has, or for one older than the translation that was not uploaded for its language; a picture added to the translation later counts. Pictures from before 2026-10-15 sit directly in `blog/posts/`; one that no post uses has no language and is listed under "All languages" only. The Images page shows each picture's languages and can show one language's.

## Rendering

The blog index, post pages and category pages render per request (`force-dynamic`). A published or changed post is live at once, and a build never needs the database. `sitemap.xml` is built per request too, so a new post is listed at once; it stays fast (it took 3.4-6.5 s when it read the whole blog per language) because it reads every language's posts in one query of the columns it needs (`listSitemapPosts`), and the directory profiles and success stories at the same time. It is not `revalidate`: with `revalidate = 3600` (#186) Vercel kept serving the sitemap built at deploy time (2026-11-29, a new post missing for 8 hours); the background refresh never ran for this metadata route, while pages and route handlers with the same setting refreshed. `app/sitemap.test.ts` checks it lists exactly what the per-request version did. Index, category and author archives now query 30 articles per page, with stable ordering and numbered navigation. The team byline links to the team's author page in the post's language (`/blog/author/repget-team`, `/it/blog/author/repget-team`...). Since 2026-10-15 the category and author pages exist in every language: `/it/blog/category/<slug>` lists the Italian posts under the category's Italian name (Admin -> Blog -> Categories -> Edit -> In other languages; a blank language shows the English), and a language with no post in a category says so, shows the English ones and is noindex.

The SEO title never becomes a second heading. Keywords are editorial inputs and appear in the BlogPosting structured data; they add no hidden text and no meta-keywords tag. Search engines and link previews get the title, description, canonical and Open Graph tags in the initial HTML `<head>`: `htmlLimitedBots` in `next.config.ts` is Next's own crawler list plus Googlebot. People still get streamed metadata.

See [Blog upgrade setup](blog-upgrade-setup.md) for migrations 0051–0052, the "Get Featured in This Article" placements and the release steps.

The [blog autopilot](blog-autopilot.md) writes a post a day as drafts, with translations and pictures (Admin -> Blog -> Autopilot).

## Deploying

`0046_blog_posts` only adds a table (and the three posts), so an older build keeps working with it applied. **Apply it before deploying the code that reads it.** Otherwise `/blog`, the posts and `sitemap.xml` fail until it is applied.

1. From `platform/`: `npx drizzle-kit migrate` (uses `DIRECT_URL`).
2. Check: `psql "$DIRECT_URL" -c "select slug, status from blog_posts"` lists the three posts as `published`.
3. Deploy (push `main`).

## Categories

Managed in **Admin → Blog → Categories** (client request, 2026-10-01). They were three constants in the code until then. Migration 0048 creates the `blog_categories` table with those three (Guides, Comparisons, Playbooks), keeping their names, addresses and descriptions.

- **Add:** a name (up to 40 characters, unique in any letter case) and a one-line description. Its page, `/blog/category/<slug>`, exists at once; the slug is made from the name. A category appears on the blog's index once it has a published post. New categories go last in the order.
- **Rename / describe:** the address never changes. A post names its category by name (`blog_posts.category`), so renaming one renames it on its posts, drafts included, in the same transaction.
- **Delete:** only a category no post uses (drafts included). Its page then returns 404.
- Saving a post checks that its category exists while holding a share lock on that category row, so a category cannot be deleted or renamed under a save.
- Every change is recorded in the admin audit log (`blog.category_created`, `blog.category_saved`, `blog.category_deleted`).

## Comments

Any signed-in member comments on a post or replies to a comment (`src/lib/blog/engagement.ts`, `src/components/blog-engagement`). Replies are one level: an answer to a reply goes under the same comment. They have the comments' own limits and count towards them. A removed or deleted comment with replies keeps its place, without its words or its author's name.

"Commenting as" chooses between the account's own name and its visible Network profiles (`club_profile_id`, migration 0128). The server refuses any other profile. The comment shows that profile's name, picture and page; `club_profile_name` keeps the name for when the profile is hidden or gone. A reply tells the profile that wrote the comment with the Network's "replied to your comment" notification; a member without a Network profile is not told, and nothing is sent inside one account.

## Blog profiles (RepGet's own upvotes and comments)

Daniel, 2026-12-02: every newly published post gets an upvote from RepGet's own profiles (RepGet, Dumitru Culiuc, Image Studio), one short comment from each, and upvotes on each other's comments. No extra email accounts: all profiles are run from **one owner account**, like LinkedIn pages.

- **Data** (migration 0104): `blog_profiles` (name, slug reserved for a future profile page, role `team` / `partner`, picture, link, order, active, `owner_user_id`). A profile's upvote or comment is a row in `blog_post_upvotes` / `blog_comments` / `blog_comment_upvotes` with the owner's `user_id` and the profile's `profile_id`. The old one-per-member unique indexes now apply `WHERE profile_id IS NULL`; a second index allows one per profile.
- **Public**: profile rows count in every total. A profile's comment shows its name, round picture and its "RepGet team" / "Partner" label (`TEAM_BADGE_COPY`); the name links to its link (`profileHref` in `src/lib/blog/profile-fields.ts`, the one place to change for a future profile page). A link to another site opens in a new tab with `rel="noopener nofollow"`, like links in posts.
- **The owner as themself**: "have I upvoted", the toggles, deleting their comment, the comment rate limit and Earn Credits' progress read only rows `WHERE profile_id IS NULL`. Profile activity never earns credits, never notifies anyone, and is not counted in Admin's "new comments" badge.
- **Admin → Blog → Blog profiles**: add and edit profiles (owner by email, the signed-in admin by default) and the **automatic engagement switch** (`platform_controls.blog_team_engagement`, OFF until turned on). Nothing is scheduled unless the switch is on and a profile is active. A profile is switched off, not deleted: deleting one would delete its upvotes and comments.
- **The job**: `src/lib/blog/team-engagement.ts` and `src/inngest/functions/blog-team-engagement.ts` (one Claude call per post for all comments, pauses of 1-6 minutes, idempotent; translations add nothing). Every action checks the switch and the profile again, so switching off stops a run under way.
- **Release**: apply 0104, deploy, then `node scripts/ops/blog-profiles-2026-12-02.mjs --owner=<email>` (dry run; `--apply --confirm-host=<host>` writes) to create the three profiles, then turn the switch on in Admin.

## "Made with RepGet": RepGet's own articles

The category `made-with-repget` (migration 0129) shows articles RepGet wrote for its own website. **Admin → Blog → From RepGet's own website** (`src/lib/admin/blog-made-with.ts`) lists the finished ones not posted yet, with a preview, **Approve and post** and **Skip**. Nothing is posted by itself.

- Posting is one function, `postOwnArticle` (`src/lib/blog/made-with/post.ts`), separate from the button. It writes a normal post and publishes the source article with the post's address in one transaction, once (`blog_own_articles`). Later edits of the post are kept.
- Only this category may link to other websites (`outsideLinksAllowed` in `src/lib/blog/made-with/category.ts`). The blog's automatic writer and rewriter leave it alone.
- The same page has the switch **repget.com in the Partner Network**, off by default. While it is on, "posted to this category" counts as this one website's publishing connection (`src/lib/blog/made-with/network-connection.ts`); every other rule of the network applies as usual.

## Views (client, 22 Dec 2026)

- **On the post**: "N views" beside "7 min read" (`components/blog-article.tsx`), compact ("1.2K views") and in the post's language (`lib/blog/locale.ts` `blogViewsLabel`). Hidden while a post has 0. Each language is its own post and its own count. Admin -> Blog lists them in a **Views** column.
- **What counts** (`src/lib/blog/views.ts`): the page open in a browser. The post page is the same for everyone; once open, `components/blog-view-counter.tsx` calls `countBlogView` (`lib/blog/view-actions.ts`). Crawlers that run no script, link prefetches and link previews are never counted; a request whose browser string is a robot's, or empty, is refused, and so is a draft.
- **Once per visitor per post a day (UTC)**: a keyed hash of the day, the post, the visitor's address (as `lib/visitor-key.ts` sees it) and the browser string, in `blog_post_view_keys` (shared with the /discover profiles, kept two days). No address, no cookie: nothing needs consent.
- **Storage**: `blog_post_reads` (post, day, views), migration `0140_blog_post_reads` - apart from `blog_post_views`, which counts the /discover profile pages, so neither number includes the other. Counting starts when the release is live: earlier visits are not known.
