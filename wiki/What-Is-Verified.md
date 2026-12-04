# What Is Verified

This page says plainly what was seen working and what was not. It is updated whenever that changes.

## Seen working (automated tests, against fake programs)

The tests run the real QuickClip code against **fake** `paperclipai`, `claude`, `codex`, `gemini` and `npm` programs in `fakes/`. The fake `paperclipai` was written from Paperclip's documentation (docs.paperclip.ing, read 2026-11-26), not from running Paperclip.

| Part | Node tests | PowerShell tests |
|---|---|---|
| Version and registry checks, 12 agent types, input checks | passing | passing |
| Install, start, sign in, create company and agents, prove each | passing | passing |
| Existing data backed up and kept; running Paperclip stopped first | passing | passing |
| Private-registry `E404` retried with the public registry | passing | passing |
| Pending (board approval) agents shown as pending, not OK | passing | passing |
| Failed wake shown with its reason, exit code 1 | passing | passing |
| Sign-in failure rolls a fresh install back | passing | passing |
| Customise: list, add, remove (with `db:backup`), re-test | passing | passing |
| Uninstall: keep data / reset with typed name and backup | passing | passing |
| Windows quoting of a name with quotes and a backslash | passing | passing |

Counts at the last run (2026-11-30, Windows 11): Node 64 tests; PowerShell 40 tests on both PowerShell 7 and Windows PowerShell 5.1. All passing.

## Seen working on a real Paperclip

One run on 2026-11-30 (Windows 11, `paperclipai` 2026.1117.0) in a throwaway home folder, so your real Paperclip data was never touched. QuickClip's own code did all of this.

| Part | Result |
|---|---|
| Install and start (`onboard --yes`) | works, after a fix: real `onboard` never exits, so QuickClip now returns as soon as the server answers |
| `/api/health` JSON; local-mode sign-in with no browser (`auth whoami`) | works |
| Create company, create a custom-command agent, list agents, wake the agent | works; ids come back at the top level, as assumed |
| Simple setup, start to finish | worked in 40 seconds: `Worker: woke OK` |
| Customise: list, test again | worked |
| Uninstall, reset | worked: stopped the real server, saved a 3,737-file backup including the master key, deleted the instance |
| Customise, remove an agent | Paperclip's own `db:backup` failed twice (`ECONNREFUSED 127.0.0.1:54329` while its database was on 54330). QuickClip now offers its own stop-copy-restart backup instead (fake-tested only) |
| Background service | Paperclip says it is not supported on Windows, so QuickClip does not offer it there |

Only a custom-command agent was used, so no Claude or OpenAI usage was spent. `woke OK` means Paperclip accepted the wake request.
## A Claude Code agent did NOT work on the real Paperclip

Tried on 2026-11-30 (same machine, `paperclipai` 2026.1117.0, Node 24.22.1, Claude Code 2.1.332 signed in). QuickClip created the Claude Code agent and `agent wake` was accepted, so QuickClip printed `woke OK`. About 15 to 20 seconds later **Paperclip's own server crashed** with `Error: read ENOTCONN` (an unhandled error in `child_process.execFile`, `createSocket`), and the agent never ran. This happened the same way when QuickClip's Node edition started the server, when the PowerShell edition did, and when the server was started by hand in a normal console window, so it is not caused by how QuickClip launches Paperclip. A custom-command agent did not trigger it.

What this means: **`woke OK` alone only means Paperclip accepted the request.** So after waking a local agent (Claude Code, Codex and the other CLI types) QuickClip now watches Paperclip for 40 seconds. In a second real run that check caught the crash: `Boss: Paperclip stopped right after the wake, so the agent did not run`, exit code 1, and it no longer prints an address to open when Paperclip is down. The crash itself came 20 to 24 seconds after the wake each time, and happened in 3 of 4 real runs (it is not every time). I could not find it reported upstream.
## NOT verified

- **Still unverified on a real Paperclip:** Claude Code, Codex and the other agent types actually doing work; how a pending hire (board approval) is reported; the private-registry `E404` retry; the Customise backup fallback; `--install-service` on Mac and Linux. Everything in the table above was seen working once, on one machine.
- The automatic fix when an agent test fails (v0.2.1: CLI engine, `claude update` or npm install, test again) is tested only against fake `claude` and `npm` programs, not real Claude Code.
- `woke OK` means Paperclip accepted the wake request. It is not a full task test.
- Pressing Ctrl+C mid-setup restores your data in the code, but this is **not tested**.
- macOS and Linux have not been run. The Windows edition was written and tested on Windows 11.
- The GitHub Actions workflows have not run.
- Paperclip's `authenticated` mode (browser sign-in) is not supported: QuickClip stops and says so.
