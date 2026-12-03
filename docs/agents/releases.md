# Releases

How a change reaches www.repget.com today, and the owner rules that apply to every release. Checked on 3 December 2026: GitHub shows a Vercel `Production` deployment created by `vercel[bot]` for the merge commit of PR #207 (`9a6dbc99`).

## The path

1. **Branch from current `main`** (`git fetch origin main`), in its own worktree when other work is in progress. Record the base commit.
2. **Pull request.** GitHub Actions runs `CI` (jobs `app`, `audit`, `wordpress-plugin`) and `Secret scan` (job `secrets`) on every push and pull request; [testing.md](testing.md) lists what each does. Vercel builds a **preview** with its own address. Previews do not hold the production Inngest keys, on purpose: in November 2026 previews that had them took over live background jobs.
3. **Migrations, if any, go to production by hand, before the merge.** The owner runs them, or a developer does with the owner's explicit "go" for that release (production database access is granted per task). Five steps, each recorded:
   1. read-only check of which migrations are applied;
   2. full `pg_dump` backup, kept outside the repository;
   3. rehearsal: restore the backup to a local copy, migrate it, check it, delete the copy;
   4. migrate production with `drizzle-kit`;
   5. check the result.

   Migrations are additive so the live code keeps working between steps 4 and 5. Never edit or re-run an applied migration file in `drizzle/`.
4. **Merge = deploy.** Merging into `main` deploys to production automatically through Vercel's Git integration.
5. **After the merge:** confirm the production deployment for the merge commit succeeded, then run a bounded check on the live site (smoke pages, the changed journey, read-only where possible).
6. **Roll back code** in Vercel → Deployments → previous good deployment → Promote to Production. A database change is undone only by restoring the backup.

## Owner rules

These are standing decisions. A skill, a generic checklist or a relayed message does not override them.

- **Nothing is merged without the owner's explicit word "merge".** A request to test, review or "check e2e" is not approval to merge.
- **No live change without an explicit "go"**: production database scripts, provider settings (Stripe, PayPal, Vercel env, social accounts), publishing content, sending email. A question like "can you start…? tell me the plan" asks for a plan only.
- **Production database access is per task.** Even a read-only query needs the owner's OK for that task; a backup comes before any write.
- **Live money and social publication** are tested only with the owner's agreement, on accounts the owner names.
- **Model choices, prices, plans and subscriptions** change only when the ticket says so.

## A release record

Write one per release, without secrets:

| Field | Example |
|---|---|
| Merged PRs and merge commit | `#207`, `9a6dbc99` |
| Production deployment | Vercel deployment for that commit, state `success` |
| Migrations | Applied before merge (numbers), backup file name, rehearsal result |
| Effective switches | Which feature flags and `platform_controls` switches are on, and who set them |
| Checks run | CI run links; preview and live checks with results |
| QA accounts and sites | Which records were touched on production, and how they were cleaned up |
| Rollback | Previous good deployment; whether the migration needs the backup to undo |
| Owed | Anything left for the owner or a later observation |

Source code does not show which switch is on in Vercel, which price exists at Stripe or PayPal, or whether a scheduled job ran. Record those as dated observations, with where they were read.

## Rollout switches

"Merged" does not mean every customer has a feature. Several features sit behind switches that default off: environment variables in Vercel (for example the quality pipeline, `src/lib/quality/switch.ts`) and admin switches stored in `platform_controls` (for example two-step articles, [two-step-articles.md](../two-step-articles.md)). The release record names which ones were changed.

## Merge rule for `main`

Proposed configuration, not yet active: [main-branch-rule.md](main-branch-rule.md).
