import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { FAKES, setupEnv, restoreEnv } from './helpers.mjs';

const fake = (...args) => spawnSync(process.execPath, [path.join(FAKES, 'fake-clip.mjs'), 'paperclipai', ...args], { env: process.env, encoding: 'utf8' });
const get = (port, p) => new Promise((resolve) => {
  const r = http.get({ host: '127.0.0.1', port, path: p, timeout: 1500 }, (res) => { let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => resolve({ status: res.statusCode, body: b })); });
  r.on('error', () => resolve(null)); r.on('timeout', () => { r.destroy(); resolve(null); });
});
const waitUp = async (port) => { for (let i = 0; i < 40; i++) { const r = await get(port, '/api/health'); if (r) return r; await new Promise((s) => setTimeout(s, 100)); } return null; };

test('onboard --yes writes config and key, then the server answers /api/health', async () => {
  const { tmp, home } = setupEnv();
  try {
    const r = fake('onboard', '--yes');
    assert.equal(r.status, 0, r.stderr);
    assert.ok(fs.existsSync(path.join(home, '.paperclip', 'instances', 'default', 'config.json')));
    assert.ok(fs.existsSync(path.join(home, '.paperclip', 'instances', 'default', 'secrets', 'master.key')));
    const h = await waitUp(Number(process.env.CLIP_PORT));
    assert.ok(h && h.status === 200, 'server should answer');
    assert.match(h.body, /ok/);
  } finally { fake('__stop'); restoreEnv(tmp); }
});

test('onboard without --registry fails with E404 when STUB_E404 is set, and works with the public registry', () => {
  const { tmp } = setupEnv();
  try {
    process.env.STUB_E404 = '1';
    const bad = fake('onboard', '--yes');
    assert.notEqual(bad.status, 0);
    assert.match(bad.stderr, /E404/);
    const ok = fake('onboard', '--yes', '--registry', 'https://registry.npmjs.org');
    assert.equal(ok.status, 0, ok.stderr);
  } finally { fake('__stop'); restoreEnv(tmp); }
});

test('company create then agent create and a pending agent hire are logged and listed', () => {
  const { tmp } = setupEnv();
  try {
    const c = JSON.parse(fake('company', 'create', '--payload-json', '{"name":"Acme"}', '--json').stdout);
    assert.match(c.id, /^co-/);
    const a = JSON.parse(fake('agent', 'create', '-C', c.id, '--payload-json', '{"name":"Dev","adapterType":"process"}', '--json').stdout);
    assert.match(a.id, /^ag-/);
    process.env.STUB_PENDING = '1';
    const h = JSON.parse(fake('agent', 'hire', '-C', c.id, '--payload-json', '{"name":"CTO"}', '--json').stdout);
    assert.equal(h.status, 'pending_approval');
    const list = JSON.parse(fake('agent', 'list', '-C', c.id, '--json').stdout);
    assert.equal(list.length, 2);
    assert.match(fs.readFileSync(process.env.STUB_LOG, 'utf8'), /agent hire/);
  } finally { restoreEnv(tmp); }
});

test('agent wake fails when STUB_WAKE_FAIL is set', () => {
  const { tmp } = setupEnv();
  try {
    assert.equal(fake('agent', 'wake', 'ag-1', '-C', 'co-1').status, 0);
    process.env.STUB_WAKE_FAIL = '1';
    assert.notEqual(fake('agent', 'wake', 'ag-1', '-C', 'co-1').status, 0);
  } finally { restoreEnv(tmp); }
});
