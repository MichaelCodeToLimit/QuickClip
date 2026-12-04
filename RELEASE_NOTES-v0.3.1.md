QuickClip v0.3.1. A faster install on Windows.

**Downloads:** `QuickClip-Install.bat` (Windows, fastest), `quickclip-powershell.zip` (Windows), `quickclip-node.zip` (Windows, Mac, Linux), `quickclip-mac.zip`, `quickclip.zip` (everything, with tests and docs). The updaters `QuickClip-Update.bat` and `quickclip-update.command` update a folder you already have.

New
- **`QuickClip-Install.bat`:** download it and double-click it instead of unzipping. It downloads the PowerShell edition, unpacks it in about a second into a `QuickClip` folder next to itself, and offers to start setup. Windows Explorer takes several seconds to unzip QuickClip's 45 files and marks each one as downloaded from the internet; this does neither. Run it again later to update. Your browser may ask whether to keep a .bat file: choose Keep.
- The Windows updater does the same when it is not inside a QuickClip folder: it offers to install a fresh copy, or to update a folder you drag in.

**Verified and not:** tested on Windows with the real v0.3.0 download (fresh install, a second run that updates, a folder already named QuickClip that is left alone). The "start setup now" step after installing was not run in the tests.

Made with AI (Claude); no warranty.
