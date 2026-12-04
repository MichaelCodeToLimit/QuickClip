import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const NODE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const FAKES = path.resolve(NODE_ROOT, '..', 'fakes');
const ORIG = { ...process.env };

export function setupEnv() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'clip-'));
  const home = path.join(tmp, 'h h');
  fs.mkdirSync(home, { recursive: true });
  Object.assign(process.env, {
    CLIP_TEST: '1', USERPROFILE: home, HOME: home,
    CLIP_HOME: path.join(tmp, 'c h'), CLIP_BACKUP_ROOT: path.join(tmp, 'backups'), CLIP_AUTOSTART_DIR: path.join(tmp, 'autostart'),
    STUB_LOG: path.join(tmp, 'stub.log'),
    PATH: FAKES + path.delimiter + ORIG.PATH,
    CLIP_TEST_TIMEOUT: '6', CLIP_WAKE_WATCH: '2', CLIP_CLAIM_WAIT: '3',
    // Never look at (or stop) a real Paperclip on this machine: use an unused port unless a test picks its own.
    CLIP_PORT: String(30000 + Math.floor(Math.random() * 20000)),
  });
  fs.writeFileSync(process.env.STUB_LOG, '');
  for (const k of ['STUB_E404', 'STUB_FAIL_ONBOARD', 'STUB_PENDING', 'STUB_WAKE_FAIL', 'STUB_WAKE_FAIL_ONCE', 'STUB_AUTH_FAIL', 'STUB_NO_HEALTH', 'STUB_ONBOARD_BLOCKS', 'STUB_DB_BACKUP_FAIL', 'STUB_CRASH_ON_WAKE', 'STUB_LOGIN_FAIL', 'STUB_NO_CLAIM', 'STUB_TS_LOGGED_OUT', 'STUB_SAVED_USER_NO_ACCESS', 'STUB_NOT_OWNER', 'PAPERCLIP_BIND', 'CLIP_PLATFORM', 'CLIP_CONF', 'CLIP_LANG', 'CLIP_ROOT',
    'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY']) delete process.env[k];
  return { tmp, home };
}

export function restoreEnv(tmp) {
  for (const k of Object.keys(process.env)) if (!(k in ORIG)) delete process.env[k];
  Object.assign(process.env, ORIG);
  // Programs QuickClip starts now run in the home folder (so they do not lock the QuickClip folder); give a just-stopped one a moment to let go.
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
}

export const stubLog = () => fs.readFileSync(process.env.STUB_LOG, 'utf8');

// Runs `node bin/quickclip.mjs ...args` with the given stdin text.
export function runCli(args, answers = '', { noTestMode = false } = {}) {
  return new Promise((resolve) => {
    const env = { ...process.env };
    if (noTestMode) delete env.CLIP_TEST;
    const child = spawn(process.execPath, [path.join(NODE_ROOT, 'bin', 'quickclip.mjs'), ...args], { env, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => resolve({ code, out }));
    child.stdin.end(answers);
  });
}

export function mkAgent(name, model) {
  const dir = path.join(process.env.CLIP_HOME, 'agents');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${name}.conf`), `NAME=${name}\nMODEL=${model}\nCHANNEL=terminal\nMODE=simple\n`);
}
export function confOf(name, key) {
  const f = path.join(process.env.CLIP_HOME, 'agents', `${name}.conf`);
  const hit = fs.readFileSync(f, 'utf8').split('\n').filter((l) => l.startsWith(key + '='));
  return hit.length ? hit[hit.length - 1].slice(key.length + 1) : '';
}