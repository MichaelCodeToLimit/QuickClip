QuickClip v0.3.2. The fast install now works on Mac and Linux too.

**Downloads:** `QuickClip-Install.bat` (Windows, fastest), `quickclip-powershell.zip` (Windows), `quickclip-node.zip` (Windows, Mac, Linux), `quickclip-mac.zip`, `quickclip.zip` (everything, with tests and docs). The updaters `QuickClip-Update.bat` and `quickclip-update.command` update a folder you already have.

New
- **Install on Mac or Linux from Terminal.** Paste this into Terminal and press Return:

  ```sh
  /bin/bash -c "$(curl -fsSL https://github.com/MichaelCodeToLimit/QuickClip/releases/latest/download/quickclip-update.command)"
  ```

  It downloads QuickClip, unpacks it into a `QuickClip` folder in the folder Terminal is in (normally your home folder), and offers to start setup. Run it again later to update. Installed this way, the files are not marked as downloaded, so macOS does not block the `.command` files the first time.
- `quickclip-update.command` offers to install a fresh copy when it is not inside a QuickClip folder, like the Windows updater.

**Verified and not:** tested in Git Bash on Windows (install from the real v0.3.1 download, a second run that updates, a folder already named QuickClip that is left alone). Not yet run on a real Mac; the Mac zip is chosen only when the computer reports macOS.

Made with AI (Claude); no warranty.
