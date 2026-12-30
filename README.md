# AI Factory

A desktop app where one person hands projects to departments of AI agents, and decides what goes out.

You import a project folder. An agent reads it and writes down what is true about it, with a source for every fact.
After you approve the facts, agents write reports, posts and articles from them, a lead agent reviews the work, and you
approve what is published. Articles are committed to your website's repo; Facebook and LinkedIn posts are copied for you
to post.

## What it does

- **Projects from folders or a brief.** A dispatcher writes the goal, the done-when list and the first tasks.
- **Facts with sources.** Every number and link is checked against the file it came from. A fact that fails is not used.
- **Drafts for three channels.** Facebook (Thai), LinkedIn (English), website article (Thai and English). A number or
  link that is not in the facts sends the draft back before you see it.
- **Leads that answer.** Chat with a department's lead to change its tasks, or talk to all leads about the direction.
- **Shared context.** Approved facts of one project can be read by another. Everything the factory knows is also written
  as markdown to `<data folder>/context/`, so other agents can read it.

## What agents may not do

- They only read your folders. They cannot change code, run commands in your project, deploy, push or post.
- Secret files (`.env`, keys, credentials, `secrets/`) are never scanned.
- The only thing the app writes into your folder is an article you approved: new files in `articles/`, one commit with
  exactly those files, never a push.

## Needs

- Linux (built and tested on Fedora 44). macOS and Windows are not tested.
- [Claude Code](https://claude.com/claude-code) (`claude`), signed in.
- `agent-run` in `~/.local/bin`, which starts the agents. Gemini agents also need `agy`, OpenCode agents need `opencode`.
- `git`, `pgrep`.

The app says so on its first page when something is missing.

## Run

```sh
pnpm install
pnpm tauri dev                  # development
pnpm tauri build                # packages in src-tauri/target/release/bundle
```

Checks: `pnpm typecheck && pnpm test` and `cd src-tauri && cargo test`.

## Where your data is

`~/.local/share/dev.pyamwong.aifactory/factory/`: `state.json` (everything), `backups/` (one per hour of use, the last 24)
and `context/`. Agent logs are in `~/.agents/runs/aif-*`. Set `AIF_DATA_DIR` to use another folder.

## How it is built

Tauri 2 (Rust), React 19, TypeScript, zustand. See `docs/OVERVIEW.md` and `CONTRACT.md`.
