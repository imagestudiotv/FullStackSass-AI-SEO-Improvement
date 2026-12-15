# 01: A video made and saved for later comes back unchanged after a reload

Status: ready-for-agent
Blocked by: None (can start immediately)

**Pilot ticket** for the browser-regression suite.
**Type:** test infrastructure plus one customer journey. No application behaviour changes.
**Base:** current `origin/main` after `git fetch origin main` when the work starts; record the commit.

## Why

The Videos page and `lib/video` changed in 32 of the 102 pull-request merge commits on `main` since 1 November 2026. Today they are covered by server-rendered markup tests (`videos/*.render.test.ts`) and unit tests. Neither can show that a person can actually click through the journey in a browser and find the video again after a reload. This ticket makes that journey a repeatable browser test on a throwaway database. It is the first step towards the browser checks in CI.

## The journey

A website owner with credits, on the Videos page:

1. opens **Today's ideas**, presses **Edit** on an idea, changes its hook to a unique text, and saves (free);
2. reloads the page: the idea shows the edited hook;
3. makes the video (**Approve**, or **Save & approve** in the editor). The publishing window opens with "Making your video…";
4. chooses **Save for later** → **Save** (the window closes);
5. reloads the page and opens **Saved Videos**: the video is there with the edited hook. Opening it shows the publishing window again.

## Acceptance criteria

Each one is checked by the test, in the browser or in the throwaway database:

1. After step 2 the edited hook is shown, read from the server: a fresh page load, not client state.
2. After step 3 the credits shown on the page are lower by exactly the `video_post` price, and the database has exactly **one** `credit_spends` row for this idea (action `video_post`), charged to the website owner's workspace.
3. After step 5 the video is listed in **Saved Videos** and not in Today's ideas, with the edited hook, status `approved` (making).
4. **Nothing is published:** the idea's `destinations` holds no `posting` or `posted` entry, and no publishing call was made (Inngest is unreachable in this setup and bundle.social has no key).
5. **One make, one job:** exactly one `video/make.requested` event is recorded in the job outbox for the idea.
6. **No double charge:** pressing Approve twice quickly, or repeating the request, still leaves one charge.
7. At 1440×900 and 390×844, the publishing window and Saved Videos have no horizontal overflow and no console errors.
8. **The test can fail:** with a deliberate local break, for example `savedVideosWhere` without `approved`, the run fails on criterion 3. Record that failing run, then undo the break (never commit it).

## Test boundaries (agreed, so the implementer does not need to ask)

| Real | Faked or absent |
|---|---|
| The app as built (`next build`), routes, sign-in, server actions, the Videos page, the database | Inngest: pointed at a closed port, so jobs are recorded in the outbox and never run |
| Postgres: a throwaway `repget_e2e_*` database on localhost | Rendering, voice, AI: never reached. The video stays `approved` (making) |
| Chrome over the DevTools protocol (the existing driver in `e2e/partners/browser.ts`) | bundle.social, Stripe, email: no keys |

- Reuse the partner suite's isolation: an app **copy outside the repository** with no `.env` file, a localhost database named `repget_e2e_*`, and the guards in `e2e/partners/app.mjs` and its vitest config. Share code with it rather than copying it; moving the shared parts to `e2e/shared/` is fine.
- Seed the account, website, credits (a `purchase` ledger row) and one `new` idea for today directly in the database. Do not call AI to create ideas. The workspace must not be in a trial with free videos left, or no credit is charged.
- No change to application code is expected. If one turns out to be needed (for example a stable `data-` attribute to find an element), keep it minimal and say why in the PR.

## Out of scope

- A real render, voice or publication. A video forced to `ready` with fixture files is **not** render evidence. A real render is a separate, owner-approved bounded check.
- The per-platform texts typed in the publishing window's Manual mode. They are kept only in the browser's localStorage (`publish-popup.tsx`), so a reload on another device does not keep them. Whether that is intended is an owner question, not part of this ticket.
- Adding the suite to CI. Follow-up ticket, once the run is stable locally (it needs Chrome, a Postgres service and a built app copy on the runner).
- The invited-editor variant (the editor makes the video, the owner's workspace pays). A good second journey for the same suite.

## Evidence to hand in

- Branch, base commit, diff.
- Commands to prepare, build, start and run, and their output: pass counts, duration.
- The failing run from criterion 8, then the passing run.
- Screenshots of steps 3 and 5 at both sizes.
- What was faked, as in the table above.

## Open questions for the owner

1. Should the Manual-mode texts in the publishing window be saved on the server, so they survive another device or a cleared browser? (Today: this browser only.)

## Comments
