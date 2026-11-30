#!/usr/bin/env node
// Fake `paperclipai` and harness CLIs for tests. Usage: fake-clip.mjs <paperclipai|claude|codex|gemini|...> <args...>
// Behaviour comes from docs/paperclip-api.md (docs only; never run against a real Paperclip).
// Env: STUB_LOG, CLIP_PORT, STUB_E404, STUB_FAIL_ONBOARD, STUB_PENDING, STUB_WAKE_FAIL, STUB_AUTH_FAIL,
//      STUB_NO_HEALTH, STUB_TESTDRIVE_FAIL
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const [prog, ...args] = process.argv.slice(2);
const env = process.env;
const home = env.USERPROFILE || env.HOME || '.';
const root = path.join(home, '.paperclip');
const inst = path.join(root, 'instances', 'default');
const stateFile = path.join(root, 'fake-state.json');
const pidFile = path.join(root, 'fake-server.pid');
const port = Number(env.CLIP_PORT || 3100);
const log = (l) => { if (env.STUB_LOG) fs.appendFileSync(env.STUB_LOG, l + '\n'); };
const after = (k, alt) => { for (const key of [k, alt]) { const i = args.indexOf(key); if (key && i >= 0) return args[i + 1]; } return undefined; };
const fail = (msg, code = 1) => { process.stderr.write(msg + '\n'); process.exit(code); };
const load = () => (fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : { companies: [], agents: [], n: 0 });
const save = (s) => { fs.mkdirSync(root, { recursive: true }); fs.writeFileSync(stateFile, JSON.stringify(s)); };
const print = (o) => console.log(JSON.stringify(o));

if (prog === '__serve') {
  http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'application/json' }); r.end('{"status":"ok","app":"paperclip"}'); })
    .listen(port, '127.0.0.1');
  setTimeout(() => process.exit(0), 30000);
} else if (prog === 'npm') {
  if (args.join(' ') === 'config get registry') console.log(env.STUB_NPM_REGISTRY || 'https://registry.npmjs.org/');
  process.exit(0);
} else if (prog !== 'paperclipai') {
  // Harness CLIs (claude, codex, gemini, ...): only need to exist on PATH.
  log(`${prog} ${args.join(' ')}`);
  if (args[0] === '--version') console.log(`${prog} 1.0.0`);
  process.exit(0);
} else {
  log(`paperclipai ${args.join(' ')}`);
  startMain();
}

function startServer() {
  if (env.STUB_NO_HEALTH) return;
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '__serve'], { detached: true, stdio: 'ignore', env });
  child.unref();
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(pidFile, String(child.pid));
}

function startMain() {
  const [a, b] = args;
  if (a === '__stop') {
    try { process.kill(Number(fs.readFileSync(pidFile, 'utf8'))); } catch { /* already gone */ }
    process.exit(0);
  }
  if (a === '--version') { console.log('2026.1126.0'); process.exit(0); }
  if (a === 'onboard') {
    if (env.STUB_E404 && !after('--registry') && !env.npm_config_registry) fail('npm error code E404\nnpm error 404 Not Found - GET https://npm.pkg.github.com/paperclipai');
    if (env.STUB_FAIL_ONBOARD) fail('onboard failed');
    fs.mkdirSync(path.join(inst, 'secrets'), { recursive: true });
    if (!fs.existsSync(path.join(inst, 'config.json'))) fs.writeFileSync(path.join(inst, 'config.json'), '{"mode":"local_trusted"}');
    if (!fs.existsSync(path.join(inst, 'secrets', 'master.key'))) fs.writeFileSync(path.join(inst, 'secrets', 'master.key'), 'FAKE-KEY');
    if (args.includes('--yes')) {
      // Real Paperclip: `onboard --yes` runs the server in this process and never exits. STUB_ONBOARD_BLOCKS mimics that.
      if (env.STUB_ONBOARD_BLOCKS) {
        http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'application/json' }); r.end('{"status":"ok","app":"paperclip"}'); }).listen(port, '127.0.0.1');
        console.log('Server startup recovery complete');
        setTimeout(() => process.exit(0), 30000);
        return;
      }
      startServer();
    }
    console.log('Paperclip is ready');
    process.exit(0);
  }
  if (a === 'run') { startServer(); process.exit(0); }
  if (a === 'doctor' || a === 'configure') process.exit(0);
  if (a === 'test-drive') { if (env.STUB_TESTDRIVE_FAIL) fail('test-drive failed'); console.log('test-drive ok'); process.exit(0); }
  if (a === 'db:backup') { if (env.STUB_DB_BACKUP_FAIL) fail('Backup failed.\nconnect ECONNREFUSED 127.0.0.1:54329'); console.log('backup written'); process.exit(0); }
  if (a === 'auth' && b === 'whoami') { if (env.STUB_AUTH_FAIL) fail('not authenticated'); print({ userId: 'local-board' }); process.exit(0); }

  const s = load();
  if (a === 'company' && b === 'create') {
    const p = JSON.parse(after('--payload-json') || '{}');
    const c = { id: `co-${++s.n}`, ...p }; s.companies.push(c); save(s); print(c); process.exit(0);
  }
  if (a === 'company' && b === 'list') { print(s.companies); process.exit(0); }
  if (a === 'agent') {
    const co = after('-C', '--company-id');
    if (b === 'create' || b === 'hire') {
      const p = JSON.parse(after('--payload-json') || '{}');
      const ag = { id: `ag-${++s.n}`, companyId: co, status: env.STUB_PENDING ? 'pending_approval' : 'active', ...p };
      s.agents.push(ag); save(s); print(ag); process.exit(0);
    }
    if (b === 'list') { print(s.agents.filter((x) => x.companyId === co)); process.exit(0); }
    if (b === 'get') { const g = s.agents.find((x) => x.id === args[2]); if (!g) fail('not found'); print(g); process.exit(0); }
    if (b === 'approve') { const g = s.agents.find((x) => x.id === args[2]); if (g) g.status = 'active'; save(s); process.exit(0); }
    if (b === 'update') { const g = s.agents.find((x) => x.id === args[2]); if (!g) fail('not found'); Object.assign(g, JSON.parse(after('--payload-json') || '{}')); save(s); print(g); process.exit(0); }
    if (b === 'delete') { if (!args.includes('--yes')) fail('refusing without --yes'); s.agents = s.agents.filter((x) => x.id !== args[2]); save(s); process.exit(0); }
    if (b === 'wake') {
      if (env.STUB_WAKE_FAIL) fail('adapter environment check failed: harness not logged in');
      // Real Paperclip (2026.1117.0, Windows): waking a local CLI agent crashed the server. STUB_CRASH_ON_WAKE mimics that.
      const g = s.agents.find((x) => x.id === args[2]);
      if (env.STUB_CRASH_ON_WAKE && g && /_local$/.test(g.adapterType || '')) { try { process.kill(Number(fs.readFileSync(pidFile, 'utf8'))); } catch { /* already gone */ } }
      print({ ok: true }); process.exit(0);
    }
  }
  fail(`unknown command: ${args.join(' ')}`, 2);
}
