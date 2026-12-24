# 01 · Consolidate publishing decisions, same behaviour

Status: needs design (grilling with the owner before implementation)
Kind: behaviour-preserving refactor, like [article-allowance 01](../../article-allowance/issues/01-article-spending-in-one-place.md).
Recorded: 5 Dec 2026, from the AI Hero architecture review of `main` (candidate 1), checked against `main` at `261d0c52`.

## Problem

Whether, when and how an article goes to the customer's website is decided in several places. Each repeats part of the same rules:
- the first article goes live at once;
- otherwise not before its calendar day, and only with auto-publish on and a CMS connected (or the plugin);
- the two-step flow holds everything for the team;
- the managed Partner Network review gate;
- the publish-as setting.

Call sites on `main` at `261d0c52` (counts of `article/publish.requested`, `automaticStatus`, `pendingFirstArticle`, `checkReleasable`, `twoStepArticles`, `scheduledFor`, `autoPublish`):

| Where | What it decides |
|---|---|
| `src/inngest/functions/generate-article.ts`, step `auto-publish` | After writing: two-step, the review gate, first article, the plugin nudge, the calendar day, auto-publish, connected; sends the request |
| `src/inngest/functions/scheduled-articles.ts` | The daily release of due articles |
| `src/lib/articles/release.ts` | Release after the team's approval (two-step), first article |
| `src/lib/articles/first-article-release.ts` | Automatic release of a checked first article |
| `src/lib/plugin/due.ts` | What the WordPress plugin may collect, and when |
| `src/lib/publishing/actions.ts` | A Publish or Send-as-draft press |
| `src/lib/admin/network.ts` | Approval of a managed-network article |
| `src/lib/publishing/dispatch.ts` | The last check at every send: freeze, gate, exact revision, schedule rules per trigger, status from current settings |
| `src/lib/publishing/policy.ts` | Shared helpers (`automaticStatus`, `pendingFirstArticle`, `hasConnectedIntegration`) |

A rule changed in one place and not the others makes paths disagree: an article one path would publish and another would hold. Tests have to cover each path separately.

## Direction (to be decided)

One module answers "may this article go out now, how, and why not" for every trigger:
- the first article;
- automatic after writing;
- the daily release;
- after approval;
- the plugin's collection;
- a press.

The call sites become thin. `dispatch.ts` stays the last check at send time (it owns the claim and the exact revision); the question is whether the earlier decisions should ask the same module it uses. Decide with the owner before writing code (grilling skill), including where the seam sits and what the public test surface is.

## What must not change

- Every outcome on every path: who publishes what, when, as which status, and what is held.
- **Approval of the exact revision**, and every publishing gate (freeze, review gate, two-step, schedule rules per trigger).
- The dispatch claim's guarantees (one revision in flight; no duplicate creation; uncertain and expired outcomes).
- Inngest step ids, event names and ids, retries.

## How to work (when picked up)

1. **Characterisation tests first, against unchanged code, in their own commit.** One matrix per trigger × (two-step on/off, first article or not, connected/plugin/none, before/on the calendar day, auto-publish on/off, gate held/approved). Assert on what is sent (event, status, trigger) and what is held, through the public functions.
2. **Then the refactor, in its own commit.** The matrix passes unchanged, and deliberate breaks show each row can fail.
3. **Coordinate** with other sessions on the files above. No migration expected.

## Not combined with

[article-delivery 01 · A saved article is never marked failed](../../article-delivery/issues/01-saved-article-not-marked-failed.md), which only names what fails after delivery and does not move any publishing decision.
