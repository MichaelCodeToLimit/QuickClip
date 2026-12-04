import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { runWith, restoreEnv, seed, log, pc } from './flowhelpers.mjs';

const { customizeFlow } = await import('../src/customize.mjs');
const flow = (answers, before = seed) => runWith(customizeFlow, answers, before);
// menu: 1 list, 2 add, 3 remove, 4 test again, 5 quit

test('customise: lists the agents of the company', async () => {
  const r = await flow(['1', '9']);
  try { assert.equal(r.code, 0, r.out); assert.match(r.out, /Boss/); } finally { restoreEnv(r.tmp); }
});

test('customise: adds a custom-command agent, proves it and saves its conf', async () => {
  const r = await flow(['2', '11', 'Extra', '', 'node x.js', '9']);
  try {
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(r.state.agents.map((a) => a.name), ['Boss', 'Extra']);
    assert.match(r.out, /Extra.*woke OK/s);
    assert.ok(fs.existsSync(path.join(process.env.CLIP_HOME, 'agents', 'Extra.conf')));
  } finally { restoreEnv(r.tmp); }
});

test('customise: removing an agent backs up the database first and needs a yes', async () => {
  const r = await flow(['3', '1', 'y', '9']);
  try {
    assert.equal(r.code, 0, r.out);
    assert.equal(r.state.agents.length, 0);
    assert.match(log(), /db:backup/);
    assert.ok(!fs.existsSync(path.join(process.env.CLIP_HOME, 'agents', 'Boss.conf')));
  } finally { restoreEnv(r.tmp); }
});

test("customise: when Paperclip's own backup fails, QuickClip offers its own copy and then removes", async () => {
  const r = await flow(['3', '1', 'y', 'y', '9'], async () => { await seed(); process.env.STUB_DB_BACKUP_FAIL = '1'; });
  try {
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /own backup failed/i);
    assert.equal(r.state.agents.length, 0);
    const b = fs.readdirSync(process.env.CLIP_BACKUP_ROOT)[0];
    assert.ok(fs.existsSync(path.join(process.env.CLIP_BACKUP_ROOT, b, 'instance', 'config.json')));
  } finally { restoreEnv(r.tmp); }
});

test("customise: refusing QuickClip's own copy after a failed Paperclip backup removes nothing", async () => {
  const r = await flow(['3', '1', 'y', 'n', '9'], async () => { await seed(); process.env.STUB_DB_BACKUP_FAIL = '1'; });
  try { assert.equal(r.state.agents.length, 1); assert.doesNotMatch(log(), /agent delete/); } finally { restoreEnv(r.tmp); }
});

test('customise: saying no to a removal keeps the agent', async () => {
  const r = await flow(['3', '1', 'n', '9']);
  try { assert.equal(r.state.agents.length, 1); assert.doesNotMatch(log(), /agent delete/); } finally { restoreEnv(r.tmp); }
});

test('customise: testing again reports a refusal with its reason', async () => {
  const r = await flow(['4', '9'], async (e) => { await seed(); process.env.STUB_WAKE_FAIL = '1'; });
  try { assert.match(r.out, /Boss.*not logged in/s); } finally { restoreEnv(r.tmp); }
});

test('customise: with no company set up it says so and exits 1', async () => {
  const r = await flow([], () => {});
  try { assert.equal(r.code, 1); assert.match(r.out, /run the setup first/i); } finally { restoreEnv(r.tmp); }
});

// ---- owner login (Paperclip's authenticated mode), menu item 5. The fake mirrors what the real commands printed.
const cfgPath = (home) => path.join(home, '.paperclip', 'instances', 'default', 'config.json');
const modeOf = (home) => JSON.parse(fs.readFileSync(cfgPath(home), 'utf8')).server.deploymentMode;

test('customise: owner login switches to login mode and shows Paperclip\'s board-claim link (owner of the existing company), then connects QuickClip', async () => {
  const r = await flow(['5', 'y', '', '9']);
  try {
    assert.equal(r.code, 0, r.out);
    assert.equal(modeOf(r.home), 'authenticated');
    assert.match(r.out, /http:\/\/localhost:\d+\/board-claim\/FAKETOKEN\?code=FAKECODE/);
    assert.match(r.out, /owner of your Paperclip organisation/);
    assert.match(r.out, /Copy this link first/);
    assert.match(r.out, /open a NEW browser tab/);
    assert.doesNotMatch(log(), /bootstrap-ceo/); // the claim link is used instead of a fresh-install invite
    assert.match(log(), /auth login/);
    assert.ok(fs.readdirSync(process.env.CLIP_BACKUP_ROOT).length >= 1, 'a backup was made first');
  } finally { restoreEnv(r.tmp); }
});

test('customise: without a claim link from Paperclip it falls back to the invite link', async () => {
  const r = await flow(['5', 'y', '', '9'], async () => { await seed(); process.env.STUB_NO_CLAIM = '1'; });
  try {
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /http:\/\/127\.0\.0\.1:\d+\/invite\/FAKETOKEN/);
    assert.match(log(), /auth bootstrap-ceo --force/);
  } finally { restoreEnv(r.tmp); }
});

// Seen on a real PC: the new account signed in but had "No organization access". QuickClip now checks and shows the claim step.
test('customise: when the new account cannot see the company, the claim link is shown as one more step', async () => {
  const r = await flow(['5', 'y', '', '', '9'], async () => { await seed(); process.env.STUB_NOT_OWNER = '1'; });
  try {
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /not the owner of your company yet/);
    assert.match(r.out, /open this link:\s+http:\/\/\S+\/board-claim\/FAKETOKEN\?code=FAKECODE/);
    assert.match(r.out, /still cannot see the company/); // the fake never lets the claim happen
  } finally { restoreEnv(r.tmp); }
});

test('customise: an account that already owns the company gets no extra claim step', async () => {
  const r = await flow(['5', 'y', '', '9']);
  try { assert.equal(r.code, 0, r.out); assert.doesNotMatch(r.out, /not the owner of your company yet/); } finally { restoreEnv(r.tmp); }
});

test('customise: declining the owner login changes nothing', async () => {
  const r = await flow(['5', 'n', '9']);
  try {
    assert.equal(modeOf(r.home), 'local_trusted');
    assert.doesNotMatch(log(), /bootstrap-ceo/);
    assert.match(r.out, /Nothing was changed/i);
  } finally { restoreEnv(r.tmp); }
});

test('customise: when login mode is already on, it restarts Paperclip (after asking) and shows the claim link again', async () => {
  // item 5 in login mode opens a small menu: 1 show the owner link again, 2 turn the login off, 3 back
  const r = await flow(['5', '1', 'y', '', '9'], async (e) => {
    await seed();
    const c = JSON.parse(fs.readFileSync(cfgPath(e.home), 'utf8')); c.server.deploymentMode = 'authenticated'; fs.writeFileSync(cfgPath(e.home), JSON.stringify(c));
    const sf = path.join(e.home, '.paperclip', 'fake-state.json'); const s = JSON.parse(fs.readFileSync(sf, 'utf8')); s.loggedIn = true; fs.writeFileSync(sf, JSON.stringify(s));
  });
  try {
    assert.match(r.out, /\/board-claim\/FAKETOKEN\?code=FAKECODE/);
    assert.doesNotMatch(log(), /bootstrap-ceo/);
    assert.doesNotMatch(r.out, /Switch Paperclip to login mode/i);
    assert.doesNotMatch(log(), /auth login/); // already connected
  } finally { restoreEnv(r.tmp); }
});

test('customise: if connecting QuickClip to the new login fails, it says how to do it later', async () => {
  const r = await flow(['5', 'y', '', '9'], async () => { await seed(); process.env.STUB_LOGIN_FAIL = '1'; });
  try { assert.equal(r.code, 0, r.out); assert.match(r.out, /npx paperclipai auth login/); } finally { restoreEnv(r.tmp); }
});

// ---- guided Render hosting, menu item 6: prints steps, writes the two secrets to a private file, touches nothing else.
test('customise: Render hosting prints the account steps and Paperclip settings, and keeps the secrets off the screen', async () => {
  const r = await flow(['6', '', '9']);
  try {
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /https:\/\/render\.com/);
    assert.match(r.out, /ghcr\.io\/paperclipai\/paperclip:latest/);
    assert.match(r.out, /mount path \/paperclip/);
    assert.match(r.out, /Claim this instance/);
    const f = path.join(process.env.CLIP_HOME, 'render-paperclip.env.txt');
    const body = fs.readFileSync(f, 'utf8');
    const m = body.match(/^BETTER_AUTH_SECRET=([0-9a-f]{64})$/m);
    assert.ok(m, body);
    assert.match(body, /^PAPERCLIP_TOOL_ACTION_SIGNING_SECRET=[0-9a-f]{64}$/m);
    assert.ok(!r.out.includes(m[1]), 'the secret must not be printed');
  } finally { restoreEnv(r.tmp); }
});

// ---- a Paperclip already in login mode (a normal account): QuickClip is let in by a one-time browser approval, not refused.
test('customise: with Paperclip in login mode it asks for the one-time approval and carries on', async () => {
  const r = await flow(['1', '9'], async (e) => {
    await seed();
    const c = JSON.parse(fs.readFileSync(cfgPath(e.home), 'utf8')); c.server.deploymentMode = 'authenticated'; fs.writeFileSync(cfgPath(e.home), JSON.stringify(c));
    // not yet approved: the fake's state has no loggedIn flag
  });
  try {
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /login mode, so QuickClip needs a one-time approval/);
    assert.match(log(), /auth login/);
    assert.match(r.out, /Boss \(/); // the agent list was shown, so it got past the sign-in
  } finally { restoreEnv(r.tmp); }
});

test('customise: if the approval fails in login mode it says what to run and changes nothing', async () => {
  const r = await flow(['1', '9'], async (e) => {
    await seed();
    const c = JSON.parse(fs.readFileSync(cfgPath(e.home), 'utf8')); c.server.deploymentMode = 'authenticated'; fs.writeFileSync(cfgPath(e.home), JSON.stringify(c));
    process.env.STUB_LOGIN_FAIL = '1';
  });
  try {
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /npx paperclipai auth login/);
    assert.match(r.out, /Nothing was changed/);
  } finally { restoreEnv(r.tmp); }
});

// ---- free options: Tailscale (item 7, QuickClip does the steps) and Oracle Cloud Always Free (item 8, printed steps).
const loginMode = async (e) => {
  await seed();
  const c = JSON.parse(fs.readFileSync(cfgPath(e.home), 'utf8')); c.server.deploymentMode = 'authenticated'; fs.writeFileSync(cfgPath(e.home), JSON.stringify(c));
  const sf = path.join(e.home, '.paperclip', 'fake-state.json'); const s = JSON.parse(fs.readFileSync(sf, 'utf8')); s.loggedIn = true; fs.writeFileSync(sf, JSON.stringify(s));
};

test('customise: Tailscale finds this computer\'s name, allows it, saves the setting, restarts and prints the one link', async () => {
  const r = await flow(['7', 'y', '9'], loginMode);
  try {
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /This computer on Tailscale: my-pc\.tail1234\.ts\.net/);
    assert.match(log(), /run bind=tailnet hosts=my-pc\.tail1234\.ts\.net,my-pc/); // both names, handed to Paperclip as PAPERCLIP_ALLOWED_HOSTNAMES
    assert.doesNotMatch(log(), /allowed-hostname/); // that Paperclip command failed with EPERM on a real Windows PC
    assert.match(log(), /run bind=tailnet/); // restarted with PAPERCLIP_BIND=tailnet
    assert.equal(fs.readFileSync(path.join(process.env.CLIP_HOME, 'quickclip.conf'), 'utf8').match(/^BIND=(.*)$/m)[1], 'tailnet');
    assert.match(r.out, new RegExp(`http://my-pc\\.tail1234\\.ts\\.net:${process.env.CLIP_PORT}`));
    assert.doesNotMatch(r.out, /PAPERCLIP_BIND|tailscale ip/); // no commands to type
  } finally { restoreEnv(r.tmp); }
});

test('customise: Tailscale not signed in here changes nothing', async () => {
  const r = await flow(['7', '9'], async (e) => { await loginMode(e); process.env.STUB_TS_LOGGED_OUT = '1'; });
  try {
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /not signed in here/);
    assert.doesNotMatch(log(), /run bind=/);
  } finally { restoreEnv(r.tmp); }
});

test('customise: Tailscale without login mode sets up the login first; declining that changes nothing', async () => {
  const r = await flow(['7', 'n', '9']);
  try {
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /need a Paperclip login/);
    assert.match(r.out, /Login was not turned on/);
    assert.doesNotMatch(log(), /run bind=/);
  } finally { restoreEnv(r.tmp); }
});

test('start-at-sign-in keeps the Tailscale setting (PAPERCLIP_BIND) when it is saved', async () => {
  const { setupEnv } = await import('./helpers.mjs');
  const e = setupEnv();
  try {
    fs.mkdirSync(process.env.CLIP_HOME, { recursive: true });
    fs.writeFileSync(path.join(process.env.CLIP_HOME, 'quickclip.conf'), 'BIND=tailnet\n');
    const { enableAutostart } = await import('../src/autostart.mjs');
    assert.match(fs.readFileSync(enableAutostart(), 'utf8'), /PAPERCLIP_BIND=tailnet/);
  } finally { restoreEnv(e.tmp); }
});

test('customise: Oracle Cloud prints the free-server steps and keeps the secrets off the screen', async () => {
  const r = await flow(['8', '', '9']);
  try {
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /https:\/\/www\.oracle\.com\/cloud\/free\//);
    assert.match(r.out, /VM\.Standard\.A1\.Flex/);
    assert.match(r.out, /ghcr\.io\/paperclipai\/paperclip:latest/);
    assert.match(r.out, /sudo tailscale up/);
    assert.match(r.out, /Claim this instance/);
    const body = fs.readFileSync(path.join(process.env.CLIP_HOME, 'oracle-paperclip.env.txt'), 'utf8');
    const m = body.match(/^BETTER_AUTH_SECRET=([0-9a-f]{64})$/m);
    assert.ok(m, body);
    assert.ok(!r.out.includes(m[1]), 'the secret must not be printed');
  } finally { restoreEnv(r.tmp); }
});

// ---- turning the login off again (item 5 > 2): back to Paperclip's local mode, Tailscale settings cleared, backup first.
const inLoginMode = async (e) => {
  await seed();
  const c = JSON.parse(fs.readFileSync(cfgPath(e.home), 'utf8')); c.server.deploymentMode = 'authenticated'; fs.writeFileSync(cfgPath(e.home), JSON.stringify(c));
  const sf = path.join(e.home, '.paperclip', 'fake-state.json'); const s = JSON.parse(fs.readFileSync(sf, 'utf8')); s.loggedIn = true; fs.writeFileSync(sf, JSON.stringify(s));
  fs.mkdirSync(process.env.CLIP_HOME, { recursive: true });
  fs.appendFileSync(path.join(process.env.CLIP_HOME, 'quickclip.conf'), 'BIND=tailnet\nHOSTS=my-pc.tail1234.ts.net,my-pc\n');
};

test('customise: turning the login off goes back to the local mode, clears the Tailscale settings and backs up first', async () => {
  const r = await flow(['5', '2', 'y', '9'], inLoginMode);
  try {
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /Owner login: show the link again, or turn the login off/);
    assert.equal(modeOf(r.home), 'local_trusted');
    const conf = fs.readFileSync(path.join(process.env.CLIP_HOME, 'quickclip.conf'), 'utf8');
    assert.match(conf, /^BIND=$/m); assert.match(conf, /^HOSTS=$/m);
    assert.ok(fs.readdirSync(process.env.CLIP_BACKUP_ROOT).length >= 1, 'a backup was made first');
    assert.match(r.out, /The login is off/);
    assert.doesNotMatch(log(), /run bind=/); // restarted without the Tailscale settings
  } finally { restoreEnv(r.tmp); }
});

test('customise: saying no to turning the login off changes nothing', async () => {
  const r = await flow(['5', '2', 'n', '9'], inLoginMode);
  try {
    assert.equal(r.code, 0, r.out);
    assert.equal(modeOf(r.home), 'authenticated');
    assert.match(r.out, /Nothing was changed/);
  } finally { restoreEnv(r.tmp); }
});

// ---- seen on a real PC: login turned off again, but a sign-in saved while it was on made Paperclip answer 403 for the company.
test('customise: a 403 "no access to this company" from a saved sign-in in local mode is cleared and the add goes through', async () => {
  let saved;
  const r = await flow(['2', '11', 'Extra', '', 'node x.js', '9'], async (e) => {
    await seed();
    saved = path.join(e.home, '.paperclip', 'auth.json');
    const url = `http://localhost:${process.env.CLIP_PORT}`;
    fs.writeFileSync(saved, JSON.stringify({ version: 1, credentials: { [url]: { apiBase: url, token: 'pcp_old_login' } } }));
    process.env.STUB_SAVED_USER_NO_ACCESS = '1';
  });
  try {
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /old saved sign-in .* was set aside/);
    assert.match(r.out, /Extra: woke OK/);
    assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(saved, 'utf8')).credentials), []);
    assert.ok(fs.existsSync(`${saved}.quickclip-old`));
  } finally { restoreEnv(r.tmp); }
});

test('customise: turning the login off also sets the saved sign-in aside', async () => {
  let saved;
  const r = await flow(['5', '2', 'y', '9'], async (e) => {
    await inLoginMode(e);
    saved = path.join(e.home, '.paperclip', 'auth.json');
    const url = `http://localhost:${process.env.CLIP_PORT}`;
    fs.writeFileSync(saved, JSON.stringify({ version: 1, credentials: { [url]: { apiBase: url, token: 'pcp_login' } } }));
  });
  try {
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(saved, 'utf8')).credentials), []);
  } finally { restoreEnv(r.tmp); }
});

// ---- Windows: Paperclip's default (ACP) engine failed to start a Claude Code agent in a real test ("ACP agent exited before
// initialize completed"). New Claude Code / Codex agents get engine "cli" there, and "Test the agents again" moves existing ones.
test('customise: on Windows, testing again moves an existing Claude Code agent to the CLI engine and keeps its other settings', async () => {
  const r = await flow(['4', '9'], async () => {
    const { companyId } = await seed();
    await pc.hireAgent(companyId, { name: 'Ceo', role: 'ceo', adapterType: 'claude_local', adapterConfig: { cwd: 'C:\work\ceo', model: 'm1' } });
    process.env.CLIP_PLATFORM = 'win32';
  });
  try {
    assert.equal(r.code, 0, r.out);
    const ceo = r.state.agents.find((a) => a.name === 'Ceo');
    assert.deepEqual(ceo.adapterConfig, { cwd: 'C:\work\ceo', model: 'm1', engine: 'cli' });
    assert.match(r.out, /Ceo: switched to Paperclip's CLI engine/);
    assert.equal(r.state.agents.find((a) => a.name === 'Boss').adapterConfig.engine, undefined); // a custom-command agent is left alone
  } finally { restoreEnv(r.tmp); }
});

test('customise: testing again also removes hand-made version-numbered paths (VS Code Claude, ACP helper) so updates do not break the agent', async () => {
  const r = await flow(['4', '9'], async () => {
    const { companyId } = await seed();
    await pc.hireAgent(companyId, { name: 'Shlomow', role: 'ceo', adapterType: 'claude_local', adapterConfig: {
      cwd: 'C:/work/s', engine: 'cli',
      command: 'C:/Users/x/.vscode/extensions/anthropic.claude-code-2.1.325-win32-x64/resources/native-binary/claude.exe',
      agentCommand: 'node C:/Users/x/node_modules/claude-agent-acp/0.31.0/dist/index.js' } });
    process.env.CLIP_PLATFORM = 'win32';
  });
  try {
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(r.state.agents.find((a) => a.name === 'Shlomow').adapterConfig, { cwd: 'C:/work/s', engine: 'cli', command: 'claude' });
  } finally { restoreEnv(r.tmp); }
});

// A failed test is not shown straight away: QuickClip first repairs a Claude Code / Codex agent (CLI engine, newest program) and tests again.
test('customise: a failed Claude Code test is repaired (CLI engine, claude update) and passes on the second try', async () => {
  const r = await flow(['4', '9'], async () => {
    const { companyId } = await seed();
    await pc.hireAgent(companyId, { name: 'Ceo', role: 'ceo', adapterType: 'claude_local', adapterConfig: { cwd: 'C:/work/ceo' } });
    process.env.CLIP_PLATFORM = 'win32'; process.env.STUB_WAKE_FAIL_ONCE = '1';
  });
  try {
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /Ceo: the test failed, trying to fix it/);
    assert.match(r.out, /updated claude/);
    assert.match(r.out, /\+ Ceo: woke OK/);
    assert.doesNotMatch(r.out, /x Ceo:/);
    assert.match(log(), /^claude update$/m);
  } finally { restoreEnv(r.tmp); }
});
