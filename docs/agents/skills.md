# Agent skills (pilot)

Fourteen skills from [mattpocock/skills](https://github.com/mattpocock/skills) (MIT, [licence](../../.claude/skills/LICENSE-mattpocock-skills)), installed as editable project files in `.claude/skills/`. Upstream commit **`1f8d61cb8488f474a657391d7d7bdb78a36642d7`** (3 December 2026, plugin version 1.3.2); `skills-lock.json` records the source and hash of each.

Skills are instructions for the agent, not a runtime service. They do not replace tests, review or the owner rules in [AGENTS.md](../../AGENTS.md).

## What is installed

You start these (they never start on their own):

| Command | Use it for | Writes |
|---|---|---|
| `/grill-with-docs` | Settle unclear product rules before building. Asks questions in rounds (each round bundles every question that can be asked now, with a recommended answer) and looks facts up itself | `GLOSSARY.md`, and `docs/adr/` for lasting decisions |
| `/to-spec` | Write down a settled change that spans several sessions | `docs/specs/<feature>/spec.md` |
| `/to-tickets` | Split a spec into tickets that each deliver something a person can check | `docs/specs/<feature>/issues/NN-*.md` |
| `/implement` | Build one ticket in a fresh session: tests first where agreed, then commits to the current feature branch, then `spec-review` | Commits on the current branch. Never pushes |
| `/retro` | After a session or an escaped bug: propose a check, test or note that would have prevented it | Nothing; it proposes |
| `/handoff` | Pass work to another session | A note in the system temp folder |
| `/setup-matt-pocock-skills` | **Do not run.** Its output was written by hand ([issue-tracker.md](issue-tracker.md), [domain.md](domain.md), the *Agent skills* section of `AGENTS.md`). Running it again would propose GitHub issues and add a second block to `CLAUDE.md`. When another skill says "run `/setup-matt-pocock-skills`", the configuration it wants is already in those files | — |

Called by the ones above, or by the agent when relevant: `grilling`, `domain-modeling`, `tdd`, `codebase-design`, `diagnosing-bugs` (also on "debug this"), `spec-review`, `writing-for-agents`.

Left out of the pilot: `grill-me` (covered by `grill-with-docs`), `implement-spec` (branches, worktrees, many parallel agents, pushes and PRs), `improve-codebase-architecture` (later, for the article pipeline survey), `triage` and `wayfinder` (built around tracker labels).

## RepGet changes to the upstream text

The unmodified upstream copy is its own commit, so `git diff` against it shows exactly these:

| Skill | Change | Why |
|---|---|---|
| `code-review` → **`spec-review`** | Folder and name renamed; description narrowed | The upstream name shadows Claude Code's built-in `/code-review`. The two do different jobs: `spec-review` compares the diff with the repo's standards and the ticket; `/code-review` hunts for bugs. Use both on risky changes |
| `implement` | Checks the branch and base first; never pushes or merges; points at [testing.md](testing.md); calls `spec-review` | It commits by itself (the review comes after that commit, and its fixes are committed on top; nothing leaves the machine until a person pushes), and merging `main` deploys to production |
| `to-tickets` | Local tickets go to `docs/specs/<feature>/issues/` instead of `.scratch/` | Tickets are reviewed in pull requests like other docs |
| `diagnosing-bugs` | *RepGet limits*: loops on local data and faked providers; any production look needs the owner's OK | The upstream text allows asking for production instrumentation |
| `tdd` | Reference to `code-review` renamed | Follows the rename |

## A normal session

1. Fresh branch or worktree from current `main` (AGENTS.md).
2. Unclear rules → `/grill-with-docs`. Already decided → straight to the ticket.
3. Large change → `/to-spec`, then `/to-tickets`. Small change → one ticket file, or none.
4. `/implement docs/specs/<feature>/issues/01-….md` in a fresh session.
5. Correctness review (`/code-review`) for money, permissions, publishing or background jobs, in addition to `spec-review`.
6. Evidence in the PR as [testing.md](testing.md) asks. The owner decides on merge.
7. `/retro` when something went wrong that a check could have caught.

## Updating

Do not run `npx skills update` in the repository: it would overwrite the RepGet changes, and reinstall `code-review` under its upstream name. Instead:

1. In a scratch folder outside the repository: `npx skills@latest add "mattpocock/skills#<new-sha>" --skill <names> -a claude-code --copy -y`.
2. Diff it against `.claude/skills/`, port the RepGet changes above, and update the commit in this file and in `skills-lock.json`.
3. Review it in a pull request like any other change.

Do not also install the `mattpocock-skills` Claude Code plugin: every skill would appear twice.
