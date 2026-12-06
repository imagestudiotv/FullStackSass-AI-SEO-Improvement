# Issue tracker: local Markdown

RepGet's tickets and specs for agent work live as Markdown files in `docs/specs/`, reviewed through normal pull requests. No GitHub issues, labels or projects are created by the skills.

The owner's own requests arrive outside the repository (tickets, messages, mockups). A spec here restates the settled parts; it does not replace the owner's wording, and it never invents a decision the owner has not made.

## Conventions

- One feature per directory: `docs/specs/<feature-slug>/`
- The spec, when one is needed, is `docs/specs/<feature-slug>/spec.md`. A small, already-decided change needs no spec.
- Tickets are one file each: `docs/specs/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01` in dependency order, never one combined file.
- Near the top of each ticket: a `Status:` line (`ready-for-agent`, `in-progress`, `done`, `blocked`) and a `Blocked by:` line.
- Comments and later decisions are appended at the bottom under `## Comments`, dated.
- A ticket is `done` only with the evidence listed in [testing.md](testing.md#what-a-ticket-needs-before-it-is-done).

## When a skill says "publish to the issue tracker"

Create the file under `docs/specs/<feature-slug>/` (create the directory if needed). Do not commit it to `main` directly; it travels in the branch's pull request.

## When a skill says "fetch the relevant ticket"

Read the file at the referenced path. The user will normally pass the path.

## Triage labels

The `triage` skill is not installed. Where a skill applies the `ready-for-agent` label, write `Status: ready-for-agent` in the file instead.
