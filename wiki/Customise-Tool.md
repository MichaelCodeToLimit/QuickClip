# Customise Tool

Run `clip-customize`. It starts Paperclip if needed, signs in, finds your company, then offers:

1. **List the agents** with their type and status.
2. **Add an agent** (all the Advanced questions), then wakes it.
3. **Remove an agent.** You must say yes. QuickClip first runs Paperclip's `db:backup`; if that fails, it offers its own copy of the data instead (Paperclip stops for a moment). If neither backup exists, nothing is removed. Paperclip may refuse to delete an agent that has cost history; terminate it from Paperclip instead.
4. **Test the agents again.**
5. **Create an owner login (email and password).** Optional. See below.
6. **Quit.**

## Owner login (optional)

Paperclip has no central account: by default it runs in a local mode with no sign-in. This item switches your own Paperclip to **login mode**, so you get an owner account with *your* email and a password that you type yourself in the browser.

What QuickClip does, in order:

1. Explains it and asks (default: no).
2. Stops Paperclip and **backs up its data**.
3. Changes `server.deploymentMode` to `authenticated` in the instance's `config.json` (only that one setting, as text).
4. Starts Paperclip again. If it will not start, the backup is put back.
5. Runs `paperclipai auth bootstrap-ceo --force` and prints a one-time invite link (valid 24 hours).
6. You open the link and create the account. QuickClip never sees or types your password.
7. QuickClip then runs `paperclipai auth login --no-browser`, which prints a link you approve in the browser, so the tools keep working.

QuickClip has no menu item to switch back to local mode. The backup it made holds the old settings.

## Add one agent from the command line

`clip-add-agent` adds a single agent without the menu, and asks only for what you leave out:

```
clip-add-agent -Type claude -Name Writer          (PowerShell)
node node/bin/quickclip.mjs add-agent --type claude --name Writer
```

Flags: type, name, role, command (for `process`), url (for `http` / `openclaw`), cwd and model (for local agents). Agent types: claude, codex, gemini, cursor, opencode, pi, hermes, grok, kimi, openclaw, process, http. The launcher files are `clip-add-agent.bat` / `.command` / `.ps1`.
