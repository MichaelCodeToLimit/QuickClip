# Releases

Downloads for every version are on the [GitHub releases page](https://github.com/MichaelCodeToLimit/QuickClip/releases). The newest zips are also on the [QuickClip website](https://quickclip-hqh8.onrender.com).

## v0.2.1 (2026-12-04): latest

Fixes from real runs on Windows: **agents that would not start now get fixed automatically.**

**New**
- **A failed agent test fixes itself first.** Before showing an error, QuickClip switches a Claude Code or Codex agent to Paperclip's CLI engine, updates Claude Code (`claude update`) or installs/updates it with npm (Codex too), and tests again. You only see the error if that fails too. This happens in setup, Add an agent and the Customise tool.
- **Icons and shortcuts** (PowerShell edition): each launcher has its own icon; setup can add Start menu and Desktop shortcuts, and uninstall removes them.

**Fixed**
- **"ACP agent exited before initialize completed (exit=1)"**: on Windows, Claude Code and Codex agents use Paperclip's CLI engine instead of its default ACP engine. Customise, **Test the agents again**, moves existing agents over and removes hand-made paths that break after updates. See [Troubleshooting](Troubleshooting).
- **403 "User does not have access to this company"**: a sign-in saved while login mode was on no longer breaks local mode.

**Good to know:** Claude Code agents need the `claude` command to work in a normal terminal. Install Claude Code itself and sign in once; the copy inside VS Code is not enough.

**Not yet verified:** the automatic update/install has not been run against real Claude Code. See [What Is Verified](What-Is-Verified).

## v0.2.0 (2026-12-02)

- Cleaner PowerShell download (`Setup.bat`, `Customise.bat`, `Add an agent.bat`, `Start Paperclip.bat`, `Paperclip Terminal.bat`, `Uninstall.bat`); each zip unzips to one folder.
- Paperclip terminal: `status`, `start`, `stop`, `restart`, `open`, `agents`, `pause`/`resume`, `wake`, `backup`.
- Start script, and optional start at sign-in.
- Add one agent, with Paperclip's roles as a menu plus a custom job title.
- Optional owner login (email and password) with the one-time claim link, and a switch to turn it off again.
- Free access from your phone or other computers with Tailscale; hosting guides for Render and Oracle Cloud.
- Simpler uninstall.
- Fixes: rejected roles, stale saved sign-in tokens, login mode, the locked QuickClip folder, and the Tailscale "EPERM ... fsync" error.

## How a release is made

Pushing a version tag (for example `v0.2.1`) makes GitHub Actions publish the release by itself, with the notes from `RELEASE_NOTES-<version>.md` and the four zips. The notes can be edited on GitHub afterwards.
