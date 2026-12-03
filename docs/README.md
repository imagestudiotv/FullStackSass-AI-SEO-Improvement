# RepGet documentation

Start with [AGENTS.md](../AGENTS.md) (project rules) and [GLOSSARY.md](../GLOSSARY.md) (domain terms). This page sorts the rest into guides that describe the system as it is, and records of past work.

A guide can lag behind the code. When the two disagree, the code is right; fix the guide in the same change, or note the gap in the ticket.

## Working on the code

| Guide | For |
|---|---|
| [agents/testing.md](agents/testing.md) | Commands, test environments, kinds of evidence, when a ticket is done |
| [agents/releases.md](agents/releases.md) | Merge, migrations, deploy, rollback, owner rules |
| [agents/main-branch-rule.md](agents/main-branch-rule.md) | Proposed GitHub rule for `main` (not active yet) |
| [specs/](specs/README.md) | Tickets and specifications being worked on |
| [dependencies.md](dependencies.md) | How to change dependencies and the lockfile (its status table is dated) |
| [credentials.md](credentials.md) | Every credential by variable name, the secret scan, rotation |

## Product areas (current guides)

| Area | Guide |
|---|---|
| Credits, spending, refunds | [credits.md](credits.md), [earn-credits.md](earn-credits.md). credits.md predates the Free plan and the video, social and chat prices; [GLOSSARY.md](../GLOSSARY.md#credits) has the current list |
| Plans and prices | [plan-catalog.md](plan-catalog.md) |
| Article research and quality | [content-improvements.md](content-improvements.md) (its scope line is dated 2026-10-20), [two-step-articles.md](two-step-articles.md), [internal-links.md](internal-links.md), [site-library-and-languages.md](site-library-and-languages.md) |
| Videos and social | [videos.md](videos.md), [social-media.md](social-media.md) |
| AI chat and AI visibility | [ai-chat.md](ai-chat.md), [ai-visibility.md](ai-visibility.md) |
| Backlinks and reporting | [backlink-reporting.md](backlink-reporting.md), [managed-network.md](managed-network.md) |
| RepGet's own blog | [blog.md](blog.md), [blog-autopilot.md](blog-autopilot.md), [blog-languages.md](blog-languages.md) |
| WordPress connector | [wordpress-connect.md](wordpress-connect.md) (written for plugin 1.7.0; the plugin is now 1.10.x) |
| Emails, feedback, analytics | [emails.md](emails.md), [feedback.md](feedback.md), [site-analytics.md](site-analytics.md) |
| Partner (affiliate) program | [partner-program.md](partner-program.md), [partner-program-launch.md](partner-program-launch.md) (rollout runbooks; its status lines are dated) |

## Records of past work

Kept for their evidence and reasoning. They describe the state **on their date**, not today's. Do not follow their status lines, blockers or "not yet deployed" notes as current.

| Record | Date and scope |
|---|---|
| [release-readiness.md](release-readiness.md) | September 2026: audit fixes and migrations 0034–0042 |
| [release-notes.md](release-notes.md) | September 2026: billing integrity, quotas, plugin 1.5.2 |
| [migration-cutover.md](migration-cutover.md) | Runbook for migrations 0034–0042 |
| [security-day-1.md](security-day-1.md) | 2026-10-05 security work |
| [security-review-2026-10-12.md](security-review-2026-10-12.md) | 2026-10-12 hardening |
| [blog-upgrade-setup.md](blog-upgrade-setup.md) | October 2026 blog release |
| [payment-provider-checks.md](payment-provider-checks.md) | Checks for the November payment branch |
| [partner-program-progress.md](partner-program-progress.md) | Partner program build, phase by phase |
| [paypal-go-live.md](paypal-go-live.md) | The checklist used to switch PayPal subscriptions on |

The current release process is [agents/releases.md](agents/releases.md).
