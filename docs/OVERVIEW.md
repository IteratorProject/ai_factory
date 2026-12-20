# AI Factory: project overview

As of 2026-12-20. The live copy, with two diagrams (screen map, architecture) and review comments, is the claude.ai doc
"AI Factory: project overview": https://claude.ai/artifact/5TBq6BkQ9zSKYrLNJEFLWc. This file is the same text for
agents that cannot open claude.ai. When they differ, the live doc wins; update this file after changing it.

## Summary

AI Factory is a cross-platform desktop app (Linux, macOS, Windows) where one person hands projects to a team of AI
agents and tracks them from the top. Projects go to departments (Business, Marketing, Dev); each department has one
leader agent and several employee agents that share the department's context.

Phase 1 is done: a clickable UI with mock data, plus two real features — importing a project from local folders (a
read-only scan and an AI dispatcher that writes the brief) and a Project room for changing a project's direction with
all leads at once. No agent does real work yet; that is phase 2.

- Repo: `~/Projects/ai-factory` (branch `main`, no remote, nothing pushed)
- Stack: Tauri 2 + React 19 + TypeScript + Vite + zustand
- Checks today: 82 TypeScript tests + 3 Rust tests pass; typecheck and build pass
- Web preview (owner-only): https://claude.ai/artifact/6EHfQoQBCjoRuggRc1otPg

## Core concepts

The project is the top level: the user tracks projects, not departments or agents.

| Concept | What it is | Where in code |
| --- | --- | --- |
| Project | A piece of work with a name, a goal, done-when items and ordered steps (one step per department) | `Project` in `src/types.ts` |
| Done-when item | One checkable yes/no condition for finishing the project | `DoneWhenItem` |
| Dispatcher | Factory-level agent that reads a brief (or a folder scan) and suggests departments, their order and first tasks | `suggestDepartments`, `src/native/import.ts` |
| Department | Business, Marketing or Dev. One leader, several employees, shared context, default model | `Department` |
| Agent | One department, one role (`leader` or `employee`), provider, model, effort, access, instructions | `Agent` |
| Task | One unit of work in a step, assigned to one agent; status waiting / working / needs_you / done | `Task` |
| Needs-you item | An agent waits for the user (upload, reply, review) | `NeedsYou` |
| Lead chat | The user and ONE lead talk about that department's part of one project | `LeadChat` |
| Project room | The user and ALL leads of a project talk about its direction; leads propose, the user applies | `ProjectRoom`, `src/store/room.ts` |
| Direction | A versioned goal + done-when (v1, v2 …); every applied version is kept in history | `DirectionVersion`, `DirectionProposal` |
| Data request | An agent of project A asks project B for data; B's lead decides; shared data is read-only | `DataRequest` |
| Project source | For imported projects: the folders on disk, git info, who wrote the plan; always read-only for now | `ProjectSource` |

## Rules and decisions

These came from the user's feedback on the mockup and later rounds. Keep them when changing the app.

**Design rules**

1. Keep it simple: one screen answers one question. Detail hides behind a toggle or another page.
2. Projects are the top level. No department "load" or agent statistics on Home.
3. No calendar or timeline layouts. A project's steps are a vertical list of department cards.
4. Titles are UPPERCASE in the Doto dot-matrix font.
5. Colours: green = done, white = working, red = needs you, dark grey = waiting. Red is the only accent.
6. Every progress number says what it measures ("PROJECT PROGRESS", "4 of 10 tasks done").
7. A brief is: what, goal, and done-when as separate items. No priority or deadline field.
8. Chat with a lead, and the Project room, are pages of their own.
9. No token budget per agent. Robot avatars, and role presets that fill an agent's instructions.
10. The look mixes OpenCode's style with the user's Glyph OS theme (black, dotted background, Space Grotesk / Space Mono / Doto).

**Domain rules (enforced in the store)**

- One agent belongs to one department and has one role. Department and role never change.
- Work moves between departments without user approval, but the sending lead reviews it first.
- Cross-project data: another project's lead may only read. Only a project's own agents (their department is one of the
  project's steps) may write that project's context.
- Effort must be one the provider supports (Claude: low–max, Gemini via agy: low–high, OpenCode: none).
- Imported folders are read-only. The scan never opens secret files (.env, keys, credentials, secrets folders).
- Project room: only the leads a message touches reply (@name asks one lead). A direction changes only when the user
  presses Apply on a proposal; Keep closes it. Every applied version stays in history.

## User flow

The user lives on Home and goes down into one project; every other page is one click from the project page.

Screen map (drawn in the live doc): Home → New project, Project, Departments (rail). New project → Import a project,
and Start → Project. Import → Start → Project. Project → Project room, Lead chat. Applying a direction in the room
posts a note in every Lead chat.

| Screen (route) | The one question it answers | Main actions |
| --- | --- | --- |
| Home (`home`) | What needs me, and where is each project? | Needs-you list, project cards (state, headline, steps, progress), + New project |
| New project (`new`) | What is the work? | Step 1 brief (what, goal, done-when items, linked projects) → step 2 departments suggested by the dispatcher → Start |
| Import a project (`import`) | Is this plan right? | Pick main + asset folders → read-only scan → dispatcher writes the plan → edit and Start |
| Project (`project`) | How far is this project, and is anything stuck? | Progress, done-when, needs-you cards, data from other projects, project folder, steps with tasks |
| Project room (`room`) | Where is this project heading? | Talk to all leads, see the proposed direction, Apply or Keep, history of versions |
| Lead chat (`chat`) | What do I want to tell this lead? | Message one lead, quick chips, see data-request events |
| Departments (`departments`) | How is each agent set up? | Org chart per department, shared context, agent settings (provider, model, effort, access, role preset, instructions) |

Shortcuts: `ctrl+p` opens the command palette, `n` opens New project.

**Journey 1: start a project from a brief**

1. Home → + New project.
2. Write what, goal and done-when items; optionally link other projects.
3. Next: the dispatcher suggests departments in order with a reason each; untick any.
4. Start: the project gets one step per department, first tasks, and an opening message from each lead.

**Journey 2: import an existing project folder (desktop app only)**

1. New project → "or import a project folder" (or `ctrl+p` → Import a folder).
2. Choose the main code folder and optional asset folders (images, docs).
3. The app scans them read-only, then the dispatcher (Claude Sonnet 5.5, medium) writes name, goal, done-when, steps,
   tasks and files to share (about 10 s, about $0.03).
4. Review: edit anything, untick steps or files, change assignees → Start.

**Journey 3: follow a project and unblock it**

1. Home shows a needs-you row or a red card → open the project.
2. Answer the needs-you card (Upload / Review / Reply in chat), or open Show tasks on a step.
3. Chat with a step's lead to adjust that department's work.

**Journey 4: change the project's direction**

1. Project → Project room.
2. Tell all leads what you want; only the affected leads answer.
3. When the message asks for a change (or you press "Ask for a new direction"), the leads post Direction vN: new goal,
   done-when added/removed, and what changes per department.
4. Apply: goal, done-when, tasks and step plans update, each lead posts a note in its Lead chat, and the old version
   stays in History. Keep: nothing changes.

## Tech architecture

A React single-page app runs inside a Tauri 2 window; all state lives in one zustand store, and only the import
feature crosses into Rust.

Architecture (drawn in the live doc): Web view = Screens + shell → Store (useFactory: actions, selectors, room.ts,
mock.ts) → localStorage (persist). `native/import.ts` → `invoke` → Rust `scan_folder` (reads local folders, read-only)
and `run_dispatcher` (runs the claude CLI, no tools) → reviewed plan → `importProject` in the store.

**Stack**

| Layer | Choice | Notes |
| --- | --- | --- |
| Desktop shell | Tauri 2.13 (Rust, WebKitGTK on Linux) | Rust pinned to 1.95 in `src-tauri/rust-toolchain.toml` (wry needs ≥ 1.92; the machine's default is 1.91) |
| UI | React 19 + TypeScript 7 (strict) + Vite 8 | Inline styles + CSS variables, no CSS framework |
| State | zustand 5 with `persist` | localStorage key `ai-factory-v1`; data + route persist, functions do not |
| Tests | vitest 5 + jsdom + Testing Library; `cargo test` | 82 TS tests, 3 Rust tests |
| Fonts | Doto, Space Grotesk, Space Mono (OFL) | Bundled in `public/fonts` |
| Plugins | `tauri-plugin-dialog` (folder picker), `tauri-plugin-log` (debug) | Capability `dialog:default` |

**Repo layout**

| Path | What lives there | Owner |
| --- | --- | --- |
| `CONTRACT.md` | Build contract: design rules, file owners, store API, components, import and room rules | lead |
| `src/types.ts` | Every domain type | lead |
| `src/catalog.ts` | Providers, models, efforts per provider, role presets | lead |
| `src/store/api.ts` | The store interface (`FactoryState`) screens code against | lead |
| `src/store/store.ts` | zustand store: actions, persist | T2 + lead |
| `src/store/mock.ts` | Mock departments, 13 agents, 4 projects, tasks, chats, data requests, one room | T2 |
| `src/store/selectors.ts` | Pure derived values: progress, step/project state, headline, leads, chats, rooms | T2 + lead |
| `src/store/room.ts` | Project room logic (affected leads, proposals, apply, keep) | lead |
| `src/native/import.ts` | Bridge to Rust: scan, dispatcher prompt + JSON schema, path check | lead |
| `src/seed.ts` | Web preview only: imports a bundled `seed.json` once | lead |
| `src/components/` | Kit: DotBar, RobotAvatar, Button, Card, Label, DotTitle, StatusIcon, StatusText, PromptBox, KeyHint | T1 |
| `src/shell/` + `src/App.tsx` | Rail, route switch, command palette, global keys | T3 |
| `src/screens/` | Home, NewProject, ImportProject, Project, ProjectRoom, LeadChat, Departments | T4–T11 |
| `src/theme/tokens.css` | Colour, font and radius variables | lead |
| `src-tauri/src/import.rs` | Read-only folder scanner + dispatcher runner | lead |
| `docs/mockup/` | The phase 0 mockup artboards, used as the visual reference | lead |

**Data model and state**

- `FactoryData` = projects, departments, agents, tasks, needsYou, chats, dataRequests, rooms. Plus `route`.
- Screens read with `useFactory((s) => …)` and derive with the pure selectors; they change data only through store
  actions and navigate only with `navigate(route)`.
- Routing is a `Route` union in the store (no URL router), so the desktop app and the web preview behave the same.

**Import pipeline (Rust side)**

1. `scan_folder(path)`: walks the folder read-only. Skips `node_modules`, `.git`, `.next`, `dist`, `build`, `target`
   and similar; never opens secret-looking files (.env*, keys, .pem, credentials, secrets folders) and only counts
   them. Returns README, AGENTS/CLAUDE notes, package.json names, git remote/branch/last 15 commits, top-level folders,
   file types, docs and image paths.
2. `run_dispatcher(prompt, system, schema, model, effort)`: runs `claude -p` with `--tools ""`, `--strict-mcp-config`,
   `--setting-sources ""` and `--json-schema`, so the model has no tools and sees only the scan text. Model and effort
   are checked against an allow-list; 5-minute timeout.
3. `resolvePlanFile` (TS) keeps only files the scan actually listed, so a made-up path never reaches the project.

**Security**

- Nothing writes into imported folders. No network calls besides the `claude` CLI the user already uses.
- Workers never get secrets and never read `.env`, `~/.pgpass` or secrets folders.
- The web preview bundles only mock data and one scan snapshot; it is visible to the owner only.

## How it was built

A lead agent (Claude Opus 5.5, high effort) wrote the contract and the sensitive code; worker agents (Gemini Helium
Medium through `agy`) built modules in parallel, each in its own git worktree.

- **Contract first.** The lead wrote `CONTRACT.md`, `src/types.ts`, `src/catalog.ts` and `src/store/api.ts` before any
  worker started. Every brief says: code strictly against the contract and edit only your own files.
- **Waves.** Wave 1 (component kit, store + mock data, app shell) was reviewed and merged before wave 2 (one worker per
  screen) started, because a worktree starts from `main` as it is.
- **Lead-owned code.** The Rust scanner and dispatcher runner, the native bridge, `importProject`, the room logic and
  the seed loader were written by the lead, since they touch the file system, the CLI or core rules.
- **Review.** For each task the lead read the diff, reran `pnpm typecheck && pnpm test && pnpm build` in the worktree,
  merged, reran the checks on `main`, and took headless Chrome screenshots against the mockup.
- **Run folder.** `~/.agents/runs/20261220-ai-factory-ui/` holds `PLAN.md` (task table, decisions, log), the briefs in
  `tasks/` and results in `results/`.

| Task | What | Worker |
| --- | --- | --- |
| T1 | Component kit | agy gemini-helium-medium |
| T2 | Store, mock data, selectors | agy gemini-helium-medium |
| T3 | Shell: rail, routes, command palette, keys | agy gemini-helium-medium |
| T4–T8 | Home, New project, Project, Lead chat, Departments | agy gemini-helium-medium |
| T9 | Import screen and its entry points | agy gemini-helium-medium |
| T10 | Project folder card | agy gemini-helium-medium |
| T11 | Project room screen and its entry points | agy gemini-helium-medium |

Worker tokens for T1–T10: about 551k in and 119k out.

## What is implemented

Every screen in the user flow works and is clickable; the data is mock except imported projects, and agents do not act yet.

| Area | Status | Real or mock |
| --- | --- | --- |
| Phase 0 mockup (5 artboards on the design canvas) | Done, both comment threads closed | Design |
| App shell: rail, live clock, routes, `ctrl+p` palette, `n` key | Done | Real UI |
| Home: needs-you list, project cards sorted by state | Done | Mock data |
| New project: brief, done-when items, linked projects, suggested departments | Done | Keyword rules stand in for the dispatcher |
| Project page: progress, done-when, needs-you, data requests, folder card, steps and tasks | Done | Mock data (imported projects are real) |
| Lead chat | Done | Lead replies are a fixed mock line |
| Departments: org chart, shared context, agent settings with effort rules and role presets | Done | Settings save to the store only |
| Cross-project write rule (`addProjectContext`) | Done, tested | Store rule |
| Import from folders: picker, read-only Rust scan, AI dispatcher, review, Start | Done; checked on `iterator-project` + `Pictures/IteratorProject` | Real scan, real Claude call |
| Project room: direction v1…vN, affected-lead replies, proposals, Apply / Keep, history | Done, tested | Replies and proposals are mock text |
| Persistence | Done | localStorage in the app window |
| Web preview artifact with the imported iterator project | Done | Snapshot of the real scan and plan |
| Tauri build on Linux | `pnpm tauri dev` opens the app | Real |

Not checked yet: clicking through Import inside the real Tauri window (it was driven in a browser with the real scan
data), macOS and Windows builds.

## What is left

The next step is phase 2: make the agents real. Items marked (gap) are not in the original plan; they were added
because phase 2 needs them.

| Priority | Item | Why it matters | Phase |
| --- | --- | --- | --- |
| P1 next | Agent runtime: run leads and employees through `agent-run` / the CLIs, task status from real runs, live progress | Today nothing happens after Start | 2 |
| P1 next | (gap) Storage outside the web view: SQLite or JSON in the app data folder, written by Rust | Agents run outside the window and cannot write localStorage; also backups | 2 |
| P1 next | Real replies in Lead chat and the Project room; proposals written by the leads from the project context | Replies and proposals are fixed mock text today | 2 |
| P1 next | Write access to imported folders: one git worktree per task, the lead reviews the diff before merge | Agents cannot change code yet; the folders are read-only by design | 2 |
| P1 next | (gap) Permission model: what agents may do (push, deploy, network, delete) and when they must ask, shown as needs-you items | Phase 2 turns agents loose on real repos | 2 |
| P2 soon | (gap) Failure states: an agent fails, times out or is stopped; retry and cancel buttons | Real runs fail; the UI only knows waiting / working / needs you / done | 2 |
| P2 soon | (gap) Cost per project: tokens and money per project and per run (no per-agent budget, as agreed) | Real models cost money; the import call alone is about $0.03 | 2 |
| P2 soon | The receiving side of a data request: the other project's lead sees and answers it | Open item since the mockup | 2 |
| P2 soon | (gap) Re-scan an imported project when the folder or git history changes | The plan is a snapshot from import time | 2 |
| P2 soon | (gap) Project edits: rename, archive, delete, tick a done-when item by hand | Today a project can only be created | 2 |
| P2 soon | CI builds for Linux, macOS and Windows (tauri-action), app icon, code signing | Only Linux is built and run today | 1 wave 3 |
| P2 soon | (gap) Review away from the desk: a narrow layout, or a synced read-only view | The user reviews from a phone; the layout is desktop-first | 3 |
| P3 later | Attachments, "+ Link a project", "+ add note or file" | Buttons exist but do nothing | 2 |
| P3 later | Notifications when a project needs you | The user has to open the app to see it | 3 |
| P3 later | More departments, automatic routing, per-project limits | From the original plan | 3 |
| P3 later | (gap) End-to-end tests in the real window (tauri-driver or Playwright) and a script for the web preview build | Today the window is checked by hand and the preview is built by hand | 2 |

**Open questions**

- Which CLI runs each agent in phase 2: one CLI per provider (claude, agy, opencode) as `agent-run` does today?
- Where does a lead's review happen: in the Project page as a needs-you item, or silently unless it fails?
- Should the dispatcher's model and effort be a setting, or stay fixed at Claude Sonnet 5.5, medium?

## Run, test and continue

An agent that picks this up should read the handoff, then `CONTRACT.md`, then code against `src/types.ts` and
`src/store/api.ts`.

| Task | Command or place |
| --- | --- |
| Open the desktop app | `cd ~/Projects/ai-factory && pnpm tauri dev` |
| Open in a browser (no import) | `pnpm dev` → http://localhost:5173 |
| All checks | `pnpm typecheck && pnpm test && pnpm build` |
| Rust tests | `cd src-tauri && cargo test` |
| Scan a folder by hand | `AIF_SCAN=<folder> cargo test scan_print -- --ignored --nocapture` (in `src-tauri`) |
| Web preview build | `pnpm exec vite build --base ./ --outDir <dir>`, add `seed.json` beside it, update the artifact with mode replace |
| Handoff for a new session | `~/.agents/handoffs/ai-factory/AGENTS.md` (`/load-ai-factory`) |
| Multi-agent run log | `~/.agents/runs/20261220-ai-factory-ui/PLAN.md` |
| Mockup canvas | https://claude.ai/artifact/8beJYZp7WMif1uk5TsFmqy |
| Web preview | https://claude.ai/artifact/6EHfQoQBCjoRuggRc1otPg |

**Rules for anyone continuing**

- Keep the design rules and domain rules above; ask the user before changing one.
- Edit the lead-owned files (contract, types, catalog, store API, tokens, Rust) only as the lead, and update
  `CONTRACT.md` with the change.
- Never read `.env`, `~/.pgpass` or secrets folders; never pass secrets to workers.
- Do not push, deploy or share anything without the user's OK. The repo has no remote.
- Write shell heredocs that contain backticks as quoted heredocs (`<<'EOF'`); an unquoted one runs the backticks as commands.
