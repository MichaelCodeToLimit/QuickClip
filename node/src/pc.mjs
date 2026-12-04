// Everything that touches `paperclipai` lives here (see docs/paperclip-api.md). We drive Paperclip's own CLI with --json.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { getText, userHome, isPlain, say } from './ui.mjs';
import { agentsDir } from './conf.mjs';

const WIN = process.platform === 'win32';
let current = null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// On Windows the CLI is a .cmd shim and needs a shell, so refuse characters cmd.exe treats specially.
// shortcut: text with & | % < > ^ ` is refused rather than escaped, upgrade if users need those characters in names.
export function isSafeArg(a) { return !/[%&|<>^`\r\n]/.test(a); }
// Windows command-line quoting (MSVCRT rules): double backslashes that precede a quote, escape the quote itself.
export function quoteWin(a) {
  if (a !== '' && /^[\w@+=:,./\\-]+$/.test(a)) return a;
  let s = '"'; let bs = 0;
  for (const ch of a) {
    if (ch === '\\') { bs++; continue; }
    s += ch === '"' ? '\\'.repeat(bs * 2 + 1) + '"' : '\\'.repeat(bs) + ch;
    bs = 0;
  }
  return s + '\\'.repeat(bs * 2) + '"';
}

function start(cmd, args, stdio, env) {
  // cwd = home: a long-running Paperclip must not keep the QuickClip folder open (it could not be deleted or moved).
  const opts = { stdio, windowsHide: true, cwd: userHome(), ...(env ? { env: { ...process.env, ...env } } : {}) };
  if (WIN) {
    for (const a of args) if (!isSafeArg(a)) throw new Error(`Unsafe argument: ${a}`);
    return spawn([cmd, ...args.map(quoteWin)].join(' '), { ...opts, shell: true });
  }
  return spawn(cmd, args, { ...opts, detached: true });
}
function killTree(child) {
  try {
    if (WIN) spawnSync('taskkill', ['/T', '/F', '/PID', String(child.pid)], { stdio: 'ignore' });
    else process.kill(-child.pid, 'SIGKILL');
  } catch { /* already gone */ }
}
export function abortCurrent() { if (current) killTree(current); }

export function findExe(name) {
  const exts = WIN ? (process.env.PATHEXT || '.EXE;.CMD').split(';') : [''];
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    for (const e of exts) { const f = path.join(dir, name + e); if (fs.existsSync(f)) return f; }
  }
  return null;
}

// -> { code, out, timedOut }; code 124 on timeout
export function runCapture(cmd, args, timeoutSec = 60, env) {
  return new Promise((resolve) => {
    let done = false; let buf = ''; let timedOut = false;
    const finish = (r) => { if (!done) { done = true; clearTimeout(timer); resolve(r); } };
    let child;
    try { child = start(cmd, args, ['ignore', 'pipe', 'pipe'], env); } catch (e) { return resolve({ code: 127, out: String(e.message), timedOut: false }); }
    child.stdout.on('data', (d) => (buf += d)); child.stderr.on('data', (d) => (buf += d));
    const timer = setTimeout(() => { timedOut = true; killTree(child); finish({ code: 124, out: buf, timedOut: true }); }, timeoutSec * 1000);
    child.on('error', (e) => finish({ code: 127, out: String(e), timedOut: false }));
    child.on('close', (code) => finish({ code: timedOut ? 124 : code ?? 1, out: buf, timedOut }));
  });
}
// Runs attached to the console so the tool's own prompts work. -> true on exit code 0
export function runInherit(cmd, args) {
  return new Promise((resolve) => {
    let child;
    try { child = start(cmd, args, [isPlain() ? 'ignore' : 'inherit', 'inherit', 'inherit']); } catch { return resolve(false); }
    current = child;
    child.on('error', () => { current = null; resolve(false); });
    child.on('close', (code) => { current = null; resolve(code === 0); });
  });
}

// ---- the server
export const port = () => Number(process.env.CLIP_PORT || 3100);
export const baseUrl = () => `http://localhost:${port()}`;
function httpGet(p, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const r = http.get({ host: '127.0.0.1', port: port(), path: p, timeout: timeoutMs }, (res) => {
      let body = ''; res.on('data', (d) => (body += d)); res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    r.on('error', () => resolve(null)); r.on('timeout', () => { r.destroy(); resolve(null); });
  });
}
// Does anything answer HTTP on the Paperclip port?
export async function serverUp() { return !!(await httpGet('/api/health')); }
// Does it look like Paperclip? assumption: /api/health answers 200 with a JSON object (docs name the endpoint, not its body).
export async function isPaperclip() {
  const r = await httpGet('/api/health');
  if (!r || r.status !== 200) return false;
  try { const j = JSON.parse(r.body); return !!j && typeof j === 'object'; } catch { return false; }
}
async function waitFor(fn, sec) { for (let i = 0; i < sec; i++) { if (await fn()) return true; await sleep(1000); } return !!(await fn()); }

// ---- running paperclipai: an installed `paperclipai` if there is one, else npx.
const cli = () => (findExe('paperclipai') ? { cmd: 'paperclipai', pre: [] } : { cmd: 'npx', pre: ['--yes', `paperclipai@${process.env.CLIP_PC_VERSION || 'latest'}`] });
export async function pcRun(args, timeoutSec = 120, env) {
  const c = cli();
  const r = await runCapture(c.cmd, [...c.pre, ...args], timeoutSec, env);
  // Seen on a real PC: login was turned off again, but `paperclipai` still used the sign-in saved while it was on (auth.json).
  // That account is valid but not a member of the company, so Paperclip answered "API error 403: User does not have access to
  // this company". In the local mode the saved sign-in is not needed: set it aside (a copy is kept) and try once more.
  if (r.code !== 0 && /does not have access to this company/i.test(r.out) && getDeploymentMode() !== 'authenticated' && dropStaleCredential()) {
    say('An old saved sign-in (from when the login was on) was set aside, so QuickClip works as this computer again (a copy is kept as auth.json.quickclip-old).');
    return runCapture(c.cmd, [...c.pre, ...args], timeoutSec, env);
  }
  return r;
}
// -> { ok, data, out }; parses the JSON the command printed (anything before/after it is ignored)
export async function pcJson(args, timeoutSec = 120) {
  const r = await pcRun(args, timeoutSec);
  const open = r.out.search(/[[{]/); const close = Math.max(r.out.lastIndexOf('}'), r.out.lastIndexOf(']'));
  let data;
  try { if (open >= 0 && close > open) data = JSON.parse(r.out.slice(open, close + 1)); } catch { /* not JSON */ }
  return { ok: r.code === 0 && data !== undefined, data, out: r.out };
}
const lastLine = (out) => (out.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).pop() || getText('failed')).slice(0, 200);
// First string anywhere in value that cmd.exe could misread, or null.
function unsafeIn(v) {
  if (typeof v === 'string') return isSafeArg(v) ? null : v;
  if (v && typeof v === 'object') for (const x of Object.values(v)) { const bad = unsafeIn(x); if (bad) return bad; }
  return null;
}
const refuse = (bad) => ({ ok: false, out: `${getText('This text is not allowed (it contains one of & | % < > ^ or a backtick)')}: ${bad.slice(0, 40)}` });

// Installs/configures Paperclip and starts it. Real `onboard --yes` keeps running as the server and never exits (seen on
// paperclipai 2026.1117.0), so it is started detached with its output in a log file. We return as soon as the server
// answers, or when onboard exits (ok only on exit code 0). -> { ok, e404, out }
export async function onboard({ registry, service = false } = {}) {
  const c = cli();
  const log = path.join(os.tmpdir(), `quickclip-onboard-${process.pid}-${Date.now()}.log`);
  const fd = fs.openSync(log, 'w');
  let child; let exit = null;
  try { child = start(c.cmd, [...c.pre, 'onboard', '--yes', service ? '--install-service' : '--no-install-service'], ['ignore', fd, fd], registry ? { npm_config_registry: registry } : undefined); }
  catch (e) { fs.closeSync(fd); return { ok: false, e404: false, out: String(e.message) }; }
  fs.closeSync(fd);
  child.on('error', () => { exit = { code: 127 }; });
  child.on('close', (code) => { exit = { code: code ?? 1 }; });
  const deadline = Date.now() + (Number(process.env.CLIP_ONBOARD_WAIT) || 600) * 1000;
  let ok = false;
  while (Date.now() < deadline) {
    if (exit) { ok = exit.code === 0; break; }
    if (await isPaperclip()) { ok = true; break; }
    await sleep(700);
  }
  if (!exit && !ok) killTree(child); // gave up waiting
  if (child.unref) child.unref();
  let out = ''; try { out = fs.readFileSync(log, 'utf8'); } catch { /* unreadable log */ }
  if (exit) try { fs.rmSync(log, { force: true }); } catch { /* still in use */ }
  return { ok, e404: /E404/.test(out), out };
}
// Settings the Tailscale item saves in QuickClip's settings, handed to Paperclip on every start (start script, start at sign-in):
//   BIND  -> PAPERCLIP_BIND (Paperclip's docs: loopback | lan | tailnet | custom)
//   HOSTS -> PAPERCLIP_ALLOWED_HOSTNAMES (comma-separated; the names Paperclip accepts besides localhost)
// An environment setting, not `paperclipai allowed-hostname`: that command failed on a real Windows PC with "EPERM: operation not
// permitted, fsync" while writing Paperclip's config. -> {} when nothing is saved
export function serverEnv() {
  let t = ''; try { t = fs.readFileSync(path.join(path.dirname(agentsDir()), 'quickclip.conf'), 'utf8'); } catch { return {}; }
  const env = {};
  const bind = t.match(/^BIND=([a-z]+)\s*$/m); if (bind) env.PAPERCLIP_BIND = bind[1];
  const hosts = t.match(/^HOSTS=([a-z0-9.,-]+)\s*$/m); if (hosts) env.PAPERCLIP_ALLOWED_HOSTNAMES = hosts[1];
  return env;
}
// Tailscale on this computer: on PATH, or (outside tests) its usual Windows place. -> a command QuickClip can run, or ''
export function tailscaleExe() {
  const onPath = findExe('tailscale');
  if (onPath) return onPath;
  const win = 'C:\\Program Files\\Tailscale\\tailscale.exe';
  return WIN && !process.env.CLIP_TEST && fs.existsSync(win) ? `"${win}"` : '';
}
// This computer's Tailscale name (MagicDNS), e.g. my-pc.tail1234.ts.net. -> '' when Tailscale is not signed in
export async function tailscaleName(exe) {
  const r = await runCapture(exe, ['status', '--json'], 20);
  if (r.code !== 0) return '';
  try { return String(JSON.parse(r.out).Self?.DNSName || '').replace(/\.$/, '').toLowerCase(); } catch { return ''; }
}
// The command line that starts Paperclip (used by the sign-in auto-start entry).
export function startCommandLine() { const c = cli(); return [c.cmd, ...c.pre, 'run'].join(' '); }
// Makes sure the server answers. Starts `paperclipai run` hidden and detached if it does not. -> boolean
// opts.log: a file that receives Paperclip's output (it prints its one-time board-claim link at start-up, only to its log).
export async function startServer(waitSec = Number(process.env.CLIP_WAIT || 60), { log } = {}) {
  if (await serverUp()) return true;
  try {
    const c = cli();
    if (log) { fs.mkdirSync(path.dirname(log), { recursive: true }); fs.writeFileSync(log, '', { mode: 0o600 }); }
    let child;
    const saved = serverEnv(); // e.g. reachable from your Tailscale devices
    const env = Object.keys(saved).length ? saved : undefined;
    if (log) {
      // Same way onboard keeps its output: file handles on the shared start() helper. (A detached shell process on Windows loses them.)
      const fd = fs.openSync(log, 'a');
      try { child = start(c.cmd, [...c.pre, 'run'], ['ignore', fd, fd], env); } finally { fs.closeSync(fd); }
    } else if (WIN) child = spawn([c.cmd, ...c.pre, 'run'].join(' '), { shell: true, detached: true, stdio: 'ignore', windowsHide: true, cwd: userHome(), env: { ...process.env, ...env } });
    else child = spawn(c.cmd, [...c.pre, 'run'], { detached: true, stdio: 'ignore', cwd: userHome(), env: { ...process.env, ...env } });
    child.on('error', () => {}); child.unref();
  } catch { return false; }
  return waitFor(serverUp, waitSec);
}
export const serverLogPath = () => path.join(path.dirname(agentsDir()), 'server.log');
// The one-time link Paperclip prints (to its log) when the only admin is still the local placeholder:
//   http://localhost:3100/board-claim/<token>?code=<code>. Signing in there and pressing Claim makes that account the instance
//   admin and an active owner of every existing company. -> the link, or '' when none shows up within waitSec.
export async function readBoardClaimUrl(log, waitSec = Number(process.env.CLIP_CLAIM_WAIT || 20)) {
  const end = Date.now() + waitSec * 1000;
  do {
    let t = ''; try { t = fs.readFileSync(log, 'utf8'); } catch { /* not written yet */ }
    const m = t.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').match(/https?:\/\/[^\s"']+\/board-claim\/[^\s"']+\?code=[^\s"']+/);
    if (m) return m[0];
    await sleep(500);
  } while (Date.now() < end);
  return '';
}

// Watches the server for `sec` seconds. -> false as soon as it stops answering (two misses in a row), true if it kept answering.
export async function watchServer(sec) {
  const end = Date.now() + sec * 1000; let misses = 0;
  while (Date.now() < end) {
    if (await serverUp()) misses = 0; else if (++misses >= 2) return false;
    await sleep(800);
  }
  return serverUp(); // one last look, in case a short watch only fit one miss
}

async function listenerPid(p) {
  if (WIN) {
    const r = await runCapture('netstat', ['-ano', '-p', 'tcp'], 20);
    for (const l of r.out.split(/\r?\n/)) {
      const m = l.match(/^\s*TCP\s+\S+:(\d+)\s+\S+\s+LISTENING\s+(\d+)/i);
      if (m && Number(m[1]) === p) return Number(m[2]);
    }
    return 0;
  }
  const r = await runCapture('lsof', ['-ti', `tcp:${p}`, '-sTCP:LISTEN'], 20);
  return Number(r.out.split(/\s+/).find((x) => /^\d+$/.test(x)) || 0);
}
async function commandLineOf(pid) {
  const r = WIN ? await runCapture('powershell', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`], 30)
    : await runCapture('ps', ['-p', String(pid), '-o', 'command='], 20);
  return r.out;
}
// Stops the server. Only a process whose command line mentions paperclip is ever stopped (CLIP_PROC_MATCH for tests).
// -> boolean (it is down)
export async function stopServer() {
  if (!(await serverUp())) return true;
  await pcRun(['service', 'stop'], 60); // best effort; assumption: the service subcommands are `service stop|status|install`
  if (!(await serverUp())) return true;
  const pid = await listenerPid(port());
  if (pid && pid !== process.pid) {
    if (new RegExp(process.env.CLIP_PROC_MATCH || 'paperclip', 'i').test(await commandLineOf(pid))) {
      if (WIN) spawnSync('taskkill', ['/T', '/F', '/PID', String(pid)], { stdio: 'ignore' });
      else { try { process.kill(pid, 'SIGTERM'); } catch { /* gone */ } }
    }
  }
  return waitFor(async () => !(await serverUp()), 10);
}

// ---- company and agents (control plane). Needs the local_trusted mode that `onboard --yes` sets up.
export const whoami = async () => (await pcJson(['auth', 'whoami', '--json'], 60)).ok;
// An earlier `auth login` leaves a token for this address in ~/.paperclip/auth.json. A fresh local Paperclip does not know it and
// answers 401 "Agent token did not verify", so QuickClip's own sign-in fails (seen with real paperclipai 2026.1117.0: whoami works
// without the file, exits 1 with it). Sets that entry aside, keeping the whole original as auth.json.quickclip-old. -> true if dropped
export function dropStaleCredential() {
  const f = path.join(path.dirname(path.dirname(instanceDir())), 'auth.json');
  let j; try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return false; }
  const creds = j && typeof j === 'object' ? j.credentials : null;
  if (!creds || typeof creds !== 'object') return false;
  const mine = Object.keys(creds).filter((k) => { try { const u = new URL(k); return ['localhost', '127.0.0.1'].includes(u.hostname) && Number(u.port || 80) === port(); } catch { return false; } });
  if (!mine.length) return false;
  fs.copyFileSync(f, `${f}.quickclip-old`);
  for (const k of mine) delete creds[k];
  fs.writeFileSync(f, JSON.stringify(j, null, 2), { mode: 0o600 });
  return true;
}
// Signed in, if need be after setting aside a stale saved token (local mode only: in login mode a token is the person's own). -> boolean
export async function ensureSignedIn() {
  if (await whoami()) return true;
  if (getDeploymentMode() === 'authenticated') {
    // Login mode (a normal account with email and password): QuickClip is let in by a one-time approval in the browser.
    say('Paperclip is in login mode, so QuickClip needs a one-time approval. Sign in to Paperclip in your browser, then follow the link below and approve QuickClip:');
    return (await authLogin()) && (await whoami());
  }
  if (!dropStaleCredential()) return false;
  say('An old saved sign-in for this address was set aside (a copy is kept as auth.json.quickclip-old next to it).');
  return whoami();
}
// assumptions: payload {name, issuePrefix} is accepted and the reply has a top-level "id" (docs example shows both).
export async function createCompany({ name }) {
  const bad = unsafeIn(name); if (bad) return refuse(bad);
  const issuePrefix = name.replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase() || 'CO';
  const r = await pcJson(['company', 'create', '--payload-json', JSON.stringify({ name, issuePrefix }), '--json']);
  return { ok: r.ok && typeof r.data.id === 'string', id: r.ok ? r.data.id : '', out: r.out };
}
// governed: true sends a hire request that waits for board approval; otherwise the agent is created right away.
export async function hireAgent(companyId, { name, role, title = '', adapterType, adapterConfig = {}, reason = '', instructions = '', governed = false }) {
  const bad = unsafeIn([companyId, name, role, title, adapterType, adapterConfig, reason, instructions]); if (bad) return refuse(bad);
  // role is Paperclip's fixed list; title is its free-text display title (a custom job title)
  const payload = { name, role, ...(title ? { title } : {}), adapterType, adapterConfig, ...(reason ? { reason } : {}),
    ...(instructions ? { instructionsBundle: { files: { 'AGENTS.md': instructions } } } : {}) };
  const r = await pcJson(['agent', governed ? 'hire' : 'create', '-C', companyId, '--payload-json', JSON.stringify(payload), '--json']);
  const d = r.data || {};
  return { ok: r.ok && typeof d.id === 'string', id: r.ok ? d.id : '', pending: /pending/i.test(String(d.status || '')) || !!d.approval || !!d.approvalId, out: r.out };
}
export async function listAgents(companyId) { const r = await pcJson(['agent', 'list', '-C', companyId, '--json']); return Array.isArray(r.data) ? r.data : []; }
export const approveAgent = async (id) => (await pcRun(['agent', 'approve', id], 60)).code === 0;
// Moves an existing Claude Code / Codex agent on Windows to Paperclip's "cli" engine (see adapters.wantsCliEngine). Sends the agent's
// current settings plus engine, so nothing else changes; an agent whose settings are not readable is left alone. -> true when changed
// Also cleans up hand-made fixes that break on updates (seen on a real PC): `agentCommand` (an ACP-only override, e.g. a full Node path
// to a helper) is dropped, and a `command` pointing into a version-numbered folder (e.g. VS Code's ...\claude-code-2.1.325\claude.exe)
// goes back to the plain program name, which the CLI engine finds on the computer's normal program path.
const VERSIONED_PATH = /[\\/][^\\/]*\d+\.\d+\.\d+[^\\/]*[\\/]/;
export async function ensureCliEngine(agent) {
  const { wantsCliEngine } = await import('./adapters.mjs');
  const cfg = agent && agent.adapterConfig;
  if (!wantsCliEngine(agent?.adapterType) || !cfg || typeof cfg !== 'object' || !cfg.cwd) return false;
  const next = { ...cfg, engine: 'cli' };
  delete next.agentCommand;
  if (typeof next.command === 'string' && VERSIONED_PATH.test(next.command)) next.command = agent.adapterType === 'codex_local' ? 'codex' : 'claude';
  if (JSON.stringify(next) === JSON.stringify(cfg)) return false; // already clean
  const r = await pcRun(['agent', 'update', String(agent.id), '--payload-json', JSON.stringify({ adapterConfig: next }), '--json'], 60);
  return r.code === 0;
}
// Tries to fix a Claude Code / Codex agent whose test failed, before QuickClip shows the error: Paperclip's CLI engine without
// broken paths, then the newest program. `claude update` updates an installed Claude Code; npm installs or updates the rest
// (official packages: @anthropic-ai/claude-code, @openai/codex). -> list of what was done (empty when nothing applied)
export async function repairAgent(companyId, agentId) {
  const a = (await listAgents(companyId)).find((x) => x.id === agentId);
  const pkg = { claude_local: ['claude', '@anthropic-ai/claude-code'], codex_local: ['codex', '@openai/codex'] }[a?.adapterType];
  if (!pkg) return [];
  const done = [];
  if (await ensureCliEngine(a)) done.push(getText("switched to Paperclip's CLI engine"));
  const [exe, name] = pkg;
  const r = exe === 'claude' && findExe('claude') ? await runCapture('claude', ['update'], 300) : await runCapture('npm', ['install', '-g', `${name}@latest`], 600);
  done.push(r.code === 0 ? `${getText('updated')} ${exe}` : `${getText('could not update')} ${exe}: ${lastLine(r.out)}`);
  return done;
}
// Paperclip's own `agent pause <id>` / `agent resume <id>` (its CLI lists them next to approve and terminate). -> boolean
export const setAgentPaused = async (id, paused) => (await pcRun(['agent', paused ? 'pause' : 'resume', id], 60)).code === 0;
export const deleteAgent = async (id) => (await pcRun(['agent', 'delete', id, '--yes'], 60)).code === 0;
// Wakes the agent so the server runs its adapter once. A refusal carries the adapter's own reason. -> { ok, reason }
// A successful wake means "woke OK", not a full task test.
export async function testAgent(companyId, agentId) {
  const r = await pcRun(['agent', 'wake', agentId, '-C', companyId, '--reason', 'QuickClip check'], 120);
  return r.code === 0 ? { ok: true, reason: '' } : { ok: false, reason: lastLine(r.out) };
}

// ---- login mode (Paperclip's "authenticated" mode): an owner account with an email and a password.
// Real paperclipai 2026.1117.0: the mode lives in config.json (server.deploymentMode). `auth bootstrap-ceo` reads that saved
// value, not the PAPERCLIP_DEPLOYMENT_MODE variable, and needs --force because a fresh local instance already has an admin.
export const configFile = (name = 'default') => path.join(instanceDir(name), 'config.json');
export function getDeploymentMode(name = 'default') {
  try { return JSON.parse(fs.readFileSync(configFile(name), 'utf8')).server?.deploymentMode || ''; } catch { return ''; }
}
export function setDeploymentMode(mode, name = 'default') {
  const f = configFile(name); const c = JSON.parse(fs.readFileSync(f, 'utf8'));
  c.server = { ...(c.server || {}), deploymentMode: mode };
  fs.writeFileSync(f, JSON.stringify(c, null, 2));
}
// -> { ok, url, out }: a one-time link where the person types their own email and password
export async function ownerInvite(hours = 24) {
  const r = await pcRun(['auth', 'bootstrap-ceo', '--force', '--expires-hours', String(hours)], 120);
  const m = r.out.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').match(/https?:\/\/\S+\/invite\/\S+/);
  return { ok: !!m, url: m ? m[0] : '', out: r.out };
}
// Browser approval, so QuickClip can sign in once login mode is on. Runs attached to the console. -> boolean
export function authLogin() { const c = cli(); return runInherit(c.cmd, [...c.pre, 'auth', 'login', '--no-browser']); }

// ---- the instance folder (database and master key live here)
export const paperclipRoot = () => path.join(userHome(), '.paperclip');
export const instanceDir = (name = 'default') => path.join(paperclipRoot(), 'instances', name);
const stamp = () => new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
export async function backupInstance(name = 'default') {
  const root = process.env.CLIP_BACKUP_ROOT || path.join(userHome(), '.quickclip', 'backups');
  const dir = path.join(root, `${stamp()}-${process.pid}-${Date.now() % 100000}`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'path.txt'), instanceDir(name) + '\n');
  if (fs.existsSync(instanceDir(name))) fs.cpSync(instanceDir(name), path.join(dir, 'instance'), { recursive: true });
  else fs.writeFileSync(path.join(dir, 'none'), '');
  return dir;
}
export async function restoreInstance(dir) {
  const target = fs.readFileSync(path.join(dir, 'path.txt'), 'utf8').split('\n')[0].trim();
  if (!target) return;
  fs.rmSync(target, { recursive: true, force: true });
  if (!fs.existsSync(path.join(dir, 'none'))) fs.cpSync(path.join(dir, 'instance'), target, { recursive: true });
}
