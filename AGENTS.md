<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# RepGet

RepGet writes and publishes SEO articles, social posts and short videos for its customers' websites, billed per website and paid in credits. Next.js on Vercel, Postgres (Supabase) through Drizzle, background jobs on Inngest. Merging into `main` deploys to production.

## Before you change anything

- **Start from current `main`.** `git fetch origin main`, then work in your own branch or worktree based on it, and record the base commit. Install with `npm ci` there (Node 22) before reading `node_modules/next/dist/docs/` or running checks. Other checkouts and worktrees may be on old branches or hold someone's unfinished work: leave them alone.
- **Read only what the task needs:** [GLOSSARY.md](GLOSSARY.md) for the domain terms, [docs/README.md](docs/README.md) for the guide on your area. Guides lag the code sometimes; the code wins, and you fix the guide.
- **Records of past work** (dated reports, release records, runbooks for old migrations) explain why things are as they are. They do not describe today's state. [docs/README.md](docs/README.md) says which is which.

## Rules that do not bend

- **Merge only on the owner's explicit word "merge".** No live change (production database, provider or Vercel settings, publishing, emails) without an explicit "go". Details: [docs/agents/releases.md](docs/agents/releases.md#owner-rules).
- **Never use production credentials in development or tests.** Tests run against PGlite or a local Postgres; paid providers are faked.
- **Money follows the website's owner:** charge `ownerOrgId`, never the actor's workspace ([GLOSSARY.md](GLOSSARY.md#people-workspaces-and-websites)). Credit charges run inside a transaction and carry a stable key.
- **Approved means this exact revision.** An edit must never publish content nobody approved.
- **Migrations are additive and never edited once applied.** They go to production by hand, before the merge.
- **Models, prices, plans and switches** change only when the ticket says so.

## Checking your work

[docs/agents/testing.md](docs/agents/testing.md) has the commands, what each kind of test proves, and what a ticket needs before it is done. In short: `npx next typegen`, `npx tsc --noEmit`, `npm run lint`, the affected `npx vitest run <path>` while working, then CI on the pull request. Say which checks ran, which were skipped, and what was faked.

## Agent skills

Project skills from mattpocock/skills, adapted for RepGet, are in `.claude/skills/`: [docs/agents/skills.md](docs/agents/skills.md). A skill's generic steps never override the rules above.

### Issue tracker

Local Markdown tickets and specs in `docs/specs/`, reviewed in pull requests; no GitHub issues. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: `GLOSSARY.md` at the root, `docs/adr/` once decisions are recorded. See `docs/agents/domain.md`.
