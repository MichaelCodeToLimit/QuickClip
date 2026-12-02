# Troubleshooting

**"API error 403: User does not have access to this company" after turning the login off.** Paperclip's own command-line tool kept using the sign-in saved while the login was on (`~/.paperclip/auth.json`), and that account is not a member of your company. Seen on a real Windows PC. QuickClip now sets that saved sign-in aside (a copy is kept as `auth.json.quickclip-old`) and tries once more; turning the login off also sets it aside straight away.

**Paperclip is in login mode (a normal account with email and password).** QuickClip works with it. When it cannot sign in on its own, it says "Paperclip is in login mode, so QuickClip needs a one-time approval", runs `paperclipai auth login --no-browser`, and prints a link. Sign in to Paperclip in your browser, open that link and approve QuickClip. After that the Customise tool, add-agent and setup carry on as usual. If the approval fails, run `npx paperclipai auth login` yourself and try again. Tested against the fake Paperclip only; the approval screen itself is Paperclip's.

**"QuickClip could not sign in to Paperclip on its own" on a fresh setup, with no login mode involved.** Seen after removing a Paperclip that had been switched to login mode: an earlier `paperclipai auth login` left a token for `localhost` in `~/.paperclip/auth.json`, and a new local Paperclip answers 401 ("Agent token did not verify") to it. Reproduced on real paperclipai 2026.1117.0 in an isolated home: without the file the sign-in check works, with a stale token in it the check fails. QuickClip now sets that one entry aside (the whole original is kept as `auth.json.quickclip-old`) and tries again. Only in the local mode: in login mode the token is yours and is left alone.

**"No organization access" after creating the owner account.** The account was created but is not yet an owner of your company (it has no company membership and is not an instance admin). Run `clip-customize` and choose item 5 again. QuickClip restarts Paperclip, shows the one-time **board-claim link**, and after you sign in and press **Claim**, your account becomes the instance admin and an owner of every existing company (this is Paperclip's own claim step, from its deployment-modes documentation). The claim link only exists while the built-in local admin is still the only admin, and Paperclip prints it only at start-up. Not yet confirmed on a real Paperclip run by QuickClip: the exact wording of the log line.

**The Paperclip page says "Paperclip is offline".** Paperclip's server is not running (the page cannot reach it). Double-click `Start Paperclip.bat` (PowerShell download) or `clip-start.bat` / `clip-start.command` (Node.js download); it starts Paperclip hidden and prints the address when it answers. At the end of setup QuickClip asks whether Paperclip should start by itself when you sign in. If you said yes, it wrote one small start-up entry (Windows: a `QuickClip Paperclip.cmd` file in your Startup folder; macOS: a LaunchAgent; Linux: an autostart file), and `clip-uninstall` removes it. The entry is only written, not run, so it first takes effect the next time you sign in. This was tested with fake programs only; whether your own sign-in really starts Paperclip is unverified, so restart and check once.

**"Paperclip needs Node.js 24.11 or newer."** Install the current LTS from nodejs.org, open a new terminal window, run QuickClip again.

**"E404" while installing.** Your npm points at a private registry (for example GitHub Packages). QuickClip retries once with `https://registry.npmjs.org`. If that also fails, check your internet connection.

**"Something else is already using port 3100."** Another program holds the port. Close it and run QuickClip again.

**"QuickClip could not sign in to Paperclip on its own."** Paperclip is in a mode that needs a browser sign-in (`authenticated`). QuickClip only supports the local mode that `onboard --yes` creates. Your previous data was restored.

**An agent shows "waiting for approval".** Your company requires board approval for new agents. Approve it in Paperclip; QuickClip's Customise tool can test it afterwards.

**An agent failed with a reason.** The reason is Paperclip's own message, for example a harness that is not logged in. Fix it and use Customise, "Test the agents again".

**"This text is not allowed."** Remove `& | % < > ^` or backticks from the name or command.

**Removing an agent says Paperclip's own backup failed.** On a real run Paperclip's `db:backup` failed with `ECONNREFUSED 127.0.0.1:54329`. Probable cause, not confirmed: a leftover embedded database had pushed Paperclip's own to port 54330, so the backup looked on the wrong port. QuickClip then offers its own copy: it stops Paperclip for a moment, copies the instance folder, and starts Paperclip again before removing the agent.

**Paperclip stopped answering after setup said an agent woke OK.** Seen on one Windows machine with a Claude Code agent: Paperclip's own server crashed (`Error: read ENOTCONN`) about 15 to 20 seconds after the wake, so the agent never ran. QuickClip now watches Paperclip for 40 seconds after waking a local agent and reports this as `Paperclip stopped right after the wake` (exit code 1). `woke OK` alone only means the wake request was accepted. Restart Paperclip with `npx paperclipai run`; a custom-command agent does not trigger it. If this happens to you, please report it to Paperclip.
