# Paperclip's Command Line (CLI)

Paperclip has its own command-line tool, `paperclipai`. It can do everything the web page can, from a terminal: useful for scripts, automation, or working without a browser. This page is a short map of it, taken from [Paperclip's CLI reference](https://docs.paperclip.ing/reference/cli/overview/), which lists every option.

> **QuickClip's own Paperclip Terminal is simpler.** For quick everyday control (start, stop, restart, pause, wake, backup) use the terminal that comes with QuickClip: see [Customise Tool, Paperclip Terminal](Customise-Tool#paperclip-terminal).

## How to run it

QuickClip does not install `paperclipai` globally, so put `npx` in front:

```powershell
npx paperclipai company list
```

If you installed it yourself (`npm install -g paperclipai`), just type `paperclipai ...`. Add `--json` to most commands for output a script can read, and `--help` to any command to see its options.

The CLI finds your Paperclip at `http://localhost:3100` by itself. In Paperclip's normal local mode it signs itself in; in login mode, sign in once with `npx paperclipai auth login`.

## Setting up and running Paperclip

| Command | What it does |
|---|---|
| `onboard` | First-time setup of a Paperclip instance (QuickClip runs this for you). |
| `run` | Start Paperclip. |
| `doctor` / `doctor --repair` | Check the installation for problems, and fix what it can. |
| `configure` | Change instance settings (for example `configure --section ...`). |
| `env` | Show the settings Paperclip is using. |
| `db:backup` | Back up the database. |
| `auth login` / `auth whoami` | Sign in the CLI, or show who it is signed in as. |
| `connect` | A step-by-step wizard to connect the CLI and save a profile. |

## Your company and team

| Command | What it does |
|---|---|
| `company list` / `get` / `create` / `update` / `delete` | Manage companies. |
| `company export` / `company import` | Copy a company's setup to a file and bring it into another Paperclip. |
| `agent list` / `get` / `create` / `update` | See and change agents. |
| `agent hire` / `agent approve` | Hire through an approval, and approve a pending hire. |
| `agent pause` / `resume` / `terminate` / `delete` | Stop or remove an agent. |
| `agent wake` | Wake an agent now (what QuickClip's test does). |
| `agent local-cli <agent>` | Let Claude Code or Codex on your own computer work **as** that agent: it creates a key and installs Paperclip skills. |
| `project ...` / `goal ...` | Manage projects and goals. |

## Work, approvals and money

| Command | What it does |
|---|---|
| `issue list` / `get` / `create` / `update` / `delete` | Tasks. Also `issue comment`, `issue attachment`, `issue label`, `issue checkout`. |
| `approval list` / `get` / `approve` / `reject` / `request-revision` | Your approvals queue. |
| `run list` / `get` / `live` / `log` / `events` / `cancel` | Watch an agent's runs (heartbeats) and read their logs. |
| `heartbeat run` | Start a heartbeat for an agent. |
| `routine list` / `create` / `run` / `trigger` | Scheduled and webhook-started work. `routines disable-all` stops them all. |
| `dashboard get` | The dashboard numbers in your terminal. |
| `activity ...` | The activity log. |
| `cost summary` / `budget overview` / `budget agent` / `budget company` | Spending and budget limits. |

## More

`workspace`, `adapter`, `skills`, `secrets`, `plugin`, `asset`, `access` and `token` (API keys) each have their own page in [Paperclip's CLI reference](https://docs.paperclip.ing/reference/cli/overview/).

## A few examples

```powershell
npx paperclipai company list
npx paperclipai agent list --company-id <company-id>
npx paperclipai approval list --company-id <company-id>
npx paperclipai run live -C <company-id>
npx paperclipai doctor
```

Replace `<company-id>` with your company's id: `company list` shows it, and QuickClip saves it as `COMPANY_ID` in `~/.quickclip/quickclip.conf`. Options can change between Paperclip versions; `--help` on your installed version is the final word.
