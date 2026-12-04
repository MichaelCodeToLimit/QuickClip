# Paperclip Basics

QuickClip installs Paperclip and hires your first agents. This section is about **Paperclip itself**: what it is and what you can do in it once it is running. It is a short summary of [Paperclip's own documentation](https://docs.paperclip.ing), which has the full details. QuickClip is not made by the Paperclip team.

Open Paperclip in your browser at **http://localhost:3100** (QuickClip prints the address at the end of setup).

## What Paperclip is

Paperclip is an "org chart for AI agents": you run a small company whose employees are AI agents. You set the goal and the limits; the agents plan the work, do it, and report back.

## The seven ideas

| Idea | In one line |
|---|---|
| **Company** | One goal, a team of agents, a task board and a budget. You can run several companies side by side, kept separate. |
| **Agent** | An AI employee with a role, a manager and a monthly budget. The **CEO** is the first agent and reports to you. |
| **Task** | A ticket assigned to an agent. It moves `backlog → todo → in_progress → in_review → done` (or `blocked` / `cancelled`). |
| **Heartbeat** | A short wake-up when an agent checks its inbox and does a chunk of work. Every run is logged with a full transcript. |
| **Adapter** | What actually runs the agent: Claude Code, Codex, Gemini CLI, OpenCode, Cursor and others. See [Agent Types](Agent-Types). |
| **Budget** | A monthly spending cap. A warning at 80%; at 100% the agent is paused automatically. |
| **Approval** | A checkpoint where Paperclip waits for your sign-off, for example on the CEO's strategy or a new hire. |

## Your first five minutes after setup

1. **Give the company a goal** on its page in Paperclip.
2. **Let the CEO work.** On the CEO's page, use **Run now** (in the **⋯** menu) to start a heartbeat.
3. **Approve the strategy.** The CEO sends its plan to the **Approvals** queue. Approve it, reject it, or ask for changes.
4. **Watch tasks appear** on the **Issues** page, and read what the CEO did under **Agents → CEO → Runs**.

**Costs:** agents use paid AI services. Paperclip's docs suggest planning on $5 to $20 to try it out and $20 to $100 a month for an active company. Set budgets before you let agents run on a timer.

Next: [Running Your Company](Running-Your-Company).
