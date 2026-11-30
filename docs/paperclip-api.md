# Paperclip CLI/API notes (Task 2 spike)

Status: **from docs.paperclip.ing, 2026-11-26. Nothing here was run against a real Paperclip.** QuickClip's tests use fakes built from these notes; the wiki must say so until a real run is done.

Sources: docs.paperclip.ing/reference/cli/{installation,overview,authentication,agent,company}/, reference/adapters/overview/.

## Finding: drive the CLI, not raw HTTP
`paperclipai` is both the installer and a full client for the control plane. QuickClip therefore shells out to it (always with `--json`) instead of calling `/api/...` itself. This keeps auth, API-base resolution and payload validation in Paperclip's hands.

## Setup layer (no credential needed)
- Needs Node >= 24.11 (`node --version`). `npx` on older Node only warns; managed install refuses.
- `npx paperclipai@latest onboard --yes` writes config non-interactively with trusted-local loopback defaults and **starts immediately**; `--bind loopback|lan|tailnet`; `--no-install-service`; `--data-dir <path>` isolates all state away from `~/.paperclip`; `--config <path>`.
- Rerunning `onboard` on an existing install keeps config unchanged; `paperclipai configure` edits.
- `paperclipai run` = doctor (repair on by default) + start server. `--instance <id>`, `--data-dir`, `--no-repair`, `--force`. Refuses to start a second copy if the same instance runs as a service. Non-interactive `run` will not start onboarding.
- `paperclipai doctor`, `configure`, `db:backup`, `service ...`, `update`, `paperclipai uninstall` (removes only the managed CLI, leaves data).
- Server: `http://localhost:3100`; health check `GET /api/health`; embedded Postgres; state under `~/.paperclip` (config, db, logs, storage, secrets master key, `context.json`).

## Control plane (needs a credential)
- Instance mode `local_trusted` (what `onboard --yes` creates): loopback is an implicit board user; the CLI can create and approve its own auth challenge **with no browser** (`paperclipai auth login`). This is the headless path QuickClip uses. `authenticated` mode needs `auth bootstrap-ceo` or a browser claim: **out of scope for v0.1** (QuickClip stops and says so).
- API base resolution: `--api-base` > `PAPERCLIP_API_URL` > profile > local config port > `http://localhost:3100`.
- Shared flags: `--data-dir --api-base --api-key --context --profile --json`; company commands take `-C, --company-id`.
- `paperclipai auth whoami --json` confirms identity. Tokens are shown once; QuickClip never stores them.

## Commands QuickClip uses
| Purpose | Command |
|---|---|
| Create company | `paperclipai company create --payload-json '{"name":"Acme","issuePrefix":"ACME"}' --json` |
| List companies | `paperclipai company list --json` |
| Create agent now (board authority) | `paperclipai agent create -C <company> --payload-json '{"name":"Builder","adapterType":"codex_local",...}' --json` |
| Hire via approval | `paperclipai agent hire -C <company> --payload-json '{"name":"CTO","role":"cto","reason":"..."}' --json` |
| Approve pending agent | `paperclipai agent approve <agent-id>` |
| List / read agents | `paperclipai agent list -C <company> --json`, `agent get <id> --json` |
| Update / remove | `agent update <id> --payload-json ...`, `agent delete <id> --yes`, `agent terminate <id>` |
| Prove an agent runs | `paperclipai agent wake <id> -C <company> --reason "QuickClip check"` then `run list`/`run get` (see `reference/cli/run`) |
| Harness check | `paperclipai test-drive [--harness codex\|opencode] [--model ...]` (needs the harness API key in env) |
| Backup db | `paperclipai db:backup` |

`--runner auto|paperclip|legacy` is accepted by `agent create|hire`.

## Adapters (type keys)
claude_local, codex_local, gemini_local, cursor, opencode_local, pi_local, hermes_local, grok_local, kimi_local (selectable in web form); openclaw_gateway, process, http (API/CLI only). Common adapterConfig fields: `cwd` (absolute path), `env`, `model`. Per-adapter fields beyond these are read from each adapter's docs page at build time of the wizard; unknown fields are not guessed.

## Open (could not be confirmed from docs; handled by fakes and flagged)
1. Exact JSON shape returned by `company create --json` and `agent create --json` (assumed `{ "id": "..." }` at top level, **assumption**).
2. How a hire request is reported as pending (assumed `{ "status": "pending_approval" }` or an `approval` object; QuickClip treats any non-active status as pending).
3. `test-drive` exit codes and failure output.
4. Whether `agent wake` result alone proves an adapter works; QuickClip labels it "woke OK", never "fully tested".
5. Windows behaviour of `npx` under PowerShell and `%USERPROFILE%\.paperclip` paths.
Real-run verification of 1-5 needs the user's OK to download and run `paperclipai`; it is **not done**.

## Verified on a real Paperclip (2026-11-30, paperclipai 2026.1117.0, Windows 11)

Confirmed: `/api/health` returns JSON (`status`, `deploymentMode: local_trusted`); `auth whoami --json` works with no browser in local mode (`source: local_implicit`); `company create` and `agent create` return `id` at the top level; `agent list --json` returns an array with `name`, `adapterType`, `status`; `agent wake` exits 0 and prints the run record; `service` subcommands exist; `onboard --yes` writes `~/.paperclip/instances/default`.

Corrections found by the real run:
1. `onboard --yes` runs the server in the foreground and never exits. QuickClip starts it detached and returns once `/api/health` answers.
2. `service status` prints `{"supported": false}` on win32: no background service on Windows, so Advanced does not ask.
3. `db:backup` can fail with `ECONNREFUSED 127.0.0.1:54329` when the database actually listens on 54330 (config and reality disagree). Customise falls back to its own stop-copy-restart backup.

Still unconfirmed: how `agent hire` reports a pending approval, `test-drive` exit codes, authenticated mode, `--install-service` on Mac and Linux, and whether non-process agents (Claude Code, Codex...) do real work after a wake.

4. **Waking a Claude Code agent crashed the real server** (Windows 11, Node 24.22.1): `Error: read ENOTCONN` in `execFile` about 15-20 s after the wake, with the server started by QuickClip (either edition) or by hand. A `process` agent did not. So `agent wake` accepted does not prove a local agent ran.
