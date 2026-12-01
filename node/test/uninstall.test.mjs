import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { runWith, restoreEnv, seed, log } from './flowhelpers.mjs';

const { uninstallFlow } = await import('../src/uninstall.mjs');
const flow = (answers, before = seed) => runWith(uninstallFlow, answers, before);
const inst = (home) => path.join(home, '.paperclip', 'instances', 'default');
// menu: 1 remove everything (then yes/no), 2 only stop Paperclip + service, 3 cancel

test('uninstall: only stopping Paperclip and its service keeps all the data', async () => {
  const r = await flow(['2']);
  try {
    assert.equal(r.code, 0, r.out);
    assert.match(log(), /service uninstall/);
    assert.ok(fs.existsSync(path.join(inst(r.home), 'config.json')));
    assert.match(r.out, /kept/i);
  } finally { restoreEnv(r.tmp); }
});

test('uninstall: answering no to "remove everything" deletes nothing', async () => {
  const r = await flow(['1', 'n']);
  try { assert.equal(r.code, 0); assert.match(r.out, /nothing was changed/i); assert.ok(fs.existsSync(inst(r.home))); } finally { restoreEnv(r.tmp); }
});

test('uninstall: removing everything backs up first, deletes the instance and QuickClip files, and says what it removed', async () => {
  const r = await flow(['1', 'y']);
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

test('uninstall: removes the automatic start entry too', async () => {
  const { autostartFile } = await import('../src/autostart.mjs');
  const r = await flow(['1', 'y'], async () => { await seed(); fs.mkdirSync(process.env.CLIP_AUTOSTART_DIR, { recursive: true }); fs.writeFileSync(autostartFile(), 'x'); });
  try {
    assert.equal(r.code, 0, r.out);
    assert.ok(!fs.existsSync(autostartFile()));
    assert.match(r.out, /automatic start/i);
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
