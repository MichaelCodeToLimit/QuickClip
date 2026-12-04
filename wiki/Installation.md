# Installation

1. Install [Node.js](https://nodejs.org) **24.11 or newer** (check with `node --version`). Paperclip needs it as well.
2. Download QuickClip and unzip it. Keep the folder together.
   - **Faster on Windows:** unzipping in Windows Explorer is slow. Download [`QuickClip-Install.bat`](https://github.com/MichaelCodeToLimit/QuickClip/releases/latest/download/QuickClip-Install.bat) instead and double-click it. It downloads the PowerShell edition, unpacks it in a second into a `QuickClip` folder next to itself, and offers to start setup. Your browser may ask whether to keep a .bat file: choose Keep.
   - **Mac, Linux, from Terminal:** instead, paste this into Terminal and press Return. It downloads QuickClip, unpacks it into a `QuickClip` folder in your home folder, and offers to start setup; run it again later to update. Files installed this way are not marked as downloaded, so macOS does not block the `.command` files.

     ```sh
     /bin/bash -c "$(curl -fsSL https://github.com/MichaelCodeToLimit/QuickClip/releases/latest/download/quickclip-update.command)"
     ```
3. Start it:
   - **Windows, PowerShell edition:** unzip, then double-click `Setup.bat`. The other double-click files are `Customise.bat`, `Add an agent.bat`, `Start Paperclip.bat` and `Uninstall.bat`; the `files` folder holds the scripts they use.
   - **Any system, Node.js edition:** `node node/bin/quickclip.mjs setup`, or double-click `node/clip-setup.bat` (Windows) or `node/clip-setup.command` (Mac; if it says the file cannot be opened, right-click it, choose Open, then Open again).

You do not install Paperclip yourself: QuickClip runs `npx paperclipai@latest onboard --yes` for you. The first run downloads Paperclip, so it needs internet and can take a few minutes.

Agents need their own programs. For example a Claude Code agent needs the `claude` command installed and signed in. QuickClip lists which are missing.

## Updating

Your settings, agents and Paperclip itself are kept in your user folder, not in the QuickClip folder, so updating only replaces QuickClip's own files.

- **v0.3.0 and newer:** double-click `QuickClip-Update.bat` (Windows) or `quickclip-update.command` (Mac, Linux) in your QuickClip folder. It downloads the latest release from GitHub for your edition and copies it over the old files.
- **v0.2.1 and older:** download the updater on its own from the [latest release](https://github.com/MichaelCodeToLimit/QuickClip/releases/latest): `QuickClip-Update.bat` (Windows) or `quickclip-update.command` (Mac, Linux).
  - **Windows:** put it in your QuickClip folder and double-click it. Run from anywhere else, it asks you to drag your QuickClip folder into its window.
  - **Mac, Linux:** a downloaded `.command` file cannot be double-clicked, so open Terminal, type `bash `, drag the file in, press Enter, then drag your QuickClip folder in when it asks. Or paste the Terminal command from the top of this page: run from your home folder, it updates `~/QuickClip`.

Files that a newer version no longer uses stay in the folder; they do nothing. If the update stops halfway, download the zip from the release page and unzip it over the folder.
