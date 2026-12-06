# Releases

Downloads for every version are on the [GitHub releases page](https://github.com/MichaelCodeToLimit/QuickClip/releases). The newest zips are also on the [QuickClip website](https://quickclip-hqh8.onrender.com).

## v0.3.3 (2026-12-06): latest

**Tidier Windows folder:** in the PowerShell edition the `files` folder (the scripts the launchers run) is now hidden, so the folder shows only the launchers, the README and the licence. The launchers, the installer and the updater hide it automatically; to see it, turn on "Hidden items" in the Explorer View menu.

## v0.3.2 (2026-12-04)

**Install on Mac or Linux from Terminal**, without downloading and unzipping: paste the command below into Terminal. It installs QuickClip in a `QuickClip` folder in your home folder and offers to start setup; run it again later to update. See [Installation](Installation).

```sh
/bin/bash -c "$(curl -fsSL https://github.com/MichaelCodeToLimit/QuickClip/releases/latest/download/quickclip-update.command)"
```

## v0.3.1 (2026-12-04)

A **faster install on Windows**: [`QuickClip-Install.bat`](https://github.com/MichaelCodeToLimit/QuickClip/releases/latest/download/QuickClip-Install.bat) downloads the PowerShell edition and unpacks it in about a second, instead of unzipping in Windows Explorer. It puts it in a `QuickClip` folder next to itself and offers to start setup; run it again later to update. The updater (`QuickClip-Update.bat`) does the same when it is not inside a QuickClip folder. See [Installation](Installation).

## v0.3.0 (2026-12-04)

QuickClip now **speaks your language**, and owner login finishes the "No organization access" step for you.

**New**
- **13 languages:** English, Arabic, Chinese (Simplified), French, German, Hebrew, Hindi, Italian, Japanese, Korean, Portuguese, Russian and Spanish. QuickClip uses your computer's display language; choose another with `--lang xx` (Node.js) or `-Lang xx` (PowerShell), for example `-Lang ja`.
- **Owner login checks that your account can see the company.** If it cannot ("No organization access"), QuickClip shows the owner-claim link as one more step and checks again. See [Troubleshooting](Troubleshooting).
- **Updater:** `QuickClip-Update.bat` (Windows) and `quickclip-update.command` (Mac, Linux) download the latest release and put it over your QuickClip folder, keeping your settings and agents. Older folders can download it on its own; see [Installation](Installation#updating).

**Good to know:** the translations were written by AI and not checked by native speakers; some messages with a name or address in them are still English; on Windows, Arabic and Hebrew are printed already in display order because Windows terminals cannot show right-to-left text (set `CLIP_RTL=logical` to turn this off, or `CLIP_RTL=visual` on a Mac or Linux terminal that shows them backwards).

**Not yet verified:** the owner-claim step has not been run against a real Paperclip. See [What Is Verified](What-Is-Verified).

## v0.2.1 (2026-12-04)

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

Pushing a version tag (for example `v0.2.1`) makes GitHub Actions publish the release by itself, with the notes from `RELEASE_NOTES-<version>.md`, the four zips and the two updaters. The notes can be edited on GitHub afterwards.
