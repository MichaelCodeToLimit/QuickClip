QuickClip v0.3.0. QuickClip now speaks your language, and owner login finishes the "No organization access" step for you.

**Downloads:** `quickclip-powershell.zip` (Windows), `quickclip-node.zip` (Windows, Mac, Linux), `quickclip-mac.zip`, `quickclip.zip` (everything, with tests and docs). Unzip, then double-click `Setup.bat` (PowerShell) or `clip-setup.bat` / `clip-setup.command` (Node.js).

New
- **13 languages:** English, Arabic, Chinese (Simplified), French, German, Hebrew, Hindi, Italian, Japanese, Korean, Portuguese, Russian and Spanish. QuickClip uses your computer's display language; choose another with `--lang xx` (Node.js) or `-Lang xx` (PowerShell), for example `-Lang ja`. On Windows PowerShell 5.1 the console is switched to UTF-8 so non-Latin letters show correctly.
- **Owner login checks that your account can see the company.** If it cannot (Paperclip shows "No organization access", for example after signing up from an invite link), QuickClip shows the owner-claim link as one more step and checks again after you press Claim.
- **Update without unzipping again.** Double-click `QuickClip-Update.bat` (Windows) or `quickclip-update.command` (Mac, Linux) in your QuickClip folder: it downloads the latest release for your edition and puts it over the old files, keeping your settings and agents. For a folder from v0.2.1 or older, download `QuickClip-Update.bat` or `quickclip-update.command` from this page; the wiki page "Installation" explains how to run it.

Changed
- README: the limits now describe Tailscale access and the Render and Oracle Cloud guides.

**Good to know:** the translations were written by AI and have not been checked by native speakers. Some messages that include a name or address are still in English. Windows terminals cannot show right-to-left text, so on Windows QuickClip prints Arabic and Hebrew already in display order, with Arabic letters joined; many Mac and Linux terminals do this themselves. If yours shows them backwards, set `CLIP_RTL=visual` (or `CLIP_RTL=logical` to turn the Windows fix off). Corrections are welcome: each language is one text file in `lang/`.

**Verified and not:** tested with fake `paperclipai` programs on Windows (Node.js, PowerShell 7 and 5.1), including a check that every language file covers every message. The owner-claim step has not yet been run against a real Paperclip. See the wiki page "What Is Verified".

Made with AI (Claude); no warranty.
