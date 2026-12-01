# QuickClip for Mac

Sets up [Paperclip](https://github.com/paperclipai/paperclip) and hires your AI agents by asking a few questions in the terminal.

> **AI disclaimer:** QuickClip was made with AI (Claude). It may contain mistakes and comes with no warranty. Back up your Paperclip data and use it at your own risk. It has **not been tested on a Mac yet**, and not yet against a real Paperclip.

## What you need

[Node.js](https://nodejs.org) 24.11 or newer. Paperclip needs it too. No other packages. Each agent you want also needs its own program installed (for example `claude`).

## Run it

1. Unzip this folder and keep it together.
2. Double-click **`clip-setup.command`**.

### If macOS says it "cannot be opened"

Files downloaded from the web are blocked until you allow them. Pick one:

- Right-click `clip-setup.command`, choose **Open**, then **Open** again. Do the same once for `clip-customize.command`, `clip-start.command`, `clip-add-agent.command` and `clip-uninstall.command`.
- Or in Terminal, from this folder:

```
xattr -dr com.apple.quarantine .
chmod +x clip-setup.command clip-customize.command clip-start.command clip-add-agent.command clip-uninstall.command
```

### Or run it from Terminal

```
node bin/quickclip.mjs setup
node bin/quickclip.mjs setup --mode advanced
node bin/quickclip.mjs customize
node bin/quickclip.mjs uninstall
```

MIT licence, see `LICENSE`.
