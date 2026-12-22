# The homepage

One composition for every language: `src/app/(marketing)/home-page.tsx` (its comment lists the sections in order). Sections are in `src/app/(marketing)/_home/sections/`, their words in `src/lib/i18n/home/`. The page is built ahead and refreshed at most hourly (`revalidate = 3600`); admin saves that change it rebuild it at once.

## Order (client, 22 Dec 2026)

Hero, Trusted, Meet, Top features, then the sections moved up from lower on the page: the walkthrough video ("The platform in action"), the three steps ("From signup to setup"), the integrations ("Connect to the tools you already use"), the plans ("One platform. Everything to grow.", `#pricing`) and the published articles ("Written in your voice. Built for search."). The rest keep their earlier order: AI Visibility, Why choose, the growth engines, Network + Backlink Exchange, the Copilot band, the comparison, success stories, founder, reviews, questions, closing call. `home-page.render.test.ts` checks the order in all 6 languages; move a section in `home-page.tsx` and that test together.

## "Already trusted by N businesses" (client, 19 Dec 2026)

Right under the hero: `sections/trusted.tsx`, data `src/lib/marketing/trusted-businesses.ts`.

- **The number** counts what the Network's Explore page lists (`listDirectory`: visible, the workspace still has a member, not a social-network page) without RepGet's own profiles. `src/lib/admin/trusted-logos.test.ts` compares the two: change the directory's rule and that test tells you. A count that cannot be read, or is 0, is left out, never shown as 0.
- **The words** say "registered on RepGet Network" on purpose: these are Network profiles, not necessarily paying customers.
- **The logos** are picked and ordered in Admin -> Trusted logos (`src/lib/admin/trusted-logos.ts`). Only a visible, listed profile with a logo can be picked, at most 24. RepGet's own profiles can be picked too (the client puts Image Studio and Dumitru Culiuc first), but they are never in the number. One that is hidden, removed or deleted later leaves the homepage at the next rebuild (an hour at most).
- **Storage**: rows of `credit_settings` (the admin switches' number store), key `home_trusted:<profile id>`, value = place. No migration.
- Fewer than 4 showable logos: number and link only. 8 or more: the row glides on a desktop (pause button, pauses under the pointer and focus; still under reduced motion). Phones swipe it. The limits are in `src/lib/marketing/trusted-rules.ts`.

## "Written in your voice. Built for search." (client, 19 Dec 2026)

After the plans (since 22 Dec 2026; before that after the three steps): `sections/article-showcase.tsx`, from the client's `RepGet-Article-Showcase-v3.html`. Three real published articles.

- **To take a business off**: delete its line in `SHOWN_ARTICLES` (`src/lib/marketing/article-showcase.ts`). The tab, the panel and "three" in the introduction follow.
- Titles, tables and FAQ counts are a snapshot of the live articles (checked 19 Dec 2026). If an article is rewritten, check them again.
- The articles' own words stay in their language; everything around them is translated (`src/lib/i18n/home/article-showcase.ts`).
- Pictures are in `public/images/home/articles/`, lazy; only the open tab's is fetched.
