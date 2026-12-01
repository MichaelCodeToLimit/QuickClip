import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { runWith, restoreEnv, seed, log } from './flowhelpers.mjs';

const { addAgentFlow } = await import('../src/addagent.mjs');
const run = (args, answers = [], before = seed) => runWith(() => addAgentFlow(args), answers, before);

test('add-agent: every answer given as a flag, so nothing is asked', async () => {
  const r = await run(['--type', 'process', '--name', 'Extra', '--command', 'node x.js', '--role', 'qa']);
  try {
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(r.state.agents.map((a) => a.name), ['Boss', 'Extra']);
    assert.equal(r.state.agents[1].role, 'qa');
    assert.deepEqual(r.state.agents[1].adapterConfig, { command: 'node', args: ['x.js'] });
    assert.match(r.out, /Extra: woke OK/);
    assert.doesNotMatch(r.out, /What kind of agent\?/);
    assert.ok(fs.existsSync(path.join(process.env.CLIP_HOME, 'agents', 'Extra.conf')));
  } finally { restoreEnv(r.tmp); }
});

test('add-agent: a role Paperclip does not accept is refused up front with the list', async () => {
  const r = await run(['--type', 'process', '--name', 'Extra', '--command', 'node x.js', '--role', 'helper']);
  try {
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /Role must be one of: ceo, cto, cmo, cfo, security, engineer, designer, pm, qa, devops, researcher, general/);
    assert.equal(r.state.agents.length, 1);
  } finally { restoreEnv(r.tmp); }
});

test('add-agent: --title gives a custom title with the general role, and an unsafe title is refused', async () => {
  const r = await run(['--type', 'process', '--name', 'Extra', '--command', 'node x.js', '--title', 'Head of Growth']);
  try {
    assert.equal(r.code, 0, r.out);
    assert.equal(r.state.agents[1].role, 'general');
    assert.equal(r.state.agents[1].title, 'Head of Growth');
  } finally { restoreEnv(r.tmp); }
  const bad = await run(['--type', 'process', '--name', 'Extra', '--command', 'node x.js', '--title', 'a & b']);
  try { assert.equal(bad.code, 1); assert.match(bad.out, /without & \| % < > \^/); assert.equal(bad.state.agents.length, 1); } finally { restoreEnv(bad.tmp); }
});

test('add-agent: a missing value is asked, a given one is not', async () => {
  const r = await run(['--type', 'process', '--name', 'Extra'], ['node x.js']);
  try {
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /Command to run/);
    assert.doesNotMatch(r.out, /Name this agent/);
    assert.equal(r.state.agents.length, 2);
  } finally { restoreEnv(r.tmp); }
});

test('add-agent: with no flags it asks everything, like the menu does', async () => {
  const r = await run([], ['11', 'Extra', '', 'node x.js']);
  try { assert.equal(r.code, 0, r.out); assert.equal(r.state.agents.length, 2); } finally { restoreEnv(r.tmp); }
});

test('add-agent: a local agent (Claude Code) gets the default work folder and is watched after the wake', async () => {
  const r = await run(['--type', 'claude', '--name', 'Coder']);
  try {
    assert.equal(r.code, 0, r.out);
    const a = r.state.agents.find((x) => x.name === 'Coder');
    assert.equal(a.adapterType, 'claude_local');
    assert.match(a.adapterConfig.cwd, /paperclip-agents[\\/]coder$/);
    assert.match(r.out, /Watching Paperclip for 2 seconds/);
  } finally { restoreEnv(r.tmp); }
});

test('add-agent: an unknown type lists the valid ones and creates nothing', async () => {
  const r = await run(['--type', 'nope', '--name', 'X']);
  try {
    assert.equal(r.code, 1);
    assert.match(r.out, /Unknown agent type "nope"/);
    assert.match(r.out, /claude, codex, gemini/);
    assert.equal(r.state.agents.length, 1);
  } finally { restoreEnv(r.tmp); }
});

test('add-agent: a type that is not installed is refused with how to get it', async () => {
  const r = await run(['--type', 'cursor', '--name', 'X']);
  try { assert.equal(r.code, 1); assert.match(r.out, /cursor-agent/); assert.equal(r.state.agents.length, 1); } finally { restoreEnv(r.tmp); }
});

test('add-agent: a name that is already used is refused, not asked again', async () => {
  const r = await run(['--type', 'process', '--name', 'Boss', '--command', 'node x.js']);
  try { assert.equal(r.code, 1); assert.match(r.out, /already have an agent with that name/i); assert.equal(r.state.agents.length, 1); } finally { restoreEnv(r.tmp); }
});

test('add-agent: a command with a shell character is refused and nothing is created', async () => {
  const r = await run(['--type', 'process', '--name', 'Extra', '--command', 'node a.js & calc']);
  try { assert.equal(r.code, 1); assert.match(r.out, /not allowed/i); assert.equal(r.state.agents.length, 1); assert.doesNotMatch(log(), /agent create.*Extra/); } finally { restoreEnv(r.tmp); }
});

test('add-agent: an unknown flag prints the usage and exits 2', async () => {
  const r = await run(['--bogus', 'x']);
  try { assert.equal(r.code, 2); assert.match(r.out, /Usage: quickclip add-agent/); } finally { restoreEnv(r.tmp); }
});

test('add-agent: with no company set up it says so and exits 1', async () => {
  const r = await run(['--type', 'process', '--name', 'X', '--command', 'node x.js'], [], () => {});
  try { assert.equal(r.code, 1); assert.match(r.out, /run the setup first/i); } finally { restoreEnv(r.tmp); }
});
