# Installation

1. Install [Node.js](https://nodejs.org) **24.11 or newer** (check with `node --version`). Paperclip needs it as well.
2. Download QuickClip and unzip it. Keep the folder together.
3. Start it:
   - **Windows, PowerShell edition:** unzip, then double-click `Setup.bat`. The other double-click files are `Customise.bat`, `Add an agent.bat`, `Start Paperclip.bat` and `Uninstall.bat`; the `files` folder holds the scripts they use.
   - **Any system, Node.js edition:** `node node/bin/quickclip.mjs setup`, or double-click `node/clip-setup.bat` (Windows) or `node/clip-setup.command` (Mac; if it says the file cannot be opened, right-click it, choose Open, then Open again).

You do not install Paperclip yourself: QuickClip runs `npx paperclipai@latest onboard --yes` for you. The first run downloads Paperclip, so it needs internet and can take a few minutes.

Agents need their own programs. For example a Claude Code agent needs the `claude` command installed and signed in. QuickClip lists which are missing.
