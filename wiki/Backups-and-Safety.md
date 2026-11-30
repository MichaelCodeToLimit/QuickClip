# Backups and Safety

- Before setup changes anything, `~/.paperclip/instances/default` is copied to `~/.quickclip/backups/<time>-<id>/instance` (or a `none` marker if there was no instance). If setup fails or you press Ctrl+C, the copy is restored (Ctrl+C restore is not tested; see [What Is Verified](What-Is-Verified)).
- A running Paperclip is stopped first, because its embedded database can not be copied safely while it runs.
- Backups can contain Paperclip's master key. Keep them private and do not upload them.
- Text with `& | % < > ^` or a backtick is refused, because Windows shells treat those characters specially.
- QuickClip never reads, stores or forwards API keys or tokens.
- Only a process whose command line mentions `paperclip` is ever stopped.
