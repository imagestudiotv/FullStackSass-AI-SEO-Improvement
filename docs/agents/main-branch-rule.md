# Proposed merge rule for `main`

**Status: proposal, not active.** Nothing below has been applied. The owner decides and applies it.

## What GitHub shows today (read 3 December 2026)

| Check | Result |
|---|---|
| Classic branch protection on `main` | `404 Branch not protected` |
| Rules in effect for `main` (`GET /repos/{repo}/rules/branches/main`) | `[]` |
| Repository rulesets, inherited ones included | `[]` |
| Repository | public, owned by a user account; one collaborator (`imagestudiotv`, admin) |
| Allowed merge methods | merge commit, squash, rebase |

So a merge into `main`, and therefore a production deploy, can happen while CI is red or still running, and `main` can be force-pushed or deleted.

Check runs reported on the latest `main` commit (`9a6dbc99`), all from the GitHub Actions app (`integration_id` 15368):

| Check name | Workflow / job | Typical time |
|---|---|---|
| `app` | `CI` / `app`: typegen, `tsc`, lint, Vitest with real Postgres, build, CSP check | 13–20 min |
| `audit` | `CI` / `audit`: npm audit gates | ~1 min |
| `wordpress-plugin` | `CI` / `wordpress-plugin`: real WordPress + MySQL | a few min |
| `secrets` | `Secret scan` / `secrets` | ~1 min |

A `Vercel` commit status also appears (preview or production deployment). It is not proposed as a requirement: a Vercel outage would then block every merge, and the build is already covered by `app`.

## Proposal

One repository ruleset targeting the default branch:

| Rule | Setting | Why |
|---|---|---|
| Require a pull request | 0 approvals | Every change reaches `main` with its CI result attached. With a single account an approval count above 0 cannot be met: GitHub does not let an author approve their own PR |
| Required status checks | `app`, `audit`, `wordpress-plugin`, `secrets`, from GitHub Actions | The existing CI becomes a precondition of every merge |
| Require branches to be up to date | **Off** at first | On, every PR must be re-run after each merge (up to 20 min each). Turn on later if merges of stale branches cause breakage |
| Block force pushes | On | History of `main` cannot be rewritten |
| Restrict deletions | On | `main` cannot be deleted |
| Bypass list | Empty | Coding sessions use the owner's admin account, so an admin bypass would let them skip the checks. For an emergency the owner switches the ruleset to *Disabled* and back; GitHub logs it |

The owner's "merge" rule ([releases.md](releases.md#owner-rules)) stays the authority on *when* to merge. The ruleset only makes sure CI has passed when that happens.

### Decision for the owner: `audit` as a required check

`audit` can turn red without any change in this repository, when npm publishes a new high or critical advisory. Requiring it means no merge, including an urgent fix, until the dependency is updated or the advisory is accepted with an expiry in `.github/audit-allowlist.json`. That is the intended security posture ([security-day-1.md](../security-day-1.md)), but it is a real trade-off. The alternative is to require `app`, `wordpress-plugin` and `secrets` and keep `audit` visible but optional.

## Applying it (owner)

**In the browser:** Settings → Rules → Rulesets → New ruleset → New branch ruleset. Name `main: required checks`, enforcement *Active*, target *Include default branch*, then the rules in the table. For the status checks, add each name and pick *GitHub Actions* as the source.

**Or with the GitHub CLI**, logged in as the owner, from the repository root:

```sh
gh api -X POST repos/imagestudiotv/FullStackSass-AI-SEO-Improvement/rulesets \
  --input docs/agents/main-branch-ruleset.json
```

[main-branch-ruleset.json](main-branch-ruleset.json) holds exactly the settings above. Remove the `audit` entry first if you choose the alternative.

## Proving it works

The rule is not "done" until it is seen to work:

1. `gh api repos/imagestudiotv/FullStackSass-AI-SEO-Improvement/rules/branches/main` lists the four checks, `pull_request`, `non_fast_forward` and `deletion`.
2. A throwaway PR that changes nothing but a comment, with one test deliberately broken: GitHub shows *Merging is blocked* while `app` is red or pending.
3. Close that PR and delete its branch. Nothing is merged.

Do not test the force-push block by force-pushing `main`: if the rule were missing, that test would rewrite production history. Step 1 shows the rule is active.
