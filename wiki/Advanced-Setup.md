# Advanced Setup

Everything in [Simple Setup](Simple-Setup), plus:

- **Who can reach Paperclip.** Only "this computer" works in v0.1. The network and Tailscale choices explain why they are not available yet (they need a browser sign-in) and ask again.
- **Version.** `latest`, `canary`, or an exact version such as `2026.609.0`, used when QuickClip runs Paperclip through `npx`.
- **Background service.** Keeps Paperclip running and starts it when you sign in (Paperclip's own `--install-service`).
- **Board approval.** New agents are sent as hire requests that wait for approval in Paperclip, instead of being created at once. They are shown as pending and are not tested until approved.
- **Per agent:** the work folder and a model.

**Background service:** Paperclip does not support running as a service on Windows, so QuickClip does not offer it there. On Mac and Linux it is offered (Paperclip's own `--install-service`; not yet verified on a real Paperclip).
