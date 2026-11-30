# Agent Types

QuickClip offers every adapter Paperclip documents. Paperclip's own web form cannot add the last three.

| You pick | Paperclip type | Needs on this PC |
|---|---|---|
| Claude Code | `claude_local` | the `claude` command |
| Codex | `codex_local` | `codex` |
| Gemini CLI | `gemini_local` | `gemini` |
| Cursor Agent | `cursor` | `cursor-agent` |
| OpenCode | `opencode_local` | `opencode` |
| Pi | `pi_local` | `pi` |
| Hermes Agent | `hermes_local` | `hermes` |
| Grok Build | `grok_local` | `grok` |
| Kimi Code | `kimi_local` | `kimi` |
| OpenClaw (remote gateway) | `openclaw_gateway` | the gateway address (`ws://` or `wss://`) |
| Custom command | `process` | the command to run |
| Webhook (HTTP) | `http` | the address (`http://` or `https://`) |

A kind that needs a program you do not have is shown as "not installed" and cannot be picked.

Which settings each kind accepts (`cwd`, `model`, `command`/`args`, `url`) comes from Paperclip's documentation and is an assumption until tested on a real Paperclip. Keys such as API keys are never asked for: agents use the ones already in your environment.
