import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { runWith, restoreEnv, seed, log } from './flowhelpers.mjs';

const { customizeFlow } = await import('../src/customize.mjs');
const flow = (answers, before = seed) => runWith(customizeFlow, answers, before);
// menu: 1 list, 2 add, 3 remove, 4 test again, 5 quit

test('customise: lists the agents of the company', async () => {
  const r = await flow(['1', '5']);
  try { assert.equal(r.code, 0, r.out); assert.match(r.out, /Boss/); } finally { restoreEnv(r.tmp); }
});

test('customise: adds a custom-command agent, proves it and saves its conf', async () => {
  const r = await flow(['2', '11', 'Extra', '', 'node x.js', '5']);
  try {
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(r.state.agents.map((a) => a.name), ['Boss', 'Extra']);
    assert.match(r.out, /Extra.*woke OK/s);
    assert.ok(fs.existsSync(path.join(process.env.CLIP_HOME, 'agents', 'Extra.conf')));
  } finally { restoreEnv(r.tmp); }
});

test('customise: removing an agent backs up the database first and needs a yes', async () => {
  const r = await flow(['3', '1', 'y', '5']);
  try {
    assert.equal(r.code, 0, r.out);
    assert.equal(r.state.agents.length, 0);
    assert.match(log(), /db:backup/);
    assert.ok(!fs.existsSync(path.join(process.env.CLIP_HOME, 'agents', 'Boss.conf')));
  } finally { restoreEnv(r.tmp); }
});

test("customise: when Paperclip's own backup fails, QuickClip offers its own copy and then removes", async () => {
  const r = await flow(['3', '1', 'y', 'y', '5'], async () => { await seed(); process.env.STUB_DB_BACKUP_FAIL = '1'; });
  try {
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /own backup failed/i);
    assert.equal(r.state.agents.length, 0);
    const b = fs.readdirSync(process.env.CLIP_BACKUP_ROOT)[0];
    assert.ok(fs.existsSync(path.join(process.env.CLIP_BACKUP_ROOT, b, 'instance', 'config.json')));
  } finally { restoreEnv(r.tmp); }
});

test("customise: refusing QuickClip's own copy after a failed Paperclip backup removes nothing", async () => {
  const r = await flow(['3', '1', 'y', 'n', '5'], async () => { await seed(); process.env.STUB_DB_BACKUP_FAIL = '1'; });
  try { assert.equal(r.state.agents.length, 1); assert.doesNotMatch(log(), /agent delete/); } finally { restoreEnv(r.tmp); }
});

test('customise: saying no to a removal keeps the agent', async () => {
  const r = await flow(['3', '1', 'n', '5']);
  try { assert.equal(r.state.agents.length, 1); assert.doesNotMatch(log(), /agent delete/); } finally { restoreEnv(r.tmp); }
});

test('customise: testing again reports a refusal with its reason', async () => {
  const r = await flow(['4', '5'], async (e) => { await seed(); process.env.STUB_WAKE_FAIL = '1'; });
  try { assert.match(r.out, /Boss.*not logged in/s); } finally { restoreEnv(r.tmp); }
});

test('customise: with no company set up it says so and exits 1', async () => {
  const r = await flow([], () => {});
  try { assert.equal(r.code, 1); assert.match(r.out, /run the setup first/i); } finally { restoreEnv(r.tmp); }
});
