# Testing and evidence

How to check a RepGet change, which kind of evidence each check gives, and what a ticket needs before it counts as done. The commands are the repository's own (`package.json`, `.github/workflows/ci.yml`). Checked against `main` at `9a6dbc99` (3 December 2026).

## Environment

| Need | Version / setting | Why |
|---|---|---|
| Node | 22 (CI uses `actions/setup-node` with 22) | |
| npm | 10 installs (`npm ci`). **npm 11.6+ to regenerate the lockfile** | npm 10 crashes on a full lockfile regeneration. Rules: [dependencies.md](../dependencies.md#changing-dependencies) |
| Postgres with pgvector (optional) | Any local server, e.g. `postgres://postgres:postgres@127.0.0.1:55432/postgres` | Only for the real-Postgres suites. Remote hosts are refused unless `TEST_POSTGRES_ALLOW_REMOTE=1`; never point it at a shared or production database |
| PHP 8.3 + MySQL (optional) | As in the `wordpress-plugin` CI job | WordPress plugin tests |
| Chrome (optional) | The installed one; `CHROME_PATH` selects another | Browser suites |
| `.env.local` | Copy `.env.example`; [credentials.md](../credentials.md) | Only for `npm run dev`. Unit tests ignore it: `vitest.config.mts` blanks `DATABASE_URL`, `DIRECT_URL` and the Anthropic key |

Never load production credentials into a coding or test environment. A file of real environment values in the working folder is not a reason to use it.

## Commands CI runs

The `app` job runs the first seven in this order. `audit` and `wordpress-plugin` are separate jobs of the same `CI` workflow, and `secrets` is the separate `Secret scan` workflow; all four run in parallel on every push and pull request.

| Step | Command | What it proves |
|---|---|---|
| Install | `npm ci --no-audit --no-fund` | The lockfile installs |
| Route types | `npx next typegen` | Must run before `tsc`: `tsconfig.json` includes `.next/types` |
| Types | `npx tsc --noEmit` | Whole project type-checks (`tsconfig.json` includes every `**/*.ts`) |
| Lint | `npm run lint` | ESLint, including the restricted-import rule for the patched Postgres driver |
| Tests | `npm test` | Vitest over `src/**/*.test.ts` |
| Build | `npm run build` | Bundles Remotion, then `next build` with no environment at all |
| CSP | `npm run check:csp-routes` (after a build) | No prerendered page sits under the nonce CSP |
| Secrets | `npm run check:secrets` (CI adds `-- --history`) | No credential in tracked files or history |
| Audit | `npm audit --omit=dev --audit-level=high` and `node scripts/audit-check.mjs` | No high/critical advisory beyond `.github/audit-allowlist.json` |
| WordPress | `npm run plugin:test`, then the PHP scripts in the `wordpress-plugin` CI job | Plugin against stubbed and real WordPress + MySQL |

While working, run the affected test files only: `npx vitest run src/lib/credits` or `npx vitest run path/to/file.test.ts`. Run the full set once at the end, or let CI run it. The full Vitest suite takes about 12–20 minutes and is heavy on a laptop.

### Real-Postgres suites

`*.postgres.test.ts`, `*.concurrency.test.ts`, `src/lib/billing/billing-concurrency.test.ts` and `src/lib/billing/cutover.test.ts` need independent connections, which PGlite cannot give. Without `TEST_POSTGRES_URL` they **skip**. CI sets `REQUIRE_TEST_POSTGRES=1` and `REQUIRE_PGVECTOR=1`, which turn that skip into a failure. Locally, run them with file parallelism off (in parallel they hit setup timeouts on a laptop):

```sh
TEST_POSTGRES_URL=postgres://postgres:postgres@127.0.0.1:55432/postgres \
  npx vitest run --no-file-parallelism --maxWorkers=1 postgres.test concurrency.test cutover.test
```

PowerShell:

```powershell
$env:TEST_POSTGRES_URL = "postgres://postgres:postgres@127.0.0.1:55432/postgres"
npx vitest run --no-file-parallelism --maxWorkers=1 postgres.test concurrency.test cutover.test
```

A test that skipped is not a test that passed. Say which suites ran.

### Known local-only failures (Windows)

- `src/lib/site-check.test.ts` can crash the worker with a libuv assertion when the checked script exits with code 1. It passes on Linux CI.
- `src/lib/db/rls.postgres.test.ts`: two tests sign in as `rg_rls_app` without a password. CI's Postgres uses trust auth; a password-auth local server rejects them (`28P01`).
- A local Postgres whose `timezone` is not UTC reads `defaultNow()` timestamps off by the offset. Production and CI are UTC.

Report these as environment failures, not as passes.

## Kinds of evidence

Each kind answers a different question. None stands in for another; a report says which ones were gathered.

| Kind | Where it runs | Real | Faked | Answers |
|---|---|---|---|---|
| **Static** | Local / CI | Types, lint, build | — | Does it compile and build without secrets? |
| **Unit and regression** | `npm test` | Application code; Postgres semantics through PGlite with every migration replayed | Every paid provider (AI, Stripe, PayPal, email, social); pgvector column replaced by text | Does the rule hold for these inputs? |
| **Rendered markup** | `*.render.test.ts` | Server-rendered HTML | No browser: no hydration, clicks, scrolling or navigation | Is the right thing in the markup? |
| **Database** | Real-Postgres suites | Separate connections, locks, races, pgvector | Providers | Does it hold under concurrency and real Postgres? |
| **WordPress** | `wordpress-plugin` CI job | WordPress, MySQL, separate PHP processes | RepGet's API inside each PHP process | Does the plugin behave on a real site? |
| **Browser** | Local app copy + throwaway DB + Chrome ([e2e/partners](../../e2e/partners/README.md)) | Routes, forms, sessions, server actions, hydration | Stripe, email, Inngest, clock (stated per suite) | Can a person complete the journey? |
| **Provider sandbox** | Stripe test mode, PayPal sandbox ([payment-provider-checks.md](../payment-provider-checks.md)); the opt-in paid content pilot (`e2e/content`, needs `REPGET_CONTENT_LIVE_PILOT=1`) | The provider | Production data and customer CMSs | Does the provider accept what we send, and what does it cost? |
| **Preview** | Vercel preview of a pull request | The deployed build | No production Inngest keys (on purpose), so background jobs do not run there | Does the deployed page render and behave? |
| **Live** | www.repget.com after an authorised release | Everything | — | Did the release work for real customers? |

The paid content pilot spends real AI and search credit. It never reads or writes a customer database or CMS, and it is **not** a production test. Run it only with the owner's approval and a stated budget ([content-improvements.md](../content-improvements.md)).

A fake "ready" state is not evidence that a video renders, a payment settles or a post publishes. Those need a sandbox check or a bounded live observation.

## What a ticket needs before it is done

"Implemented" is not evidence. A ticket is complete when its record shows:

1. **Base**: repository, branch and the base commit the diff was made against.
2. **Acceptance criteria**: each one observable, with how it was checked.
3. **A failing signal first**, for bugs: a test or browser step that failed on the reported symptom before the fix and passes after it. For copy and layout changes, a browser screenshot can be more useful than a unit test that repeats the text.
4. **Commands and results**: exact commands, pass/fail counts, and any suite that skipped or failed for an environment reason.
5. **Evidence kinds**: which kinds from the table above were gathered and which boundaries were faked.
6. **Release needs**: migrations, environment settings, switches, provider setup, and who does each.

Minimum by change type:

| Change | Minimum before review |
|---|---|
| Documentation only | Links resolve; commands named exist in `package.json` / the workflows |
| Copy or layout | Affected tests; screenshots at 1600×770, 1440×900 and 390×844 from a real browser (preview or local) |
| Business rule (credits, billing, ownership, approval, publishing) | Failing-then-passing test at the public boundary; real-Postgres test where locks, races or the ledger are involved |
| A customer journey | A browser run of the journey on a throwaway database, plus a deliberate break that makes it fail |
| Migration | Applies on a fresh database and on a restored copy; [releases.md](releases.md) |
| Provider integration | Unit tests with the provider faked, plus a sandbox check before release |
| AI prompt or model step | Unit tests for the parsing and rules; a paid comparison only with owner approval and a budget |

CI must be green on the pull request before anyone asks for a merge. See [releases.md](releases.md) for what happens after that.
