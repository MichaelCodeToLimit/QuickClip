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
// Real Paperclip keeps the mode in config.json (server.deploymentMode) and reports it on /api/health.
const modeNow = () => { try { return JSON.parse(fs.readFileSync(path.join(inst, 'config.json'), 'utf8')).server?.deploymentMode || 'local_trusted'; } catch { return 'local_trusted'; } };
const healthBody = () => JSON.stringify({ status: 'ok', app: 'paperclip', deploymentMode: modeNow() });
// A sign-in saved by an earlier `auth login` for this address (~/.paperclip/auth.json).
const savedSignIn = () => { try { return Object.keys(JSON.parse(fs.readFileSync(path.join(root, 'auth.json'), 'utf8')).credentials || {}).some((k) => k.endsWith(`:${port}`)); } catch { return false; } };

if (prog === '__serve') {
  http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'application/json' }); r.end(healthBody()); })
    .listen(port, '127.0.0.1');
  setTimeout(() => process.exit(0), 30000);
} else if (prog === 'npm') {
  if (args[0] === 'install') log(`npm ${args.join(' ')}`);
  if (args.join(' ') === 'config get registry') console.log(env.STUB_NPM_REGISTRY || 'https://registry.npmjs.org/');
  process.exit(0);
} else if (prog !== 'paperclipai') {
  // Tailscale: `status --json` gives this computer's MagicDNS name (with the trailing dot real Tailscale prints).
  if (prog === 'tailscale' && args[0] === 'status') {
    log(`tailscale ${args.join(' ')}`);
    if (env.STUB_TS_LOGGED_OUT) fail('Logged out.');
    console.log(JSON.stringify({ BackendState: 'Running', Self: { DNSName: 'my-pc.tail1234.ts.net.' } })); process.exit(0);
  }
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
    if (!fs.existsSync(path.join(inst, 'config.json'))) fs.writeFileSync(path.join(inst, 'config.json'), '{"server":{"deploymentMode":"local_trusted","exposure":"private"}}');
    if (!fs.existsSync(path.join(inst, 'secrets', 'master.key'))) fs.writeFileSync(path.join(inst, 'secrets', 'master.key'), 'FAKE-KEY');
    if (args.includes('--yes')) {
      // Real Paperclip: `onboard --yes` runs the server in this process and never exits. STUB_ONBOARD_BLOCKS mimics that.
      if (env.STUB_ONBOARD_BLOCKS) {
        http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'application/json' }); r.end(healthBody()); }).listen(port, '127.0.0.1');
        console.log('Server startup recovery complete');
        setTimeout(() => process.exit(0), 30000);
        return;
      }
      startServer();
    }
    console.log('Paperclip is ready');
    process.exit(0);
  }
  if (a === 'run') {
    if (env.PAPERCLIP_BIND) log(`run bind=${env.PAPERCLIP_BIND} hosts=${env.PAPERCLIP_ALLOWED_HOSTNAMES || ''}`);
    startServer();
    // Real Paperclip, in login mode while the only admin is still the local placeholder, prints a one-time claim link to its log.
    if (modeNow() === 'authenticated' && !env.STUB_NO_CLAIM) console.log(`Board claim URL: http://localhost:${port}/board-claim/FAKETOKEN?code=FAKECODE`);
    process.exit(0);
  }
  if (a === 'doctor' || a === 'configure') process.exit(0);
  if (a === 'allowed-hostname') { console.log(`Added allowed hostname: ${b}`); process.exit(0); }
  if (a === 'test-drive') { if (env.STUB_TESTDRIVE_FAIL) fail('test-drive failed'); console.log('test-drive ok'); process.exit(0); }
  if (a === 'db:backup') { if (env.STUB_DB_BACKUP_FAIL) fail('Backup failed.\nconnect ECONNREFUSED 127.0.0.1:54329'); console.log('backup written'); process.exit(0); }
  if (a === 'auth' && b === 'whoami') {
    if (env.STUB_AUTH_FAIL) fail('not authenticated');
    if (modeNow() === 'authenticated' && !load().loggedIn) fail('not authenticated'); // login mode needs `auth login` once
    // Real 2026.1117.0: a token saved by an earlier `auth login` for this address makes a fresh local instance answer 401.
    if (modeNow() !== 'authenticated' && savedSignIn() && !env.STUB_SAVED_USER_NO_ACCESS) fail('API error 401: Agent token did not verify; obtain fresh credentials and retry');
    print({ userId: 'local-board' }); process.exit(0);
  }
  // Real texts, as printed by paperclipai 2026.1117.0.
  if (a === 'auth' && b === 'bootstrap-ceo') {
    if (modeNow() !== 'authenticated') { console.log('Deployment mode is local_trusted. Bootstrap CEO invite is only required for authenticated mode.'); process.exit(0); }
    if (!args.includes('--force')) { console.log('Instance already has an admin user. Use --force to generate a new bootstrap invite.'); process.exit(0); }
    console.log('Created bootstrap CEO invite.'); console.log(`Invite URL: http://127.0.0.1:${port}/invite/FAKETOKEN`); console.log('Expires: 2099-01-01T00:00:00Z'); process.exit(0);
  }
  if (a === 'auth' && b === 'login') {
    if (env.STUB_LOGIN_FAIL) fail('CLI auth challenge was cancelled.');
    const s2 = load(); s2.loggedIn = true; save(s2); console.log(`Approve this sign-in: http://127.0.0.1:${port}/cli-auth/FAKE`); process.exit(0);
  }

  const s = load();
  if (a === 'company' && b === 'create') {
    const p = JSON.parse(after('--payload-json') || '{}');
    const c = { id: `co-${++s.n}`, ...p }; s.companies.push(c); save(s); print(c); process.exit(0);
  }
  // Real (seen on a Windows PC): local mode, but a saved sign-in from login mode whose account is no member of the company.
  if ((a === 'company' || a === 'agent') && env.STUB_SAVED_USER_NO_ACCESS && modeNow() !== 'authenticated' && savedSignIn()) fail('API error 403: User does not have access to this company');
  // STUB_NOT_OWNER: in login mode the signed-in account is not a member of any company (real Paperclip: "No organization access").
  if (a === 'company' && b === 'list') { print(env.STUB_NOT_OWNER && modeNow() === 'authenticated' ? [] : s.companies); process.exit(0); }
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
    if (b === 'pause' || b === 'resume') { const g = s.agents.find((x) => x.id === args[2]); if (!g) fail('not found'); g.status = b === 'pause' ? 'paused' : 'active'; save(s); print(g); process.exit(0); }
    if (b === 'update') { const g = s.agents.find((x) => x.id === args[2]); if (!g) fail('not found'); Object.assign(g, JSON.parse(after('--payload-json') || '{}')); save(s); print(g); process.exit(0); }
    if (b === 'delete') { if (!args.includes('--yes')) fail('refusing without --yes'); s.agents = s.agents.filter((x) => x.id !== args[2]); save(s); process.exit(0); }
    if (b === 'wake') {
      if (env.STUB_WAKE_FAIL) fail('adapter environment check failed: harness not logged in');
      // STUB_WAKE_FAIL_ONCE: the first wake of a local CLI agent fails (QuickClip should repair the agent and test again)
      const g1 = s.agents.find((x) => x.id === args[2]);
      if (env.STUB_WAKE_FAIL_ONCE && !s.wokeFailed && g1 && /_local$/.test(g1.adapterType || '')) { s.wokeFailed = true; save(s); fail('ACP agent exited before initialize completed (exit=1)'); }
      // Real Paperclip (2026.1117.0, Windows): waking a local CLI agent crashed the server. STUB_CRASH_ON_WAKE mimics that.
      const g = s.agents.find((x) => x.id === args[2]);
      if (env.STUB_CRASH_ON_WAKE && g && /_local$/.test(g.adapterType || '')) { try { process.kill(Number(fs.readFileSync(pidFile, 'utf8'))); } catch { /* already gone */ } }
      print({ ok: true }); process.exit(0);
    }
  }
  fail(`unknown command: ${args.join(' ')}`, 2);
}
