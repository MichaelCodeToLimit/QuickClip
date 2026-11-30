import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { runWith, restoreEnv, seed, log } from './flowhelpers.mjs';

const { uninstallFlow } = await import('../src/uninstall.mjs');
const flow = (answers, before = seed) => runWith(uninstallFlow, answers, before);
const inst = (home) => path.join(home, '.paperclip', 'instances', 'default');
// menu: 1 stop + remove service only, 2 reset everything, 3 cancel

test('uninstall: stopping Paperclip and its service keeps all the data', async () => {
  const r = await flow(['1']);
  try {
    assert.equal(r.code, 0, r.out);
    assert.match(log(), /service uninstall/);
    assert.ok(fs.existsSync(path.join(inst(r.home), 'config.json')));
    assert.match(r.out, /kept/i);
  } finally { restoreEnv(r.tmp); }
});

test('uninstall: a reset with the wrong typed name deletes nothing', async () => {
  const r = await flow(['2', 'nope']);
  try { assert.equal(r.code, 1); assert.match(r.out, /did not match/i); assert.ok(fs.existsSync(inst(r.home))); } finally { restoreEnv(r.tmp); }
});

test('uninstall: a confirmed reset backs up first, deletes the instance and QuickClip files, and says what it removed', async () => {
  const r = await flow(['2', 'default']);
  try {
    assert.equal(r.code, 0, r.out);
    assert.equal(fs.existsSync(inst(r.home)), false);
    const b = fs.readdirSync(process.env.CLIP_BACKUP_ROOT)[0];
    assert.ok(fs.existsSync(path.join(process.env.CLIP_BACKUP_ROOT, b, 'instance', 'secrets', 'master.key')));
    assert.ok(!fs.existsSync(path.join(process.env.CLIP_HOME, 'agents', 'Boss.conf')));
    assert.match(r.out, /Removed/);
    assert.match(r.out, /backup/i);
  } finally { restoreEnv(r.tmp); }
});

test('uninstall: cancel changes nothing', async () => {
  const r = await flow(['3']);
  try { assert.equal(r.code, 0); assert.ok(fs.existsSync(inst(r.home))); assert.doesNotMatch(log(), /service uninstall/); } finally { restoreEnv(r.tmp); }
});

test('uninstall: with nothing installed it says so', async () => {
  const r = await flow(['1'], () => {});
  try { assert.equal(r.code, 0); assert.match(r.out, /nothing to remove/i); } finally { restoreEnv(r.tmp); }
});
