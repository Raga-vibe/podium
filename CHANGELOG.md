# Changelog

All notable user-facing changes to this app are documented here.

## 2026-11-30 — Full audit, fix, optimize and polish pass

### Hosting

- **Moved to Vercel + Neon (Nov 29).** The Render service and `podium-db` are deleted; the app is live at https://podium-fawn.vercel.app with a Neon Postgres database. 14 hackathons, 83 requirements, 17 milestones, 57 rubric criteria, 8 projects and 8 users were copied over. `vercel.json` runs `pnpm build && pnpm migrate:production` on deploy. `render.yaml`, the Render URLs in `public/sitemap.xml` and `public/robots.txt`, and the Render mention in the privacy page are gone.
- **/home speed (Nov 30, commit f7c94e5).** The Cmd+K palette now lazy-loads and the voice-mode hooks and composer constants come from the toolkit's deep subpaths. Measured live on mobile (390px, warm): 131 JS files, 1167 KB JS (was 188 files, 1769 KB), loadEvent 1.52s (was 1.78s), networkidle 2.35s (was 3.09s).

### Security and correctness

- **SSRF fixed in `fetch-hackathon-page`.** It only fetches http/https URLs on public hosts now: private, loopback and link-local IPs are rejected, hostnames are DNS-checked, redirects are followed manually (max 5) with each target checked, and the response is capped at 2 MB before parsing. The rules page is scanned from the same fetch, not a second one, and a failed rules fetch is reported instead of swallowed.
- **`whats-left` overdue math fixed.** A past deadline now reports the absolute distance with an `overdue` flag (1h overdue is 0d 1h overdue, not -1d 23h), matching the board's own countdown. Regression tests added.
- **`save-hackathon` no longer orphans scores.** Replacing the rubric deletes the scores tied to the old criteria in the same transaction, and a concurrent upsert by the same URL can no longer fail on the unique index.
- **`list-hackathons` uses the latest score per criterion** (a rescored criterion counted twice before, so the Home card total disagreed with the board) and fetches column-limited rows instead of full requirement detail and score text.
- **Board order is real now.** `get-hackathon` returns requirements in board order (Build, Demo, Submission, Eligibility, then board order), and reorder moves stay inside the item's own category group, so a move no longer snaps back on refetch.
- **Race fixes.** `toggle-requirement` flips under a row lock inside a transaction; `add-requirement` computes the next order inside the insert; seeding is conflict-safe (two concurrent seeds no longer 500 on the unique index).
- **Ownership.** `view-screen` reads the on-screen board through `requireHackathon` instead of a bare select, and `reset-demo` scopes every child write to the board and the owner. `save-brief` now requires editor access (it was viewer) and reports failures with `fail()`.
- **Migration v4.** One score per criterion per board is now enforced by a unique index (existing duplicates are deduped first, keeping the latest), plus indexes on `briefs (owner_email, created_at)` and `hackathons (owner_email)`.

### Board and Home

- **Readiness and what's-left are one tap away.** The board's "What's left?" and "Am I ready to submit?" buttons now call the deterministic actions directly and show the result inline (open items, time left, weakest criterion; pass/fail with the check list and fixes), instead of only asking the agent.
- **Draft edits are safe.** The draft panel no longer wipes what I am typing when the agent saves a draft: it holds the agent's version aside with a "Load agent version / Keep mine" choice. Save is disabled on an empty or whitespace-only draft, and the server rejects whitespace-only bodies.
- **Confirm dialogs.** Reset demo, Clear board and Delete requirement now use an accessible dialog instead of the browser `window.confirm`.
- **Clearing the Hermes board sticks.** Clearing it on purpose records the choice, so Home no longer seeds it back on the next visit. Seeding also reports failures with a toast and a retry instead of spinning forever.
- **Today card.** A brief fetch error now shows a retry instead of masquerading as "No brief yet", and it only fetches the latest brief. The daily-brief copy now says the recurring job is a manual step in Settings, Automations (it is not created yet).
- **Touch targets and contrast.** Row controls (Accept/Reject, move, delete) are 36-40px instead of 24-28px, and the small orange and red text now uses the darker `burnt-orange` / `red-600` shades in light mode so it passes contrast.
- **Landing.** The mock board fallback is gone (the page shows the real screenshot or a plain note, never fake rows), the browser-chrome dots are visible in light mode, and the header fits at 390px.
- **Project drawer.** URL fields validate inline before submit, and the form only resets when the drawer opens, not while I am editing.
- **Dead code removed.** The unused `dropdown-menu`, `hover-card` and `separator` components, the `hello` template action, and the Slack-only `provider-api-request` (Podium has no Slack integration) are gone.

### Tests

- 42 tests, 5 files (was 39 tests, 5 files). New regression tests for the overdue-deadline math, and the misplaced `sortRequirementsByBoardOrder` tests in `tests/whats-left.test.ts` are replaced with real `whats-left` tests.
- `pnpm typecheck`, `pnpm agent-native:doctor` and `pnpm build` are clean.

### Not done (deliberate)

- **Guest mode stays.** The demo account (`/guest`) is still live and shared, so two simultaneous visitors can clobber each other's demo state. Removing it is a product decision, not a cleanup.
- **The daily-brief job is not created.** It is a manual step in Settings, Automations; the in-app Today card and settings are live, but nothing runs the brief on a schedule yet.
- **The toolkit i18n catalog is untouched.** About 24% of the 609 KB root chunk is non-English toolkit translation strings; splitting it per locale is a framework change, not a Podium one.

## 2026-11-07 — Final cleanup, debug and feature pass

### Model default (reverted)

- Builder.io keeps its own default model (gpt-6-luna). A global `agent.model` of Gemini 3.5 Flash-Lite was tried and reverted the same day: the framework's model setting is app-wide and would also switch Builder users to that model. The deployment Gemini key (GOOGLE_GENERATIVE_AI_API_KEY) uses the framework's Google provider default (gemini-3.8-flash). There is no supported per-provider default-model override.

### Features

- **Project links.** The project now has three link fields: repo URL, live (deployed) URL and Clips demo URL. The rubric coach scores against them (a missing link caps Usefulness & Execution and Innovation) and the submission writer lists them when present, never inventing a missing one. Migration v3 adds `projects.live_url`.
- **Submission readiness check.** New `check-readiness` action (deterministic: every requirement done, repo/live/Clips demo links present, every criterion scored, draft saved, deadline ahead) plus a `submission-readiness` skill and an "Am I ready to submit?" button on the board. Returns a pass or a fix list.
- **Apply top fix.** The button now adds the fix as a new requirement on the board via `add-requirement` (deterministic, with a toast); the agent does the same through the rubric-coach skill.
- **Rescore before/after.** Rescoring a criterion keeps the old score as `previousScore` (migration v3 adds `scores.previous_score`) and the board shows "Was X, now Y".
- **Draft export.** Copy as Markdown was already there; "Download .md" now downloads the draft as a Markdown file.

### Bug fixes

- **Timezone display.** The deadline is stored in UTC (`2026-11-10T07:59:00Z`). The Timeline and header now show it in the viewer's local zone with the correct zone label, plus the official "Nov 9, 11:59 PM PT". `formatInZone` no longer appends the raw IANA name (`America/Los_Angeles`).
- **Requirement checkboxes.** `toggle-requirement` accepts an optional explicit `done` (idempotent), the UI passes it, and the checkbox is disabled while its toggle is pending, so a double-click cannot flip twice. Clicking the title only edits, never toggles.
- **Hero mock stats.** The landing hero shows the real board screenshot (`public/board.png`); the fallback mock board no longer shows fake numbers ("3 of 5 done · Score 8.4 / 10" is gone).
- **Guest removal confirmed.** Zero matches for "Try the demo", "Continue as guest", "No setup for visitors", "no sign-up" or `demo@podium.app` anywhere in the repo; no `/guest` route. Landing CTAs are "Get started" and "View on GitHub". (Correction Nov 30: this was wrong. Guest mode is live: `/guest`, `server/routes/api/guest-signin.post.ts`, the demo pill in `server/plugins/auth.ts`, and the "Try the demo" link are all present. See the Nov 30 entry.)

### Clean code

- Zero `any` types (the last one, `pathForCommand(command: any)`, is now typed).
- `formatDay` delegates to `formatLocal` (one formatter, not two).
- `get-hackathon` reuses the shared `projectOutputSchema` and `scoreOutputSchema` instead of its own copies.
- MissionBoard row actions (Accept/Reject, reorder, delete) are disabled while pending; delete asks for confirmation.
- ImportBar submit is disabled after sending (until the URL changes).

### Tests

- 22 tests, 3 files (was 9 tests, 2 files). New `tests/podium-helpers.test.ts` covers the weighted total (official 40/20/20/20 rubric), board order (Build, Demo, Submission, Eligibility), deadline/timezone math (UTC storage, official Nov 9, 11:59 PM PT, local zone label), and `.ics` generation (one deadline event with the full name, UTC times, 24h and 2h alarms).
- `pnpm typecheck`, `pnpm agent-native:doctor` and `pnpm build` are clean.

### Not done (deliberate)

- Template leftovers (unused `ui/` components, i18n locales, template routes/actions, unused deps) are left in place: they are inert, and deleting framework template pieces risks breaking the app this close to the deadline. See AUDIT.md.
- `sameHackathonUrl`, `weakestCriterion` and `SEED_HACKATHON_URL` stay duplicated across the client/server boundary by design (client code cannot import server modules).
- The chat "Save failed" toast, sidebar duplicate titles and double-send guard live in the framework's chat template code, not in Podium's code; the template's own guards (`sentRef`, `retryStartedForRunsRef`) are present. No app-level change was made to framework chat code.
- Reset has no automated test (it needs a live database); it is covered by the fresh-account smoke test instead.

## 2026-10-10

### Fixed

- Large prompts with full context remain available to retry when sending fails.

## 2026-09-30

### Improved

- Chat uses a compact + menu with context submenus, keeps task, automation, and skill actions at the root, and omits Generate Image.

## 2026-09-27

### Fixed

- Chat retries the original request with its attachments after model setup.

## 2026-08-27

### Fixed

- Chat includes the runtime packages needed for provider keys after deployment.

For the full list of updates, see the [changelog folder](./changelog/).
