# AI Factory: build contract

Every worker codes strictly against this file, `src/types.ts`, `src/catalog.ts` and `src/store/api.ts`.
Do not edit those four files. Edit only the files your brief owns.

## What the app is
A desktop app (Tauri 2 + React 19 + TypeScript + Vite, state in zustand) where the user hands projects to an
"AI factory". Departments (Business, Marketing, Dev) each have one leader agent and some employee agents.
In the desktop app agents really work ("live"); in a plain browser and in the UI tests the store has mock data in
localStorage. `src/native/live.ts` decides which one it is.

The visual reference for every screen is `docs/mockup/*.dc.html`: plain HTML with inline styles. Port its look
to React. Ignore its `<x-dc>`, `<sc-for>`, `<sc-if>`, `{{ }}` and `DCLogic` template syntax, and ignore any absolutely
positioned `<svg … preserveAspectRatio="none">` (those are the user's pen notes, not UI).

## Design rules (from the user; do not break them)
1. Keep it simple: one screen answers one question. Hide detail behind a "Show tasks" toggle or another page.
2. Projects are the top level. No department "load" or agent statistics on Home.
3. No calendar or timeline layouts. A project's steps are a vertical list of department cards.
4. Titles are UPPERCASE in Doto (`var(--font-dot)`, weight 900).
5. Colours: green `var(--green)` = done, white `var(--fg)` = working, red `var(--red-text)` = needs you,
   dark `var(--s4)` = waiting. Only one accent: red. Use the CSS variables in `src/theme/tokens.css`, never new hex values.
6. Every progress number says what it measures ("PROJECT PROGRESS", "2 of 4 tasks done").
7. The brief is: what, goal, done-when as separate items (never one free-text box). No priority or deadline.
8. Chat with a lead is its own screen.
9. Buttons are real `<button>` elements (min height 36px, main actions 44px+), icons are inline SVG, never emoji.
   Icon-only buttons have `aria-label`.
10. Styling: inline `style={{…}}` objects or a CSS module next to the component. No CSS framework.

## Rules of the domain (enforced by the store)
- One agent belongs to one department and has one role. `departmentId` and `role` never change.
- Work goes between departments without user approval, but the sending department's lead reviews it first
  (UI text says "reviewed by <lead>").
- Cross-project data: an agent may ask another project for data (`DataRequest`). That project's lead decides what to
  share. Shared data is read-only. Only agents of a project (agent.departmentId is in project.steps) may write that
  project's context.
- Effort must be one of `EFFORTS[provider]`, or `null` when that list is empty.

## Files and owners
| Path | Owner |
|---|---|
| `CONTRACT.md`, `src/types.ts`, `src/catalog.ts`, `src/store/api.ts`, `src/theme/tokens.css`, `src/main.tsx`, `src-tauri/**` | lead |
| `src/components/**` | T1 component kit |
| `src/store/store.ts`, `src/store/mock.ts`, `src/store/selectors.ts`, `src/store/*.test.ts` | T2 store |
| `src/App.tsx`, `src/shell/**` | T3 shell |
| `src/screens/Home.tsx` (+ `Home.test.tsx`) | T4 |
| `src/screens/NewProject.tsx` (+ test) | T5 |
| `src/screens/Project.tsx` (+ test) | T6 |
| `src/screens/LeadChat.tsx` (+ test) | T7 |
| `src/screens/Departments.tsx` (+ test) | T8 |
| `src/native/**`, `src-tauri/src/import.rs`, `importProject` in store.ts | lead |
| `src/screens/ImportProject.tsx` (+ test), the `import` case in `src/App.tsx`, the import command in `CommandPalette.tsx`, the import link in `NewProject.tsx` | T9 |
| the "PROJECT FOLDER" card in `src/screens/Project.tsx` (+ test) | T10 |
| `src/store/room.ts`, room actions in store.ts, `roomOf`/`openProposal` selectors | lead |
| `src/screens/ProjectRoom.tsx` (+ test), the `room` case in App.tsx, the room button on Project.tsx, the direction pill on Home.tsx | T11 |

## Store (`src/store/store.ts`)
```ts
export const useFactory: UseBoundStore<StoreApi<FactoryState>>; // zustand create<FactoryState>()(persist(...))
export const MOCK_DATA: FactoryData;                              // re-exported from mock.ts
```
- Persist key `ai-factory-v1` (localStorage). Persist data and route, not functions.
- Use it in components as `const projects = useFactory((s) => s.projects)` and `useFactory((s) => s.navigate)`.
- Ids for new things: `${prefix}-${Date.now().toString(36)}-${counter}`.

## Selectors (`src/store/selectors.ts`)
Pure functions over `FactoryData` (no hooks):
```ts
projectProgress(d: FactoryData, projectId: string): Progress      // over all tasks of the project; pct = round(done/total*100), 0 when no tasks
departmentProgress(d, projectId, departmentId): Progress
stepState(d, projectId, departmentId): 'done' | 'working' | 'needs_you' | 'waiting'
   // needs_you if any task needs_you; else done if all done (and >0); else working if any working or done; else waiting
projectState(d, projectId): ProjectState
   // needs_you if any NeedsYou item or task needs_you; done if all tasks done and every doneWhen item done;
   // review if all tasks done but a doneWhen item is open; planning if no task is working or done; else working
projectHeadline(d, projectId): string
   // one plain sentence: summaries of the working steps, plus "<Dept> is waiting for you." when needed
leadOf(d, departmentId): Agent
projectLeads(d, projectId): Agent[]   // the lead of each step, in step order
chatOf(d, projectId, departmentId): LeadChat   // an empty chat when none exists
dataRequestsFor(d, projectId): DataRequest[]   // requests made by this project's agents
```

## Mock data (`src/store/mock.ts`)
Port the names and texts from the mockup:
- Departments `business` (BUSINESS/BIZ), `marketing` (MARKETING/MKT), `dev` (DEV).
- Agents: business: `biz-lead` (claude-opus-5-5, high), `analyst` (claude-sonnet-5-5, medium), `writer` (gemini-4-neon, low);
  marketing: `mkt-lead` (claude-sonnet-5-5, high), `copy` (gemini-4-neon, medium), `ads` (claude-haiku-5-5, medium, blocked), `social` (deepseek-v4.1-flash, null, idle);
  dev: `dev-lead` (claude-opus-5-5, xhigh), `frontend` (claude-sonnet-5-5, medium), `backend` (claude-haiku-5-5, low), `tester` (deepseek-v4.1-flash, null), `docs` (gemini-4-hydrogen, low, idle).
- Projects: `papertrade-v2` "PaperTrade v2 launch" (business → dev → marketing, 10 tasks: 4 done, 3 working, 1 needs_you, 2 waiting; doneWhen 3 items, first done),
  `turbo-tails` "turbo-tails trailer" (dev → marketing, all tasks done, doneWhen has 1 open item "You approve the store page" → state review),
  `freelance-pricing` "Freelance pricing plan" (business only, planning),
  `papertrade-v1` "PaperTrade v1" (all done, context has 'analytics/events.md' and 'brand/logo.svg').
- NeedsYou: papertrade-v2 / marketing / ads: "I need your logo and brand colours to make the ads." (upload).
  turbo-tails / marketing / mkt-lead: "The store page is finished and waits for your review." (review).
- Chats and data requests as in `docs/mockup/LeadChat.dc.html` and `Tracker.dc.html`.

## Components (`src/components/`, export all from `src/components/index.ts`)
```ts
DotBar(props: { progress: Progress; dots?: number /*30*/; size?: number /*6*/ })
  // row of dots: done green, working fg, needsYou red, rest s4. role="img", aria-label "4 of 10 tasks done"
RobotAvatar(props: { size?: number /*44*/; mood: 'working' | 'done' | 'idle' | 'blocked'; leader?: boolean;
  badge?: 'done' | 'working' | 'needs_you' | null; title?: string })
  // the robot from the mockup: antenna tip red when leader, eyes: working round fg, done squint green,
  // idle flat grey, blocked round red. Badge = small circle bottom-right with ✓ / ● / ! (green / fg / red).
  // aria-hidden unless title is given (then role="img" aria-label={title})
Button(props: ButtonHTMLAttributes & { variant?: 'primary' | 'outline' | 'dashed' | 'ghost'; size?: 'md' | 'sm' })
  // pill. primary: fg background, black text, bold. outline: s4 border. dashed: dashed mute border. md 44px, sm 36px
Card(props: { tone?: 'default' | 'alert'; padding?: number | string; style?; children })
  // s1 background, radius --r-card-lg. alert: red-bg background + red border
Label(props: { children; as?: 'span' | 'h2' | 'h3'; style? })      // mono 12px uppercase grey, letter-spacing .16em
DotTitle(props: { children; size?: number /*52*/; as?: 'h1' | 'h2'; muted?: boolean })  // Doto 900 uppercase
StatusIcon(props: { status: TaskStatus })   // ✓ green / ● fg / ! red / ○ grey, aria-hidden
StatusText(props: { status: TaskStatus | 'done' })  // DONE / WORKING / NEEDS YOU / WAITING, mono 12px, coloured
PromptBox(props: { children; footer?: ReactNode })   // s2 background, 3px red left border, OpenCode look
KeyHint(props: { keys: string; label: string })      // "<white>ctrl+p</white> <grey>commands</grey>"
```

## Shell (`src/App.tsx`, `src/shell/`)
- `App` = full-height flex row on `.dots` background with 16px padding: `Rail` (72px pill column) + `<main>` that renders
  the screen for `route.name`: home → `screens/Home`, new → `screens/NewProject`, project → `screens/Project`,
  chat → `screens/LeadChat`, departments → `screens/Departments`. Each screen is a default export with no props
  that reads the route and data from the store. `<main>` scrolls; the rail does not.
- Rail: logo (dotted circle), buttons Home / New project / Departments (active = fg background, black icon),
  spacer, live clock in Doto (HH over MM) and the day ("SAT 19").
- Keys: `ctrl+p` (also `cmd+p`) opens `CommandPalette`; `n` opens New project when focus is not in an input/textarea;
  `Escape` closes the palette.
- `CommandPalette`: modal over a dimmed page, OpenCode style: search input, list of commands (Go home, New project,
  Departments, "Open <project name>" for each project), arrow keys move, Enter runs, click runs.

## Screens (wave 2)
Each screen file is a default export, reads the store, and ports its mockup:
- Home ← `docs/mockup/Main.dc.html`; NewProject ← `Assign.dc.html`; Project ← `Tracker.dc.html`;
  LeadChat ← `LeadChat.dc.html`; Departments ← `Department.dc.html`.
- Screens navigate only with `navigate(route)`. Content max width ~880–1120px, centred, wraps on narrow windows.

## Import from local folders (phase 1b)
- Route `{ name: 'import' }`. The user picks a main (code) folder and optional asset folders.
- `src/native/import.ts` (lead) talks to Rust: `canImport()`, `pickFolder()`, `scanFolder(path)`, `runDispatcher(scans, departments, agents)`,
  `resolvePlanFile(scans, planPath)`, `DISPATCHER`. Screens never call `invoke` directly. In tests, mock this module with `vi.mock`.
- The scan only reads; it skips secret files (.env, keys, credentials, secrets folders), node_modules and build output.
  The dispatcher is `claude -p` with no tools: it only sees the scan text. Imported projects are read-only (`source.readOnly`).
- After review, the screen calls `importProject(input)` (see store/api.ts) and navigates to the new project.

## Project room (phase 1c)
- Route `{ name: 'room', projectId }`. One room per project: the user and the lead of every step talk about the
  project's direction (goal + done-when). It answers: "where is this project heading?" (Lead chat stays for one department's work.)
- Only affected leads reply (store decides). The leads post a `DirectionProposal`; nothing changes until the user
  presses Apply (`applyProposal`) or closes it with Keep (`keepDirection`). Every applied version stays in `room.history`.
- Read with `roomOf(d, projectId)` and `openProposal(d, projectId)`; write with `sendRoom`, `applyProposal`, `keepDirection`.

## Real work (phase 2, v0.1)
Data flow: UI → store action (only changes data) → `src/engine` sees the change → Rust runs an agent → engine writes the result.
| File | What |
|---|---|
| `src/engine/engine.ts` | `nextAction`, one job per project, two at a time; facts, plan, tasks, content, chat, room |
| `src/engine/prompts.ts` | every prompt and JSON schema (pure functions) |
| `src/engine/guard.ts` | numbers and links that are not in the source or the facts |
| `src/engine/article.ts`, `publish.ts`, `context.ts` | site article format; what an approval does; `<data>/context/*.md` |
| `src/store/work.ts` | pure data changes; `chain()` runs several in one update |
| `src/store/storage.ts` | save to disk, never before a successful load |
| `src-tauri/src/{store,work,publish,import}.rs` | atomic state file + backups; processes; the only write into a user folder; scanner |

Rules (do not break them):
1. Agents get `agent-run`'s `read` profile. Never `edit` without a worktree, a lead review and the user's OK.
2. Nothing leaves the factory without a click by the user: `publishToSite` and "Approve and copy" are only called from `Draft.tsx`.
3. `publish.rs` adds new files under `articles/`, commits exactly those, never overwrites and never pushes.
4. Only facts with `use: true` go into a prompt. Drafts wait until the facts are approved.
5. A failed task stops its project, so a broken CLI or an empty quota does not burn through the queue.
6. After a restart nothing runs until the user presses Start work.
7. Every try has a new work id, so old files are never read as new results.

## Checks every task must pass
`pnpm typecheck && pnpm test && pnpm build` in the repo root.
