# Uninstall

Run `clip-uninstall`.

- **Stop Paperclip and remove its background service.** Keeps all your companies, agents and data.
- **Reset Paperclip.** Deletes the `default` instance (database, files, master key) and QuickClip's own files. You must type `default` to confirm. Paperclip is stopped and the instance is copied to `~/.quickclip/backups` first; the path is printed. Delete that copy yourself when you are sure.

QuickClip does not remove Paperclip's program or `~/.paperclip/cli`. To remove a managed install, run `paperclipai uninstall`.
