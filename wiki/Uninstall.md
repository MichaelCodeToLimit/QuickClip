# Uninstall

Run `clip-uninstall`. You get three choices:

1. **Remove everything.** Deletes the `default` Paperclip instance (database, files, master key) and QuickClip's own files. You answer one yes/no question (the default is no). Paperclip is stopped and the instance is copied to `~/.quickclip/backups` first; the path is printed. Delete that copy yourself when you are sure.
2. **Only stop Paperclip and remove its background service.** Keeps all your companies, agents and data.
3. **Cancel.** Nothing changes.

"Remove everything" also removes the Start-menu and Desktop shortcuts setup made (PowerShell edition). Both of the first two choices also remove the sign-in start-up entry that setup can create (see Troubleshooting, "Paperclip is offline").

QuickClip does not remove Paperclip's program or `~/.paperclip/cli`. To remove a managed install, run `paperclipai uninstall`.
