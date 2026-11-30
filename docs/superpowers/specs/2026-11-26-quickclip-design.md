# QuickClip: a setup wizard for Paperclip (design)

Working name: **QuickClip** (my call; rename freely). Date: 2026-11-26.
Sibling of QuickClaw (github.com/MichaelCodeToLimit/QuickClaw). Separate repo, same layout.

## Intent and why
Michael wants "the same thing as QuickClaw, but for Paperclip": a guided text wizard that gets a non-technical user from nothing to a running, *verified* Paperclip with a first agent working, with backups and a clean uninstall. QuickClaw's promise was "a model is only saved if proven to answer". QuickClip's equivalent promise: **nothing is reported as set up unless it was proven to work** (server answers, harness answers).

## What Paperclip is (researched 2026-11-26, from its README)
- `paperclipai` on npm; a Node.js server + React UI that orchestrates teams of AI agents. Needs **Node.js 24.11+**.
- Install/onboard: `npx paperclipai@latest onboard --yes` (`--bind lan|tailnet` for remote access). Re-running keeps existing config; `paperclipai configure` edits settings. `paperclipai run` starts it; UI+API on `http://localhost:3100`; embedded Postgres, no setup.
- `paperclipai test-drive [--harness codex|opencode] [--model ...]` proves a harness works; needs the harness API key in env (ANTHROPIC_API_KEY, OPENAI_API_KEY, OPENROUTER_API_KEY).
- State lives in `~/.paperclip/` (context.json, instances/default/{config.json,db,data/storage,secrets/master.key,logs}).
- Known failure: `E404` when a private npm registry in `~/.npmrc` shadows public npm; fix `--registry https://registry.npmjs.org`.

## Revision 2 (Michael's feedback, 2026-11-26)
Paperclip's browser setup is hard to get through. QuickClip must replace it: **every question is asked in the terminal**, and the wizard then creates the company and hires the agents itself through Paperclip's HTTP API (`/api/companies/...`, `/api/companies/{id}/agent-hires`). The user never has to open the web setup. Agents are not limited to Claude/OpenAI: all of Paperclip's adapters are offered.

Agent types offered (adapter type key in brackets): Claude Code [claude_local], Codex [codex_local], Gemini CLI [gemini_local], Cursor [cursor], OpenCode [opencode_local], Pi [pi_local], Hermes [hermes_local], Grok [grok_local], Kimi Code [kimi_local], OpenClaw Gateway [openclaw_gateway], custom command [process], HTTP webhook [http]. The last three are not selectable in Paperclip's own web form (API/import only), so the terminal wizard can do more than the browser can. Each type is checked before it is offered (CLI on PATH, key/env present, and Paperclip's own environment test where the API exposes it).

Scope chosen: **full setup** (install, start, create company, hire agents, prove each agent works). Project: folder `quickclip` plus a GitHub repo (my call: private, `MichaelCodeToLimit/QuickClip`; I ask before creating or pushing, and before ever making it public). Site, wiki, release workflow: copied and reworded, not deployed or published.

## Goals
- Same shape as QuickClaw: **Simple** (short, chooses for you) and **Advanced** (every option); a **Customise** tool; an **Uninstall** tool; backup before any change.
- Node and PowerShell versions, with the same fake-CLI test approach, launchers per OS, site, wiki, release zips.
- Verify, never assume: Node version, npm registry reachability, harness installed/keyed, server answers on its port, test-drive passes.

## Non-goals
- Not a replacement for Paperclip; drives `paperclipai` (via npx) and never edits Paperclip's files without a backup.
- Never reads, stores or forwards API keys; keys are only passed through the user's own environment to `test-drive`.
- No chat-app channels or Gateway (they do not exist in Paperclip). No Docker/production-Postgres deploy in v0.1.

## Anti-goals
- Reporting success when the server or harness was not actually tested.
- Overwriting or deleting `~/.paperclip/` (which holds the database and master key) without a backup and an explicit confirm.

## Approaches
1. **Fork and swap (chosen by Michael):** copy QuickClaw's layout; keep preflight, backup, uninstall, launchers, UI helpers, tests scaffolding, site/wiki skeleton; rewrite flows around Paperclip. Node and PowerShell twins.
2. Node only: half the work. Declined.
3. Literal rename: ships steps that do not exist in Paperclip. Dropped.

## Design

### Commands (names mirror QuickClaw)
`quickclip setup | customize | uninstall`; launchers `clip-setup`, `clip-customize`, `clip-uninstall` (.bat/.command/.ps1).

### Simple setup (about 6 screens)
1. **Preflight**: Node >= 24.11 (explain how to upgrade if not), npm registry check (detect the E404 private-registry case and offer the `--registry` fix), enough disk/memory.
2. **Company**: name and one-line goal for the company (asked in the terminal).
3. **Agents**: pick one or more agent types from the list above (detected ones first, others shown as "not installed" with how to get them). Name and role per agent (defaults offered, e.g. CEO first). Required keys are checked in the environment; the wizard never asks for or stores a key (secret values go into Paperclip's own secret store only if the user chooses to paste one, never into QuickClip files).
4. **Install and start**: back up `~/.paperclip` if present, run `onboard --yes` (local bind only), start the server.
5. **Create**: through the API create the company and hire each agent (including approval handling if Paperclip puts the hire in a governance queue).
6. **Prove it**: confirm `http://localhost:3100` answers, run each agent's environment test (and `test-drive` for supported harnesses); show per-agent "tested OK" or the plain reason. Nothing is reported as ready unless it passed.

### Advanced setup
Simple plus: bind mode (local / lan / tailnet, with a plain warning that lan/tailnet expose the server), port, pinned version vs latest vs canary, instance name, own Postgres vs embedded (v0.1: embedded only, shown but fixed), autostart (Task Scheduler / launchd / systemd user), model per harness.

### Customise
Add, change or remove agents (any type, including custom command and HTTP) through the API, and edit company settings, all in the terminal. Finds the existing instance, backs up `~/.paperclip/instances/<name>` (includes master.key, flagged as sensitive), then drives `paperclipai configure`; includes "re-run test-drive".

### Uninstall
Stops the server, offers: remove service/autostart only, or reset instance. Instance removal needs a backup first and a typed confirmation because it deletes the database and master key. Reports exactly what was removed.

### Testing
Fake `paperclipai` and fake harness CLIs (as QuickClaw's `fakes/`), Node tests and Pester tests mirroring QuickClaw's. Real-behaviour claims are labelled "seen working" vs "fake-tested only" in the wiki (QuickClaw's "What Is Verified" convention).

## Left to the builder (verify against current Paperclip docs, do not assume)
- The API: auth for a local instance (how a script gets a token without the web setup), company-create and agent-hire request shapes, per-adapter `adapterConfig` fields, and whether an environment-test endpoint exists. If the API cannot be driven without a browser step, say so and report back rather than faking it.
- Exact `paperclipai` flags for non-interactive onboard, start/stop, and service management (docs.paperclip.ing/reference/cli/*).
- How to detect a running instance (port/health endpoint) and to stop it cleanly.
- test-drive exit codes and what failure output looks like.
- Windows specifics (npx on PowerShell, paths under `%USERPROFILE%\.paperclip`).

## Settled calls (mine, not Michael's)
- Name QuickClip; sibling repo `quickclip`, new git history, MIT.
- v0.1 scope: local setup only, embedded Postgres only, English only.
- Site, wiki and release workflow are copied and reworded but not deployed or published until Michael says so.
- Nothing is pushed or made public by me.
