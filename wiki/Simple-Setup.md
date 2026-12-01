# Simple Setup

About six screens:

1. **Checks.** Node.js 24.11 or newer; a note if your npm points somewhere other than the public registry. If something else is using Paperclip's port (3100), it stops. If Paperclip is already running, it asks to stop it for a safe backup.
2. **Company.** Its name (1 to 60 characters; no `& | % < > ^` or backtick).
3. **Agents.** For each: the kind, a name, a role (a menu of the roles Paperclip accepts; the first agent defaults to `ceo`, the others to `engineer`, so pressing Enter keeps the default), and a command or address for custom, webhook and gateway agents. Local agents work in `~/paperclip-agents/<name>`.
4. **Summary and one confirm.**
5. **Install and create.** Your Paperclip data is backed up, Paperclip is installed and started, QuickClip signs in (local mode only), then creates the company and agents.
6. **Proof.** Each agent is woken once: `woke OK`, `waiting for approval`, or the reason it failed. If any failed, the exit code is 1; the agents still exist.

Finally it prints the address to open (`http://localhost:3100`).
