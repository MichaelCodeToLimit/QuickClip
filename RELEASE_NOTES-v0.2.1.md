QuickClip v0.2.1. Fixes from real runs on Windows: agents that would not start now get fixed automatically.

**Downloads:** `quickclip-powershell.zip` (Windows), `quickclip-node.zip` (Windows, Mac, Linux), `quickclip-mac.zip`, `quickclip.zip` (everything, with tests and docs). Unzip, then double-click `Setup.bat` (PowerShell) or `clip-setup.bat` / `clip-setup.command` (Node.js).

New
- **A failed agent test fixes itself first:** before showing an error, QuickClip switches a Claude Code or Codex agent to Paperclip's CLI engine, updates Claude Code (`claude update`) or installs/updates it with npm (also Codex), and tests again. You only see the error if that fails too.
- **Icons and shortcuts (PowerShell edition):** each launcher has its own icon; setup can add Start menu and Desktop shortcuts, and uninstall removes them.

Fixed
- **"ACP agent exited before initialize completed (exit=1)":** on Windows, Claude Code and Codex agents now use Paperclip's CLI engine instead of its default ACP engine, which failed to start them. Customise, "Test the agents again", moves existing agents over.
- That repair also removes hand-made paths that break after updates (a VS Code copy of Claude in a version-numbered folder, a Node path to the ACP helper).
- **403 "User does not have access to this company":** a sign-in saved while login mode was on no longer breaks local mode; QuickClip sets it aside and tries again, and turning login off clears it.

**Good to know:** Claude Code agents need the `claude` command to work in a normal terminal (install Claude Code itself and sign in once); the copy inside VS Code is not enough.

**Verified and not:** tested with fake `paperclipai`, `claude` and `npm` programs on Windows (Node.js, PowerShell 7 and 5.1). The CLI-engine fix comes from a real error on Paperclip 2026.1117.0, but the automatic update/install has not yet been run against real Claude Code. See the wiki page "What Is Verified".

Made with AI (Claude); no warranty.
