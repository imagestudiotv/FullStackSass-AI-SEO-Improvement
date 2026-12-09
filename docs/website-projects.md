# Website projects

Customers ask RepGet's team to build a new website, redesign one, or improve an existing one. The team agrees the scope in a private project conversation, sends one quote in credits, and delivers. Client decisions of 2026-12-08 (Dec 8 ticket, mockups `repget-website-creation-v7.html` and `repget-website-improvements-v3.html`):

- **One wallet.** Projects are paid with the ordinary RepGet credits. A shortfall is bought at EUR 490 per 1,000 credits (`lib/credits/quote-topup*.ts`). There are no "service credits".
- **One quote per project.** The team may replace it until it is paid. Extra work after payment is a new request.
- **Three kinds.** `new` (website creation), `redesign` (design only) and `improvements` (fixes and improvements). Improvements replaced the "We fix the errors for you" add-on (`audit_fix`, deactivated by the migration).
- **Stages, 0-5, per track.** Creation (new, redesign): Brief received, Proposal, Design, Development, Final review, Launched. Improvements: Request received, Proposal, Approved scope, Implementation, Verification, Completed. The first quote moves a project to Proposal, and paying it moves the project to stage 2. The team moves the other stages by hand. The database refuses a stage past Proposal before payment, and stage 5 without the handover.
- **Files only in the conversation.** Pictures, PDF, Word and ZIP, up to 10 MB each. They live in the private bucket `website-project-files`, and every download goes through `/api/website-projects/files/<id>`, which checks access and then redirects to a five-minute signed link. Files are deleted six months after the project ends (completed or declined) by the Inngest job `website-project-files-cleanup` (daily at 03:50). Internal notes and internal files are seen by administrators only.
- **Emails.** The customer gets an email (in their language, the account's locale) and an in-app notice for every team reply and update: message, file, quote, quote replaced, review requested, progress, stage change, handover and decline. The administrators (`ADMIN_EMAILS`) get an email for new requests, client messages and files, review answers and payments. The admin sidebar counts new requests and projects with unread client messages.

## Code

| Where | What |
| --- | --- |
| `src/lib/website-projects/workspace-shared.ts` | Types, stages, website types and improvement focuses, file rules. Plain values for any screen. |
| `src/lib/website-projects/service.ts` | All the rules (server only): open, read, messages, files, quote, approvals, stages, handover, decline, retention. |
| `src/lib/website-projects/workspace-actions.ts` | The customer's server actions (below). |
| `src/lib/website-projects/actions.ts` | `payWebsiteProject` (accept and pay the quote), plus today's request form. |
| `src/lib/website-projects/admin.ts` | The team's server actions, each behind `requireAdmin()`. |
| `src/lib/website-projects/emails.ts`, `notify.ts` | Customer emails and notices, administrator emails. |
| `src/lib/website-projects/files.ts` | Private storage, signed links, and a `.data/` stand-in on a developer machine without Supabase. |
| `src/lib/website-projects/mockup-data.ts` | The mockups' website types with their SVG artwork, and the improvement focuses with their checklists. |
| `src/lib/i18n/website-project-workspace.ts` | The customer-facing words in six languages: stage and status names, types, errors and emails. |
| `src/app/(site)/admin/website-projects/` | The admin inbox and chat. Full screen, with its own top bar and sidebar as in the mockups. |

Tables (migration `website_project_workspace`):

- `website_projects` gains `name`, `site_type`, `concept_template`, `domain`, `stage`, `assignee`, `quote_title`, `final_url`, the read markers (`team_read_at`, `client_read_at`) and the activity times.
- `website_project_messages` holds the conversation. Its `kind` is one of text, file, quote, approval, progress, concept or handover. It has an `internal` flag, and a `status` for quotes (open, paid or replaced) and approvals (pending, approved or revision).
- `website_project_files` records the files.

The migration backfilled existing projects: their stage from their status, their name from the workspace, and their brief, quote, payment, delivery or decline as conversation entries.

## Workspace API (for the public funnel and the customer workspace)

`"use server"` functions in `src/lib/website-projects/workspace-actions.ts`. The caller's workspace always comes from the session (`requireOrg`), never from the browser, and errors come back in the caller's language. Each returns `{ ok: true, ... }` or `{ ok: false, error, code? }`.

| Function | Use |
| --- | --- |
| `startWebsiteProject({ kind, requestKey, name, siteType?, conceptTemplate?, brief, domain?, requirements?, contactName, contactEmail, contactPhone? })` | Opens a project after sign-in, as the funnel's last step. `requestKey` is a UUID made once per form, so retries make one project. `siteType` comes from `CREATION_TYPES` for new and redesign, or from `IMPROVEMENT_FOCUS` for improvements. `conceptTemplate` is the fixed template id shown (`[a-z0-9-]`). The brief becomes the first message, and a chosen template adds a `concept` entry. A workspace can have at most 5 projects waiting for a quote. Returns `{ id, created }`. |
| `listMyWebsiteProjects()` | `ProjectSummary[]`, newest activity first, each with `unread` (the team's messages since the customer last opened it). |
| `getMyWebsiteProject(id)` | `ProjectDetail`, with its messages and files and no internal entries, or `null`. File links are `file.href` (download) and `file.previewHref` (inline picture). |
| `sendProjectMessage(id, body)` | Posts a message of at most 4,000 characters. |
| `prepareProjectUpload(id, { name, type, size })`, then `fetch(uploadUrl, { method: "PUT", headers: { "content-type": contentType }, body: file })`, then `finishProjectUpload(fileId, body?)` | Shares a file. Check it first in the browser with `checkProjectFile()` and accept `PROJECT_FILE_ACCEPT`. |
| `answerProjectApproval(messageId, { approve, feedback? })` | Answers a review request once. Requesting changes needs `feedback`, which is also posted as a message. |
| `updateProjectBrief(id, { name, brief, domain? })` | Edits the brief until the project is closed. |
| `markProjectRead(id)` | Call this when the conversation is shown. |
| `payWebsiteProject(id, expectedCredits)` (`actions.ts`) | Accepts and pays the current quote (`creditCost`). It refuses with `price_changed` if the quote was replaced, or with `not_enough`. For a shortfall, link to `quoteTopUpHref(id, quoteRevision)`, where `quoteRevision` is in `ProjectDetail`. |

Stage and status names, types and errors in the customer's language are in `WEBSITE_PROJECT_WORKSPACE_COPY[locale]`, indexed by `project.track` and `project.stage`. Emails and notices link to `projectWorkspaceHref(id)` (`/website-projects?project=<id>`), so the customer workspace should open that project.

Conversation entries (`ProjectMessageView`):

| `kind` | What it shows |
| --- | --- |
| `text` | `body`. |
| `file` | `file`. |
| `quote` | `title`, `details` (the scope), `credits` and `status`. Only the `open` quote can be paid. |
| `approval` | `title`, `details`, `status` and `response`. |
| `progress` | `stage` and `details`. Written by `system` with `credits`, it is "payment received". With `title === "brief"`, it is "brief updated". |
| `concept` | `title` is the template id. |
| `handover` | `title` is the final URL, and `details` are the notes. |

## Public pages, funnel and customer workspace (stream G2)

| Where | What |
| --- | --- |
| `src/app/(marketing)/website-creation/`, `website-improvements/` | The public pages, ported 1:1 from the mockups inside the site's header and footer. Each page's CSS module is the mockup's own CSS, generated and scoped under `.root`; the markup keeps the mockup's class names through `cx()` (`components/website-funnel/classes.ts`). Other languages: `(localized)/[locale]/(pages)/…`. |
| `src/components/website-funnel/` | What both funnels share: the pinned hero scene, the build screen (four steps, pause/resume), the register panel, the mockups' icons and artwork. |
| `src/lib/website-projects/draft.ts`, `draft-actions.ts` | The funnel's draft. Saved before sign-up in the httpOnly cookie `rg_website_draft` (a week), claimed by `/website-projects` on the first visit with a session, into the caller's own workspace. The draft's `requestKey` makes the claim idempotent. |
| `src/lib/website-projects/concept-templates.ts` | The fixed concept designs, one per website type (no AI), and the improvements review plan. The template id stored on the project is `<type>-v1`. |
| `src/lib/website-projects/project-mode.ts`, `components/locked-tools.tsx` | Website-project mode: a workspace with projects, no website of its own and no entitled plan sees the growth tools locked in the sidebar, each opening an upgrade popup to /pricing. |
| `src/app/(site)/(app)/website-projects/` | The customer workspace (the mockups' client view) inside the app shell. It reuses the admin port's CSS module for the conversation, cards, rail and modals. |
| `src/lib/marketing/website-*/copy.ts`, `src/lib/i18n/website-workspace-ui.ts` | Their words in six languages. |

Sign-up in the funnel is Google, or name and email with the app's one-time code (Better Auth email OTP creates the account); there is no password step. `/contact?about=audit_fix` (the old "We fix the errors for you" quote link) redirects to `/website-improvements`. `/website-projects?type=new|improvements` goes to the public page when the workspace has no projects, and opens "New project" otherwise; `?type=redesign` opens the redesign request.
