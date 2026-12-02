QuickClip v0.2.0. Set up Paperclip and hire your agents from the terminal, now with more control after setup.

**Downloads:** `quickclip-powershell.zip` (Windows), `quickclip-node.zip` (Windows, Mac, Linux), `quickclip-mac.zip`, `quickclip.zip` (everything, with tests and docs). Unzip, then double-click `Setup.bat` (PowerShell) or `clip-setup.bat` / `clip-setup.command` (Node.js).

New
- **Cleaner PowerShell download:** just `Setup.bat`, `Customise.bat`, `Add an agent.bat`, `Start Paperclip.bat`, `Paperclip Terminal.bat`, `Uninstall.bat` at the top; the scripts live in `files`. Each zip now unzips to one folder.
- **Paperclip terminal:** a prompt for `status`, `start`, `stop`, `restart`, `open`, `agents`, `pause`/`resume` (one agent or all), `wake` and `backup`.
- **Start script and start at sign-in:** `Start Paperclip` brings Paperclip back when its page says "offline"; setup can make Paperclip start by itself when you sign in.
- **Add one agent** with `Add an agent` / `clip-add-agent` (flags for scripts). The role is a menu of Paperclip's own roles, with **Custom** for your own job title.
- **Owner login (optional):** switch Paperclip to email-and-password login; QuickClip shows Paperclip's one-time claim link so your account owns your company. It can be turned **off** again.
- **Use Paperclip from your phone or other computers for free (Tailscale):** QuickClip finds this computer's Tailscale name, sets up the login if needed, restarts Paperclip and prints one link.
- **Hosting guides:** Render (paid, keeps your data) and Oracle Cloud Always Free (free tier, card required). QuickClip prints the steps and writes the secrets to a private file; it never touches those accounts.
- **Simpler uninstall:** one "Remove everything" choice with a plain yes/no (backup first).

Fixed
- A role Paperclip does not accept no longer fails the whole setup.
- A stale saved sign-in token (from an earlier login) no longer makes a fresh setup fail ("could not sign in on its own"); it is set aside with a copy kept.
- Paperclip in login mode: QuickClip asks for the one-time browser approval instead of refusing.
- Paperclip is started from your home folder, so it no longer locks the QuickClip folder.
- Tailscale: allowed names are handed to Paperclip at start-up instead of `paperclipai allowed-hostname`, which failed with "EPERM: operation not permitted, fsync" on Windows.

**Verified and not:** tested with fake `paperclipai` programs on Windows (Node.js and PowerShell 7 and 5.1); several fixes come from real runs against Paperclip 2026.1117.0 on Windows 11. Not checked end to end: the Tailscale and hosting routes, turning the login off on a real Paperclip, and macOS/Linux. See the wiki page "What Is Verified".

Made with AI (Claude); no warranty.
