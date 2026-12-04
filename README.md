# QuickClip

Set up [Paperclip](https://github.com/paperclipai/paperclip) and hire your AI agents **from the terminal**, with no browser setup.

QuickClip installs Paperclip, creates your company, and hires agents of any kind Paperclip supports: Claude Code, Codex, Gemini CLI, Cursor, OpenCode, Pi, Hermes, Grok, Kimi, an OpenClaw gateway, any command you can run, or a webhook. It then wakes every agent once and tells you which ones answered.

> **Status: v0.3.2.** Run against a real Paperclip (2026.1117.0, Windows 11) and found working; most of the rest is tested only against fake `paperclipai` programs built from Paperclip's documentation. See [What Is Verified](wiki/What-Is-Verified.md). Please read it before relying on this.

> **AI disclaimer.** QuickClip was made with AI (Claude). It may contain mistakes and comes with no warranty. Read the code, keep backups, and use it at your own risk.

## Run it

You need [Node.js 24.11 or newer](https://nodejs.org) (Paperclip needs it too). There are two editions that do the same thing.

| Edition | Start it |
|---|---|
| Node.js (Windows, Mac, Linux) | `node node/bin/quickclip.mjs setup` or double-click `node/clip-setup.bat` / `node/clip-setup.command` |
| PowerShell (Windows) | double-click `powershell/Setup.bat` (the download has `Setup.bat`, `Customise.bat`, `Add an agent.bat`, `Start Paperclip.bat`, `Uninstall.bat`) |

Other commands: `clip-start` (start Paperclip when its page says "Paperclip is offline"; setup can also make it start by itself when you sign in), `clip-add-agent` (add one agent), `clip-customize` (add, remove, re-test agents; optional owner login with your own email and password; use Paperclip from your phone with Tailscale; guided hosting on Render or Oracle Cloud) and `clip-uninstall` (stop Paperclip, or reset it).

**Update** without downloading the whole zip by hand: double-click `QuickClip-Update.bat` (Windows) or `quickclip-update.command` (Mac, Linux) in your QuickClip folder. It downloads the latest release and puts its files over the old ones; your settings and agents are not touched. Folders from v0.2.1 or older do not have it yet: download it from the [latest release](https://github.com/MichaelCodeToLimit/QuickClip/releases/latest) and see [Installation](wiki/Installation.md#updating).

**Faster install on Windows:** unzipping in Windows Explorer is slow. Instead, download [`QuickClip-Install.bat`](https://github.com/MichaelCodeToLimit/QuickClip/releases/latest/download/QuickClip-Install.bat) and double-click it: it downloads the PowerShell edition, unpacks it in a second into a `QuickClip` folder next to itself, and offers to start setup. Run it again later to update.

**Install on Mac or Linux from Terminal:** paste this into Terminal and press Return. It downloads QuickClip, unpacks it into a `QuickClip` folder in your home folder, and offers to start setup; run it again later to update. Files installed this way are not marked as downloaded, so macOS does not block the `.command` files.

```sh
/bin/bash -c "$(curl -fsSL https://github.com/MichaelCodeToLimit/QuickClip/releases/latest/download/quickclip-update.command)"
```

## What it does

1. **Checks** your Node.js version and npm registry.
2. **Asks** for a company name and which agents you want, all in the terminal. Agents that need a program you do not have are shown as "not installed" with what to do.
3. **Installs and starts** Paperclip (`npx paperclipai onboard --yes`), signs in on its own, creates the company and hires the agents through Paperclip's own CLI.
4. **Proves it:** wakes each agent and prints `woke OK` or the reason it failed. Nothing is called ready unless it passed.

**Simple** mode is about six screens. **Advanced** adds a Paperclip version, running in the background, and board approval for new agents.

## Safety

- Your Paperclip data (`~/.paperclip/instances/default`) is copied before anything changes, and restored if a step fails.
- A running Paperclip is stopped before its data is copied, because a live database can not be copied safely.
- Resetting Paperclip needs a backup and typing the instance name.
- QuickClip never reads, stores or forwards API keys. Agents use the keys already in your environment.
- Text with `& | % < > ^` or a backtick is refused in names and commands (Windows shells treat them specially).

## Limits

- Reaching Paperclip from other devices works through Tailscale only (see [Customise Tool](wiki/Customise-Tool.md)); QuickClip does not open Paperclip to the public internet. Render and Oracle Cloud hosting are printed steps that you follow yourself.
- Embedded database only.
- Screen text in 13 languages: English, Arabic, Chinese (Simplified), French, German, Hebrew, Hindi, Italian, Japanese, Korean, Portuguese, Russian and Spanish. QuickClip uses your computer's display language; choose another with `--lang xx` (Node.js) or `-Lang xx` (PowerShell). Translations are machine-written and not checked by native speakers, some messages are still English. Windows terminals cannot show right-to-left text, so on Windows QuickClip prints Arabic and Hebrew already in display order (with Arabic letters joined); many Mac and Linux terminals do this themselves. If yours shows them backwards, set `CLIP_RTL=visual` (or `logical` to turn the Windows fix off).

## Develop

```
cd node && node --test        # Node tests
Invoke-Pester powershell/tests # PowerShell tests (Pester 5)
```

See [wiki/Development.md](wiki/Development.md). MIT licence.
