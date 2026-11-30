# QuickClip Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A terminal wizard (Node + PowerShell) that installs Paperclip, then creates the company and hires agents of any Paperclip adapter type through Paperclip's API, proving each works before reporting success.

**Architecture:** A fork of QuickClaw's layout (the QuickClaw repo, read-only reference). `ui.mjs` / `conf.mjs` / process helpers are copied and renamed; `oc.mjs` becomes `pc.mjs` (drives `npx paperclipai` and Paperclip's HTTP API on `127.0.0.1:3100`); `models.mjs` becomes `adapters.mjs` (the 12 agent types). Flows: simple, advanced, customize, uninstall. Fake `paperclipai` server and fake harness CLIs make everything testable offline.

**Tech Stack:** Node >= 24.11 (Paperclip's own floor), zero npm dependencies, `node --test`; PowerShell 5.1 and 7 with Pester (as QuickClaw).

**Spec:** `docs/superpowers/specs/2026-11-26-quickclip-design.md`

## Global Constraints
- Node.js 24.11+ required (checked in preflight); wizard itself has no npm dependencies.
- Paperclip commands: `npx paperclipai@latest onboard --yes`, `paperclipai configure`, `paperclipai run`, `paperclipai test-drive [--harness codex|opencode] [--model ...]`; server `http://localhost:3100`; state `~/.paperclip/instances/default/` (`config.json`, `db`, `secrets/master.key`).
- Adapter type keys: claude_local, codex_local, gemini_local, cursor, opencode_local, pi_local, hermes_local, grok_local, kimi_local, openclaw_gateway, process, http.
- Never read, store or forward API keys; never put a secret in QuickClip files, logs or argv shown on screen.
- Back up `~/.paperclip/instances/<name>` before any change; instance removal needs backup plus a typed confirmation.
- Nothing is reported ready unless it passed a real check. Local bind only in v0.1; embedded Postgres only; English only.
- Nothing is pushed or published without the user's explicit yes. Repo remote: `https://github.com/MichaelCodeToLimit/QuickClip` (exists, empty).
- Env test hooks (same convention as QuickClaw): `CLIP_TEST=1`, `CLIP_HOME`, `CLIP_BACKUP_ROOT`, `CLIP_PORT`, `STUB_LOG`.

## Review Focus
- Port 3100 already in use by something that is not Paperclip: wizard must say so and not report success.
- `~/.paperclip` exists with data: backup first, never overwrite; `onboard` rerun keeps config.
- Private-registry `E404` on `npx`: detect and offer `--registry https://registry.npmjs.org`.
- `process`/`http` agent input with shell metacharacters or non-http URLs: rejected with a plain reason (reuse `isSafeArg`).
- Ctrl+C mid-create: instance backup restored, no half-hired agents left unreported.
- Hire request returns "pending approval" (governance queue): shown as pending, not as tested OK.

---

### Task 1: Scaffold the repo
**Files:** Create `.gitignore`, `.gitattributes`, `LICENSE` (MIT, copied), `node/package.json` (name `quickclip`, bin `quickclip`, engines node `>=24.11`), `node/src/ui.mjs`, `node/src/conf.mjs` (copied from QuickClaw; env prefix `CLAW_` -> `CLIP_`, banner word `QUICKCLIP` with an added `P` glyph in `FONT`), `node/test/helpers.mjs` (copied; `runCli` runs `bin/quickclip.mjs`; `setupEnv` sets `CLIP_*`, `~/.paperclip` under the temp home).
**Interfaces:** Produces `ui.mjs` exports identical to QuickClaw's (`say, out, getText, menu, text, yesNo, banner, needTty, isPlain, useLines, clawRoot->clipRoot, userHome`) and `conf.mjs` (`setConf, getConf, agentConfPath`).
- [ ] **Step 1:** Test `ui.test.mjs::banner is skipped in plain mode and getText returns English` and `conf.test.mjs::setConf round-trips a value` (port QuickClaw's equivalents). Run: `node --test node/test` -> FAIL (files missing).
- [ ] **Step 2:** Copy and rename as above. Run tests -> PASS.
- [ ] **Step 3:** `git init -b main`, `git remote add origin https://github.com/MichaelCodeToLimit/QuickClip`; commit locally. Do **not** push.

### Task 2: Paperclip API spike (gates Tasks 4, 6-9)
**Files:** Create `docs/paperclip-api.md`.
**Produces:** Recorded, verified facts the later tasks code against: (a) how a script authenticates to a local instance without the web setup; (b) company-create and agent-hire request/response shapes; (c) whether an adapter environment-test endpoint exists; (d) how to detect/stop a running instance; (e) `test-drive` exit codes; (f) Windows `npx` behaviour.
- [ ] **Step 1:** Read docs.paperclip.ing CLI + API pages and the `paperclip-create-agent` skill; write findings with source links.
- [ ] **Step 2:** **Ask the user before running** a real `npx paperclipai@latest onboard --yes` (downloads and creates `~/.paperclip`). If yes, run it in a scratch `HOME`, hit the endpoints, record real responses. If no, mark every fact "from docs, not run".
- [ ] **Step 3:** If scripted auth/company-create is impossible without a browser, **stop and report to the user** instead of proceeding to Task 6.

### Task 3: Fakes
**Files:** Create `fakes/paperclipai(.cmd)`, `fakes/fake-paperclip.mjs` (starts an HTTP server on `CLIP_PORT` implementing exactly the endpoints recorded in Task 2; logs every call to `STUB_LOG`; env switches `STUB_FAIL_ONBOARD`, `STUB_E404`, `STUB_PENDING_APPROVAL`, `STUB_AGENT_ENV_FAIL`), `fakes/claude`, `codex`, `gemini`, `opencode` (+ `.cmd`) minimal CLIs that exit 0 and log.
- [ ] **Step 1:** Test `fakes.test.mjs::fake paperclip answers GET / and logs a hire` -> FAIL. **Step 2:** implement. **Step 3:** PASS; commit.

### Task 4: `pc.mjs` (Paperclip driver)
**Files:** Create `node/src/pc.mjs`; Test `node/test/pc.test.mjs`.
**Interfaces:** Produces (all async unless noted): `findExe(name) -> string|null`, `isSafeArg(a) -> boolean`, `runCapture(cmd,args,timeoutSec) -> {code,out,timedOut}`, `runInherit(cmd,args) -> boolean`, `abortCurrent()` (copied unchanged from `oc.mjs`); `port() -> number` (`CLIP_PORT||3100`); `serverUp() -> boolean`; `isPaperclip() -> boolean` (port answers AND looks like Paperclip per Task 2); `onboard({registry?}) -> boolean`; `startServer() -> boolean`; `stopServer() -> boolean` (only stops a process whose command line contains `paperclip`, as QuickClaw does); `api(method,path,body) -> {status,json}`; `createCompany({name,goal}) -> {id}`; `hireAgent(companyId,{name,role,adapterType,adapterConfig,instructions}) -> {id,pending:boolean}`; `testAgent(companyId,agentId) -> {ok,reason}`; `instanceDir() -> string`; `backupInstance() -> dir`; `restoreInstance(dir)`.
- [ ] Per function: failing test against the fake (names: `serverUp false when nothing listens`, `isPaperclip false for a foreign server on the port`, `onboard retries with public registry on E404`, `hireAgent reports pending`, `backupInstance copies config and master.key then restoreInstance restores`), run -> FAIL, implement (reuse QuickClaw `oc.mjs` bodies for the process helpers), run -> PASS.
- [ ] Commit.

### Task 5: `adapters.mjs` + `preflight.mjs`
**Files:** Create `node/src/adapters.mjs`, `node/src/preflight.mjs`; Tests `adapters.test.mjs`, `preflight.test.mjs`.
**Interfaces:** `ADAPTERS: Array<{key,label,type,needsExe?:string,needsEnv?:string[],configFields:Field[]}>` (12 entries per Global Constraints); `detect(a) -> {available:boolean,why:string}`; `buildAdapterConfig(a,answers) -> object|{error}` (validates: `process` command passes `isSafeArg`; `http` URL is http/https; cwd absolute); `preflight() -> boolean` (Node >= 24.11 with upgrade hint, `npm config get registry` reachability + E404 private-registry detection, free disk).
- [ ] Tests: `detect marks missing CLI as unavailable with install hint`, `buildAdapterConfig rejects & in process command`, `rejects ftp:// url`, `preflight fails on node 22 with upgrade message`, `preflight flags private registry`. FAIL -> implement -> PASS -> commit.

### Task 6: `simple.mjs` flow (6 screens)
**Files:** Create `node/src/simple.mjs`; Test `node/test/flows.test.mjs`.
**Interfaces:** `simpleFlow() -> exit code`. Order: preflight, company name/goal, pick agents (loop: type menu from `detect`, name, role, adapter answers), confirm summary, `withRollback(backup instance; onboard; start; createCompany; hireAgent each)`, prove (`serverUp`, `testAgent` each; pending approval shown as pending), write `quickclip.conf`, print URL.
- [ ] Tests (plain stdin answers, fakes): `happy path creates company and 2 agents and reports tested OK`, `foreign server on 3100 stops with plain message`, `existing .paperclip is backed up before onboard`, `hire pending is not reported OK`, `E404 offers registry fix`, `SIGINT restores backup`. FAIL -> implement -> PASS -> commit.

### Task 7: `advanced.mjs`
Adds: bind (local only selectable; lan/tailnet shown with exposure warning and "not in v0.1"), port, version pin, instance name, autostart (Task Scheduler / launchd / systemd user), per-agent model/cwd/env. Same exports pattern: `advancedFlow()`.
- [ ] Tests: `advanced uses chosen port`, `autostart writes the platform unit to a test dir`, `lan choice is refused with explanation`. FAIL -> PASS -> commit.

### Task 8: `customize.mjs` and `uninstall.mjs`
`customizeFlow()`: list agents/company via API; add/change/remove agent; re-run tests; backup first. `uninstallFlow()`: stop server; menu autostart-only vs reset instance; reset requires backup and typing the instance name; prints exactly what was removed.
- [ ] Tests: `customize adds a process agent`, `customize removes an agent after backup`, `uninstall reset refuses without typed name`, `uninstall autostart-only leaves .paperclip untouched`. FAIL -> PASS -> commit.

### Task 9: CLI entry and launchers
**Files:** `node/bin/quickclip.mjs` (copy of `cli.mjs` logic: `setup [--mode simple|advanced]`, `customize`, `uninstall`), `node/clip-{setup,customize,uninstall}.{bat,command}`, `node/test/launchers.test.mjs` (port).
- [ ] Tests: `usage printed for unknown command`, `launchers call the right subcommand`. FAIL -> PASS -> commit.

### Task 10: PowerShell port
**Files:** `powershell/clip-{setup,customize,uninstall}.{ps1,bat}`, `powershell/lib/{Ui,Paperclip,Adapters,Preflight,Simple,Advanced,Customize,Uninstall}.ps1`, `powershell/tests/{Lib,Flows}.Tests.ps1`, `TestHelpers.ps1` (port of QuickClaw's `powershell/` files; same behaviour as Node, same fakes).
- [ ] One commit per two modules; each module's Pester test ported from the Node test of the same name; run on Windows PowerShell 5.1 and pwsh 7: `Invoke-Pester powershell/tests`. Expected: all pass on both.

### Task 11: Docs, site, wiki, release (reworded, not published)
**Files:** `README.md`, `RELEASE_NOTES-v0.1.0.md`, `docs/paperclip-api.md` (from Task 2), `site/` (copy QuickClaw's, reword; downloads zips built by `scripts/build-packages.mjs`, adapted), `wiki/*.md` (reworded; `What-Is-Verified.md` states exactly what was seen working vs fake-tested only), `.github/workflows/{test,release}.yml` (Node 24, Windows+Ubuntu+macOS).
- [ ] Test: `scripts` build produces zips without `.paperclip`, tokens or personal paths (grep check). Commit. **Do not push or deploy.**

### Task 12: Verification
- [ ] `node --test node/test` all pass; `Invoke-Pester` passes on 5.1 and 7; run `quickclip setup` end-to-end against fakes in a scratch home; grep repo for `claw`/`OpenClaw` leftovers; `git status` clean. One whole-branch review. Report to the user what was only fake-tested. **Ask before the first push.**
