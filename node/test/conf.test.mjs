import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.CLIP_TEST = '1';
const { setConf, getConf, agentConfPath } = await import('../src/conf.mjs');

test('setConf round-trips a value and replaces an existing key', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clip-'));
  const f = path.join(dir, 'a', 'x.conf');
  setConf(f, 'NAME', 'one');
  setConf(f, 'NAME', 'two');
  setConf(f, 'PORT', '3100');
  assert.equal(getConf(f, 'NAME'), 'two');
  assert.equal(getConf(f, 'PORT'), '3100');
  assert.equal(getConf(f, 'MISSING'), '');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('agentConfPath lives under CLIP_HOME', () => {
  process.env.CLIP_HOME = path.join(os.tmpdir(), 'cliphome');
  assert.equal(agentConfPath('ceo'), path.join(process.env.CLIP_HOME, 'agents', 'ceo.conf'));
  delete process.env.CLIP_HOME;
});
