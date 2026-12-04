# Customise Tool

Run `clip-customize`. It starts Paperclip if needed, signs in, finds your company, then offers:

1. **List the agents** with their type and status.
2. **Add an agent** (all the Advanced questions), then wakes it.
3. **Remove an agent.** You must say yes. QuickClip first runs Paperclip's `db:backup`; if that fails, it offers its own copy of the data instead (Paperclip stops for a moment). If neither backup exists, nothing is removed. Paperclip may refuse to delete an agent that has cost history; terminate it from Paperclip instead.
4. **Test the agents again.**
5. **Create an owner login (email and password).** Optional. See below. When the login is on, this item instead offers to show the owner link again or to **turn the login off** (back to no password, this computer only; backup first, company and agents kept).
6. **Host Paperclip on Render (guided, costs money).** Optional. See below.
7. **Use Paperclip from your other devices (Tailscale, free).** Optional. See below.
8. **Host Paperclip on Oracle Cloud (guided, free tier, credit card required).** Optional. See below.
9. **Quit.**

## Use it from your other devices, free (Tailscale)

QuickClip does the steps of Paperclip's own "Tailscale Private Access" guide for you. You only install Tailscale (free Personal plan: up to 6 users, unlimited devices) on this computer and your phone, signed in with the same account, and answer one question:

1. QuickClip finds Tailscale and reads this computer's Tailscale name (if Tailscale is missing, it shows the download link and waits).
2. If Paperclip is not in login mode yet, it runs the owner-login step first.
3. "Restart Paperclip now so your other devices can reach it?" On yes it allows the name (`paperclipai allowed-hostname`), saves `BIND=tailnet` in QuickClip's settings (so the start script and start-at-sign-in keep it), and restarts Paperclip with `PAPERCLIP_BIND=tailnet`.
4. It prints one link, `http://<this computer's Tailscale name>:3100`, to open on your phone; sign in with your Paperclip email and password.

Works only while this computer is on. Tested with fake programs only; not checked end to end with a real Tailscale.

## Host it free on Oracle Cloud (guided)

For a Paperclip that stays online when your computer is off. Oracle's "Always Free" tier (per Oracle's free-tier page: Arm servers with 1,500 OCPU hours and 9,000 GB hours a month, 200 GB of disk, free with no time limit; a card is needed to sign up) runs Paperclip's official Docker image, which is published for Arm. QuickClip prints the steps: create the account, create an Ampere (VM.Standard.A1.Flex) Ubuntu server, install Docker and Tailscale on it, copy the secrets file QuickClip writes (`oracle-paperclip.env.txt`, never printed) and start the container with its data in `/home/ubuntu/paperclip-data`. You reach it over Tailscale, so no port is opened to the internet, then claim it in the browser. QuickClip never touches your Oracle account. Not checked: Oracle's screen names, free capacity in your region, and Paperclip running there.

"Add an agent" asks the kind, a name and a role (a menu; Enter keeps `engineer`). Paperclip accepts only these roles: ceo, cto, cmo, cfo, security, engineer, designer, pm, qa, devops, researcher, general. In the agent-kind menu, **Cancel** backs out when you are adding another agent.

## Host Paperclip on Render (optional, guided)

Prints the steps to put Paperclip on Render so it runs all the time. QuickClip does **not** touch your Render account, password or API key: you click everything in Render yourself.

1. **Account steps:** open render.com, sign up (GitHub, Google, GitLab or email), confirm your email, add a payment method. Press Enter when done.
2. **Secrets:** QuickClip writes two random secrets (`BETTER_AUTH_SECRET`, `PAPERCLIP_TOOL_ACTION_SIGNING_SECRET`) to `render-paperclip.env.txt` in QuickClip's folder and does not print them. Keep that file private and reuse the same values on every redeploy.
3. **Service settings:** image `ghcr.io/paperclipai/paperclip:latest`, a paid instance, the two secrets, `PAPERCLIP_PUBLIC_URL=https://<service name>.onrender.com`, `PORT=3100`, a disk mounted at `/paperclip` (10 GB or more), health check `/api/health`.
4. **Claim it:** open the address, Sign in / Create account, Create one, Claim this instance. The first person to claim it is the admin.

The image, port, secrets and claim steps follow Paperclip's own Docker documentation. Not checked: Render's exact screen names, which instance size is enough, and the price (a disk needs a paid service). QuickClip's other tools only manage the Paperclip on your own computer.

## Owner login (optional)

Paperclip has no central account: by default it runs in a local mode with no sign-in. This item switches your own Paperclip to **login mode**, so you get an owner account with *your* email and a password that you type yourself in the browser.

What QuickClip does, in order:

1. Explains it and asks (default: no).
2. Stops Paperclip and **backs up its data**.
3. Changes `server.deploymentMode` to `authenticated` in the instance's `config.json` (only that one setting, as text).
4. Starts Paperclip again. If it will not start, the backup is put back.
5. Paperclip prints a one-time **board-claim link** in its start-up log (only there). QuickClip starts Paperclip with its output saved to `server.log` in QuickClip's folder, reads the link and shows it to you.
6. Copy the link. Open Paperclip, create your account, then open the copied link in a **new browser tab** (you are signed in there) and press **Claim** (accept the invitation). That is Paperclip's own step for handing an existing company to a new owner: your account becomes the instance admin and an active **owner of every existing company**. QuickClip never sees or types your password.
7. QuickClip then runs `paperclipai auth login --no-browser`, which prints a link you approve in the browser, so the tools keep working.

If Paperclip prints no claim link (for example an owner already exists), QuickClip falls back to `paperclipai auth bootstrap-ceo --force` and shows a one-time invite link instead. An invite alone leaves the account without access to your company ("No organization access"). So at the end QuickClip checks whether your account can see the company; if it cannot, it shows the board-claim link as one more step (restarting Paperclip to get a fresh one if needed) and checks again after you press Claim.

Already in login mode? Running the item again asks to restart Paperclip, because the claim link is only printed at start-up. `server.log` can hold that one-time link, so keep it private; "Remove everything" in the uninstall tool deletes it.

QuickClip has no menu item to switch back to local mode. The backup it made holds the old settings.

## Add one agent from the command line

`clip-add-agent` adds a single agent without the menu, and asks only for what you leave out:

```
clip-add-agent -Type claude -Name Writer          (PowerShell)
node node/bin/quickclip.mjs add-agent --type claude --name Writer
```

Flags: type, name, role, command (for `process`), url (for `http` / `openclaw`), cwd and model (for local agents). Agent types: claude, codex, gemini, cursor, opencode, pi, hermes, grok, kimi, openclaw, process, http. The launcher files are `Add an agent.bat` (PowerShell download) and `clip-add-agent.bat` / `clip-add-agent.command` (Node.js download).

## Paperclip Terminal

A small prompt for quick everyday control. Open it with `Paperclip Terminal.bat` (PowerShell download) or `clip-terminal.bat` / `clip-terminal.command` (Node.js download), then type a command and press Enter.

| Command | What it does |
|---|---|
| `status` | Is Paperclip running? Its address and login mode |
| `start` / `stop` / `restart` | Start, stop, or stop and start Paperclip |
| `open` | Open Paperclip in your browser |
| `agents` | List the agents |
| `pause <name\|all>` / `resume <name\|all>` | Pause or resume one agent, or all of them |
| `wake <name>` | Wake an agent now (a quick test run) |
| `backup` | Save a copy of Paperclip's data (Paperclip's own backup) |
| `help` / `exit` | Show the list / close the terminal |

For everything else, Paperclip has its own, much bigger command line: see [Paperclip's CLI](Paperclip-CLI).
