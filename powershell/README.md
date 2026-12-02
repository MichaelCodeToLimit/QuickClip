# QuickClip, PowerShell edition

Needs Windows PowerShell 5.1 or 7, and Node.js 24.11 or newer (Paperclip needs it).

Double-click one of these:

| File | What it does |
|---|---|
| **Setup.bat** | Installs Paperclip, creates your company and its AI agents, and checks they work. Start here. |
| **Customise.bat** | Add, remove or re-test agents; owner login; use it from other devices; hosting options. |
| **Add an agent.bat** | Adds one agent. |
| **Start Paperclip.bat** | Starts Paperclip when its page says "Paperclip is offline". |
| **Uninstall.bat** | Stops Paperclip, or removes everything (a backup is saved first). |

The `files` folder holds the scripts these use; you do not need to open it.

At the end of setup QuickClip offers to add these to the Start menu (a QuickClip folder) and, if you like, the Desktop, as shortcuts with their own icons (Windows cannot give a .bat file its own icon). "Remove everything" in Uninstall removes them again.

For scripts: `files\clip-setup.ps1 [-Mode simple|advanced]`, `files\clip-add-agent.ps1 -Type claude -Name Writer`.
Tests (in the repository, not in the download): `Invoke-Pester -Path tests` (Pester 5).
