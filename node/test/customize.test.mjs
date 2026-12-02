import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { runWith, restoreEnv, seed, log } from './flowhelpers.mjs';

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

test('customise: without a claim link from Paperclip it falls back to the invite link and says what to do if access is missing', async () => {
  const r = await flow(['5', 'y', '', '9'], async () => { await seed(); process.env.STUB_NO_CLAIM = '1'; });
  try {
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /http:\/\/127\.0\.0\.1:\d+\/invite\/FAKETOKEN/);
    assert.match(log(), /auth bootstrap-ceo --force/);
    assert.match(r.out, /No organization access/);
  } finally { restoreEnv(r.tmp); }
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
  const r = await flow(['5', 'y', '', '9'], async (e) => {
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

// ---- free options: Tailscale (item 7) and Oracle Cloud Always Free (item 8). Both only print steps; QuickClip touches no account.
test('customise: Tailscale prints the steps and, for a typed name, runs Paperclip\'s allowed-hostname', async () => {
  const r = await flow(['7', 'my-pc.tail1234.ts.net', '9']);
  try {
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /https:\/\/tailscale\.com\/download/);
    assert.match(r.out, /PAPERCLIP_BIND/);
    assert.match(r.out, /http:\/\/<that name>:3100/);
    assert.match(log(), /allowed-hostname my-pc\.tail1234\.ts\.net/);
  } finally { restoreEnv(r.tmp); }
});

test('customise: Tailscale with no name changes nothing, and a bad name is refused', async () => {
  const r = await flow(['7', '', '7', 'a b;c', '9']);
  try {
    assert.equal(r.code, 0, r.out);
    assert.doesNotMatch(log(), /allowed-hostname/);
    assert.match(r.out, /does not look like a host name/);
  } finally { restoreEnv(r.tmp); }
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
