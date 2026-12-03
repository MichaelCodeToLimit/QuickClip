// The agent types Paperclip can run (see docs/paperclip-api.md) and what each one needs before it is offered.
import path from 'node:path';
import { getText } from './ui.mjs';
import { findExe, isSafeArg } from './pc.mjs';

const local = (key, label, type, exe) => ({ key, label, type, kind: 'local', exe });
export const ADAPTERS = [
  local('claude', 'Claude Code', 'claude_local', 'claude'),
  local('codex', 'Codex', 'codex_local', 'codex'),
  local('gemini', 'Gemini CLI', 'gemini_local', 'gemini'),
  local('cursor', 'Cursor Agent', 'cursor', 'cursor-agent'),
  local('opencode', 'OpenCode', 'opencode_local', 'opencode'),
  local('pi', 'Pi', 'pi_local', 'pi'),
  local('hermes', 'Hermes Agent', 'hermes_local', 'hermes'),
  local('grok', 'Grok Build', 'grok_local', 'grok'),
  local('kimi', 'Kimi Code', 'kimi_local', 'kimi'),
  { key: 'openclaw', label: 'OpenClaw (remote gateway)', type: 'openclaw_gateway', kind: 'ws' },
  { key: 'process', label: 'Custom command', type: 'process', kind: 'process' },
  { key: 'http', label: 'Webhook (HTTP)', type: 'http', kind: 'http' },
];
export const adapterByKey = (key) => ADAPTERS.find((a) => a.key === key);

// -> { available, why }. Local agents need their program installed; the other kinds need nothing on this PC.
export function detect(a) {
  if (a.kind !== 'local' || findExe(a.exe)) return { available: true, why: '' };
  return { available: false, why: getText(`${a.label} is not installed (the command "${a.exe}" was not found). Install it, then run QuickClip again.`) };
}

const BAD = 'That text is not allowed (it contains one of & | % < > ^ or a backtick).';
// Turns the answers into Paperclip's adapterConfig. -> { config } or { error }
// assumption: config keys are cwd/model (local), command/args (process) and url (http, gateway); unknown keys would be
// rejected by Paperclip's own validation, which hireAgent reports.
// Windows: Paperclip's default engine for local agents (ACP) failed to start them in a real test with "ACP agent exited before
// initialize completed (exit=1)" (Paperclip issues #9941 and #5932). Its docs: engine "cli" is "always the classic Claude CLI" /
// "classic Codex CLI" and skips ACP. Documented for claude_local and codex_local only, so only those get it.
// CLIP_PLATFORM overrides the platform (tests).
export const CLI_ENGINE_TYPES = ['claude_local', 'codex_local'];
export const wantsCliEngine = (type) => (process.env.CLIP_PLATFORM || process.platform) === 'win32' && CLI_ENGINE_TYPES.includes(type);

export function buildAdapterConfig(a, answers = {}) {
  const get = (k) => String(answers[k] ?? '').trim();
  const unsafe = Object.values(answers).some((v) => typeof v === 'string' && !isSafeArg(v));
  if (unsafe) return { error: getText(BAD) };
  if (a.kind === 'local') {
    const cwd = get('cwd'); const model = get('model');
    if (!cwd) return { error: getText('Choose a work folder for this agent.') };
    if (!path.isAbsolute(cwd)) return { error: getText('Give the full path of the folder (for example C:\\Users\\you\\work).') };
    return { config: { cwd, ...(model ? { model } : {}), ...(wantsCliEngine(a.type) ? { engine: 'cli' } : {}) } };
  }
  if (a.kind === 'process') {
    const tokens = get('command').split(/\s+/).filter(Boolean);
    if (!tokens.length) return { error: getText('Type the command to run.') };
    return { config: { command: tokens[0], args: tokens.slice(1) } };
  }
  const url = get('url');
  const re = a.kind === 'ws' ? /^wss?:\/\/\S+$/i : /^https?:\/\/\S+$/i;
  if (!re.test(url)) return { error: getText(a.kind === 'ws' ? 'The address must start with ws:// or wss://.' : 'The address must start with http:// or https://.') };
  return { config: { url } };
}
