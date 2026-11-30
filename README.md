# Podium

**Turn any hackathon page into a live mission board, and get coached toward a winning entry.**

Live demo: **https://podium-fawn.vercel.app** · Built for the Builder.io Agent-Native Hackathon · Submitted Nov 9, 2026.

## The problem

When a hackathon opens, I lose the rules, the deadlines, the requirements and the rubric across five tabs and a PDF. I miss a deadline, I score myself wrong, and my submission reads like a guess.

## The solution

I built Podium so I paste one hackathon URL and get a mission board I share with an agent: requirements to tick off by hand, a rubric coach that scores my project honestly, a timeline with calendar export, and a submission draft written from the board. Every morning it briefs me on what is left.

## How it works

1. I paste a hackathon URL in the import bar. The agent reads the rules, deadlines, requirements and rubric into a board.
2. I tick requirements off by hand. The agent scores my project against the rubric, argues with me about the scores, and rescores with a before and after.
3. I apply the top fix and it lands on the board as a new requirement.
4. I click **Draft submission**, copy it or download it as `.md`, add the deadline to my calendar, and ask **Am I ready to submit?** for a pass or a fix list.

![Podium home: hackathon cards with countdowns and progress](docs/screenshots/home.png)
![A hackathon mission board: requirements, rubric and timeline](docs/screenshots/board.png)

Try it in under 2 minutes: paste `builder.io/hackathon` in the import bar, tick one requirement, ask the agent "what's left?", then save Podium itself as the project and hit **Score my project**. Sign up on the landing page and my Builder.io starter board is waiting, with **Reset demo** to restore it at any time. Every board is private to its owner.

## Architecture

Podium is built on the [Agent-Native framework](https://www.agent-native.com/docs/) (`@agent-native/core@0.224.0`, Chat template, standalone), with React Router 8, Vite, Nitro, Drizzle and Postgres.

- **One shared store.** All data lives in Postgres through Drizzle, defined in `server/db/schema.ts` and migrated by `server/plugins/db.ts`. The agent and the UI read and write the same rows, so a change on either side appears on the other instantly via live sync.
- **One operation, every surface.** Every capability is a `defineAction` in `actions/` with a zod schema and an `outputSchema`. The agent calls it as a tool, the UI calls it through `useActionQuery` / `useActionMutation`, and the CLI calls it with `pnpm action <name>`.
- **No AI inside actions or UI.** Actions are deterministic only: fetch, validate, save, compute. All reasoning (extracting rules, scoring, drafting) is done by the agent, guided by skills, which then saves results through actions.
- **The agent always knows what I am looking at.** The UI writes a `navigation` key to application state on every route change, and clicks write a `selection` key. The agent calls `view-screen` before acting, so "fix this" targets the item I selected.

| Table | What it holds |
| --- | --- |
| `hackathons` | Name, URL, organizer, organizer timezone, submission deadline, prize summary |
| `requirements` | Mission-board items: title, detail, category, done, source, status, order |
| `milestones` | Dated beats on the road to the deadline |
| `rubricCriteria` | Judging criteria with weights |
| `projects` | The entry: name, pitch, repo, live and Clips demo URLs |
| `scores` | Per-criterion score (0–10), rationale, top fix, my disagreement note, and the previous score |
| `drafts` | The submission draft |
| `briefs` | Saved daily briefs shown on the Today card |

Skills: `rules-extraction` (fetch a page, extract name, organizer, absolute deadlines with zones, requirements, rubric, prizes, never inventing anything) · `rubric-coach` (score each criterion 0–10 honestly, one-line rationale, single highest-impact fix) · `submission-writer` · `submission-readiness` · `daily-brief`.

## Live demo

Live at **https://podium-fawn.vercel.app**, hosted on Vercel with a Neon Postgres database. It was previously hosted on Render; I moved it to Vercel with Neon in Nov 2026 because the free Render Postgres database was due to expire on Dec 6, 2026.

## Evidence

- Submitted Nov 9, 2026 to the Builder.io Agent-Native Hackathon. Winners were announced Nov 13, 2026; Podium did not win.
- I built it during the hackathon from the Agent-Native Chat template, scaffolded Nov 5, 2026: the 8-table Postgres schema and migrations, 28 actions, 5 skills, the landing page, the Home page with import bar and Today card, the hackathon page with mission board, rubric coach, timeline, project drawer and submission draft, calendar export, and daily-brief settings.
- 42 tests in 5 files covering weighted totals, board order, timezone math, `.ics` generation, and the overdue-deadline math (`pnpm test`).
- The demo path above runs end to end on the live site: import, tick, score, rescore, draft, calendar export, readiness check.

## Live vs simulated

| Feature | Status |
| --- | --- |
| Mission board, rubric coach, timeline, project drawer, submission draft | Live |
| Calendar export (`.ics` with 24h and 2h alerts) | Live |
| Daily brief (in-app Today card, settings on the card) | Live in-app; the recurring job is a manual step in Settings, Automations and is not created yet |
| Agent reasoning (Builder.io, or a custom LLM key) | Live when a key is connected; the hosted app has a deployment key for signed-in users |
| Email / Google Calendar sync | Not built, deliberately deferred until the demo flow is flawless |

## Quick start

```bash
pnpm install
pnpm dev
```

Choose **Continue as local dev** on the welcome screen. No account needed locally.

> If `pnpm install` fails on the native `node-pty` build, use `pnpm install --ignore-scripts`; only the in-app terminal is affected.

Seed the demo board (already seeded on first run):

```bash
pnpm action seed-podium
pnpm action list-hackathons
```

Connect an LLM in the app (Use Builder.io, Custom keys, or a `GOOGLE_GENERATIVE_AI_API_KEY` / `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` in `.env`) so the agent can run the skills. Without a key the board, scoring UI and calendar export still work; the agent buttons ask me to connect one.

Useful checks:

```bash
pnpm typecheck
pnpm agent-native:doctor
pnpm test
pnpm action whats-left --hackathonId <id>
pnpm action export-calendar --hackathonId <id>
```

Deployment (Vercel + Neon): the Vercel project runs the build command from
`vercel.json`, which builds and migrates in one step:

```bash
pnpm install --ignore-scripts && pnpm build && pnpm migrate:production
```

For a manual deploy, run the same build and migrate, then:

```bash
npx vercel deploy --prebuilt --prod
```

Required env vars: `DATABASE_URL` (Neon pooled), `DATABASE_URL_UNPOOLED` (Neon direct, for migrations), `BETTER_AUTH_SECRET`. Set `AGENT_NATIVE_VERCEL_CRON_SCHEDULE` to a daily expression (for example `0 9 * * *`) and `CRON_SECRET` for the daily sweep.

## Tests

```bash
pnpm test
```

42 tests in `tests/`: weighted score totals, board ordering, timezone math, `.ics` generation, and the overdue-deadline math.

## Limitations

- The agent needs an LLM key to reason. On the hosted app a deployment key covers signed-in users, and the chat recommends Builder.io when the active engine is not Builder.io. The Gemini fallback I connected is maxed out, so a user on that fallback needs to connect Builder.io or join the org.
- The daily brief is in-app only; there is no email or Google Calendar sync yet.
- The rubric coach scores from the project details I enter; a thin or missing project description gives a thin score.

## Roadmap

- Google Calendar sync through OAuth, after the demo flow is flawless.
- A shareable read-only board view for teammates.
- More try-it imports for the hackathons I enter next.
