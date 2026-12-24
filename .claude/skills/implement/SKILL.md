---
name: implement
description: "Implement a piece of work based on a spec or set of tickets."
disable-model-invocation: true
---

Implement the work described by the user in the spec or tickets.

Before anything else (RepGet): confirm you are on a feature branch based on current `origin/main`, not on `main` or someone else's branch, and note the base commit. If not, stop and say so. Never push, open or merge a pull request from this skill: merging `main` deploys to production and needs the owner's explicit "merge".

If the user passes a ticket reference, fetch it from the issue tracker and state its title before starting. If the reference is ambiguous, ask.

Call the Skill tool with "tdd" where possible, at pre-agreed seams.

Run typechecking regularly, single test files regularly, and the full test suite once at the end. The commands and the evidence a ticket needs are in `docs/agents/testing.md`.

Once done, commit your work to the current branch.

Then call the Skill tool with "spec-review" to review the work. Commit any fixes on top.
