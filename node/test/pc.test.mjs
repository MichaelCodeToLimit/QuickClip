import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { setupEnv, restoreEnv } from './helpers.mjs';

const pc = await import('../src/pc.mjs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const withEnv = async (fn) => {
  const e = setupEnv();
  process.env.CLIP_PROC_MATCH = 'fake-clip';
  try { await fn(e); } finally { await pc.stopServer(); restoreEnv(e.tmp); }
};

test('isSafeArg allows quotes and backslashes but rejects cmd metacharacters', () => {
  assert.equal(pc.isSafeArg('{"a":"C:\\\\x y"}'), true);
  for (const bad of ['a&b', 'a|b', 'a%b', 'a<b', 'a>b', 'a^b', 'a`b', 'a\nb']) assert.equal(pc.isSafeArg(bad), false, bad);
});

test('serverUp is false when nothing listens, isPaperclip is false for a foreign server', async () => withEnv(async () => {
  assert.equal(await pc.serverUp(), false);
  const foreign = http.createServer((q, r) => r.end('hello')).listen(Number(process.env.CLIP_PORT), '127.0.0.1');
  await sleep(100);
  assert.equal(await pc.serverUp(), true);
  assert.equal(await pc.isPaperclip(), false);
  foreign.close();
}));

test('onboard starts the server; isPaperclip is true afterwards; stopServer stops it', async () => withEnv(async () => {
  const r = await pc.onboard({});
  assert.equal(r.ok, true, r.out);
  assert.equal(await pc.startServer(20), true);
  assert.equal(await pc.isPaperclip(), true);
  assert.equal(await pc.stopServer(), true);
  assert.equal(await pc.serverUp(), false);
}));

test('onboard returns as soon as the server answers when onboard itself never exits (real Paperclip does this)', async () => withEnv(async () => {
  process.env.STUB_ONBOARD_BLOCKS = '1';
  const t0 = Date.now();
  const r = await pc.onboard({});
  assert.equal(r.ok, true, r.out);
  assert.ok(Date.now() - t0 < 20000, `took ${Date.now() - t0} ms: it waited for onboard to exit`);
  assert.equal(await pc.isPaperclip(), true);
}));

test('watchServer is true while the server keeps answering and false once it goes away', async () => withEnv(async () => {
  assert.equal((await pc.onboard({})).ok, true);
  assert.equal(await pc.startServer(20), true);
  assert.equal(await pc.watchServer(2), true);
  assert.equal(await pc.stopServer(), true);
  const t0 = Date.now();
  assert.equal(await pc.watchServer(10), false);
  assert.ok(Date.now() - t0 < 6000, 'should notice quickly instead of waiting out the whole watch');
}));

test('onboard reports e404 without a registry and succeeds with the public one', async () => withEnv(async () => {
  process.env.STUB_E404 = '1';
  const bad = await pc.onboard({});
  assert.equal(bad.ok, false); assert.equal(bad.e404, true);
  const ok = await pc.onboard({ registry: 'https://registry.npmjs.org' });
  assert.equal(ok.ok, true, ok.out);
}));

test('createCompany round-trips a name with quotes and a backslash', async () => withEnv(async () => {
  const name = 'Acme "Co" \\ Ltd';
  const c = await pc.createCompany({ name, goal: 'Ship it' });
  assert.equal(c.ok, true, c.out);
  assert.match(c.id, /^co-/);
  const list = await pc.pcJson(['company', 'list', '--json']);
  assert.equal(list.data[0].name, name);
}));

test('createCompany refuses text with cmd metacharacters', async () => withEnv(async () => {
  const c = await pc.createCompany({ name: 'R&D', goal: '' });
  assert.equal(c.ok, false);
  assert.match(c.out, /not allowed/i);
}));

test('hireAgent creates an active agent, and a governed hire is reported pending', async () => withEnv(async () => {
  const c = await pc.createCompany({ name: 'Acme', goal: '' });
  const a = await pc.hireAgent(c.id, { name: 'Dev', role: 'engineer', adapterType: 'process', adapterConfig: { command: 'node' } });
  assert.equal(a.ok, true, a.out); assert.equal(a.pending, false);
  process.env.STUB_PENDING = '1';
  const g = await pc.hireAgent(c.id, { name: 'CTO', role: 'cto', adapterType: 'claude_local', adapterConfig: {}, governed: true });
  assert.equal(g.ok, true, g.out); assert.equal(g.pending, true);
}));

test('testAgent passes, and fails with the reason when the wake is refused', async () => withEnv(async () => {
  assert.deepEqual(await pc.testAgent('co-1', 'ag-1'), { ok: true, reason: '' });
  process.env.STUB_WAKE_FAIL = '1';
  const r = await pc.testAgent('co-1', 'ag-1');
  assert.equal(r.ok, false); assert.match(r.reason, /not logged in/);
}));

test('backupInstance copies the instance and restoreInstance puts it back', async () => withEnv(async ({ home }) => {
  await pc.onboard({});
  const cfg = path.join(home, '.paperclip', 'instances', 'default', 'config.json');
  fs.writeFileSync(cfg, '{"keep":true}');
  const dir = await pc.backupInstance();
  fs.writeFileSync(cfg, '{"keep":false}');
  await pc.restoreInstance(dir);
  assert.equal(fs.readFileSync(cfg, 'utf8'), '{"keep":true}');
  assert.ok(fs.existsSync(path.join(dir, 'instance', 'secrets', 'master.key')));
}));

test('restoreInstance removes an instance that did not exist at backup time', async () => withEnv(async ({ home }) => {
  const dir = await pc.backupInstance();
  await pc.onboard({});
  await pc.restoreInstance(dir);
  assert.equal(fs.existsSync(path.join(home, '.paperclip', 'instances', 'default')), false);
}));
