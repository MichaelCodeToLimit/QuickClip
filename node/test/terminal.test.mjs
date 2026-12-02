import test from 'node:test';
import assert from 'node:assert/strict';
import { runWith, restoreEnv, seed, log } from './flowhelpers.mjs';

const { terminalFlow } = await import('../src/terminal.mjs');
const run = (lines, before = seed) => runWith(terminalFlow, lines, before);

test('terminal: status, agents, pause/resume (one or all), wake, stop, start and restart', async () => {
  const r = await run(['status', 'agents', 'pause boss', 'agents', 'resume all', 'wake Boss', 'stop', 'status', 'start', 'restart', 'exit']);
  try {
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /Paperclip is running: http:\/\/localhost:\d+ {3}\(no login/);
    assert.match(r.out, /Boss \(process, active\)/);
    assert.match(r.out, /Boss: paused/);
    assert.match(r.out, /Boss \(process, paused\)/);
    assert.match(r.out, /Boss: resumed/);
    assert.match(r.out, /Boss: woke OK/);
    assert.match(r.out, /Paperclip stopped/);
    assert.match(r.out, /Paperclip is not running/);
    assert.match(log(), /agent pause /);
    assert.match(log(), /agent resume /);
    assert.equal(r.state.agents[0].status, 'active');
  } finally { restoreEnv(r.tmp); }
});

test('terminal: help, an unknown command and an unknown agent are explained; it ends when input ends', async () => {
  const r = await run(['help', 'dance', 'pause nobody']);
  try {
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /pause <name\|all>/);
    assert.match(r.out, /Unknown command: dance/);
    assert.match(r.out, /No agent called nobody/);
  } finally { restoreEnv(r.tmp); }
});
