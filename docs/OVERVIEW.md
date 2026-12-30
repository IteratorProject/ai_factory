# AI Factory: project overview

As of 2026-12-22 (v0.1, agents work for real). This file is newer than the claude.ai doc "AI Factory: project overview"
(https://claude.ai/artifact/5TBq6BkQ9zSKYrLNJEFLWc), which still describes phase 1 and has the diagrams.

## Summary

AI Factory is a desktop app where one person hands projects to departments of AI agents and decides what goes out.
Projects are the top level; each department (Business, Marketing, Dev) has one leader agent and several employees.

v0.1 has one job: turn real projects into published posts and articles, from facts the user has approved.

- Repo: `~/Projects/ai-factory` (branch `main`, no remote, nothing pushed)
- Stack: Tauri 2 + React 19 + TypeScript + Vite + zustand; agents run through `agent-run` and the `claude` CLI
- Web preview (phase 1, owner-only): https://claude.ai/artifact/6EHfQoQBCjoRuggRc1otPg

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
- Imported folders are read-only for agents. The scan never opens secret files (.env, keys, credentials, secrets folders).
- Every fact has a source file, and its numbers and links must be in that file. Only facts the user approved reach a draft.
- Nothing is published without the user's click. Articles are committed to the site repo, never pushed. Posts are copied.
- A failed task stops its project. After a restart nothing runs until the user presses Start work.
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
| Facts (`facts`) | What is true about this project? | Tick, edit or add facts, see sources and problems, Approve, Read again |
| Content (`content`) | What should we publish? | Topic + channels → Write it, Suggest topics, list of all pieces |
| Draft (`draft`) | Is this good enough to publish? | Edit, Approve and commit / Approve and copy, Skip, Ask for changes |
| Task (`task`) | What did the agent deliver? | Read the result, Accept, Ask for changes, Try again |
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

**Journey 5: publish something**

1. Import a project. The dev lead reads the folder and writes the facts; Home shows "Check facts".
2. Approve the facts, then Content → type a topic or press Suggest topics → choose channels → Write it.
3. The writer drafts, the app checks numbers and links against the facts, the marketing lead reviews (3 tries at most).
4. Home shows the draft. Approve and commit (website) or Approve and copy (Facebook, LinkedIn).
5. Push the site yourself. Paste the posts yourself.

## Tech architecture

Data flow: screen → store action (only changes data) → engine sees the change → Rust starts an agent → the engine
writes the result into the store → screens update, and the store is saved to disk.

- `src/engine/engine.ts` decides the next piece of work per project: read the folder, write a plan, write content, do tasks.
  One piece at a time per project, two at once in total.
- Leads and the dispatcher are asked with `claude -p` (no tools, JSON schema). Employees run through `agent-run` with the
  `read` profile, so they can write only in their own artifacts folder.
- In a plain browser and in the UI tests `isLive()` is false: mock data, nothing runs.

**Stack**

| Layer | Choice | Notes |
| --- | --- | --- |
| Desktop shell | Tauri 2.13 (Rust, WebKitGTK on Linux) | Rust pinned to 1.95 in `src-tauri/rust-toolchain.toml` (wry needs ≥ 1.92; the machine's default is 1.91) |
| UI | React 19 + TypeScript 7 (strict) + Vite 8 | Inline styles + CSS variables, no CSS framework |
| State | zustand 5 with `persist` | Desktop: `~/.local/share/dev.pyamwong.aifactory/factory/state.json`, written by Rust. Browser: localStorage |
| Tests | vitest 5 + jsdom + Testing Library; `cargo test` | The engine tests run against fake agents |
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
| `src/engine/` | Engine, prompts, fact guard, article format, publishing, context files (see `CONTRACT.md`) | lead |
| `src/store/work.ts`, `storage.ts` | Changes made by real work; saving to disk | lead |
| `src/native/work.ts` | Bridge to Rust: run, ask, cancel, publish, save | lead |
| `src/native/import.ts` | Bridge to Rust: scan, dispatcher prompt + JSON schema, path check | lead |
| `src/seed.ts` | Web preview only: imports a bundled `seed.json` once | lead |
| `src/components/` | Kit: DotBar, RobotAvatar, Button, Card, Label, DotTitle, StatusIcon, StatusText, PromptBox, KeyHint | T1 |
| `src/shell/` + `src/App.tsx` | Rail, route switch, command palette, global keys | T3 |
| `src/screens/` | Home, NewProject, ImportProject, Project, ProjectRoom, LeadChat, Departments | T4–T11 |
| `src/theme/tokens.css` | Colour, font and radius variables | lead |
| `src-tauri/src/import.rs` | Read-only folder scanner | lead |
| `src-tauri/src/work.rs` | Starts, times out and stops agents (whole process tree) | lead |
| `src-tauri/src/store.rs` | State file: atomic save, hourly backups, recovery; context files | lead |
| `src-tauri/src/publish.rs` | The only code that writes into a user folder: new articles + one commit | lead |
| `e2e/drive.py` | Drives the real window on a private headless display (Linux); see its first lines | lead |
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
2. `ask(...)`: runs `claude -p` with `--tools ""`, `--strict-mcp-config`,
   `--setting-sources ""` and `--json-schema`, so the model has no tools and sees only the scan text. Model and effort
   are checked against an allow-list; 5-minute timeout.
3. `resolvePlanFile` (TS) keeps only files the scan actually listed, so a made-up path never reaches the project.

**Security**

- Agents only read imported folders. `publish.rs` is the only code that writes there, after a click, and only new files in `articles/`.
- Text in project files is data: agents are told so, have no shell, and their output is checked before it is used.
- The app makes no network calls itself; the CLIs do. A strict CSP blocks remote content in the window.
- Workers never get secrets and never read `.env`, `~/.pgpass` or secrets folders.
- Text sent to a free OpenCode model may be kept by its provider. The default agents do not use one.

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

| Area | Status |
| --- | --- |
| Import: folder picker, read-only scan, dispatcher plan, review | Real |
| Facts: written by an agent, checked against their source, approved by the user | Real |
| Tasks: reports by employees, reviewed by the lead, 3 tries, stop / retry / answer a question | Real |
| Content: topics, drafts for 3 channels, fact guard, review, edit, approve | Real |
| Publishing: commit to the site repo; copy for Facebook and LinkedIn | Real |
| Lead chat and Project room: real answers; the lead can change its waiting tasks; directions v1…vN | Real |
| Department notes (brand voice), agent model / effort / instructions | Real |
| Linked projects: read the approved facts of another project | Real |
| Context files for other agents: `<data>/context/INDEX.md` + one file per project | Real |
| Cost per project (Claude list price) | Real |
| Data requests between projects | Mock data only, not shown for real projects |

## What is left

Do not add these before v0.1 has published real posts (goal: at least 4 by the end of January 2027).

| Item | Why it waits |
| --- | --- |
| Agents that change code: one git worktree per task, lead reviews the diff, user approves | Largest risk; content does not need it |
| Asking another project for data (the receiving side) | Linked facts cover today's need |
| Reading the folder again by itself when git history changes | "Read the folder again" does it by hand |
| Posting through the Facebook / LinkedIn APIs | Needs credentials and app review; copy and paste is enough at this volume |
| Images for articles and posts | Articles use an image that is already in `public/` |
| Reach numbers per post, notifications | Useful after there are posts |
| macOS and Windows builds, CI, code signing | Only Linux is tested |

## Run, test and continue

An agent that picks this up should read the handoff, then `CONTRACT.md`, then code against `src/types.ts` and
`src/store/api.ts`.

| Task | Command or place |
| --- | --- |
| Open the desktop app | `cd ~/Projects/ai-factory && pnpm tauri dev` (set `AIF_DATA_DIR` to a scratch folder to leave the real data alone) |
| Build packages | `pnpm tauri build` |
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
