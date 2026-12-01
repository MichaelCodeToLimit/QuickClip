import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { setupEnv, restoreEnv } from './helpers.mjs';

const ui = await import('../src/ui.mjs');
const pc = await import('../src/pc.mjs');
const { simpleFlow } = await import('../src/simple.mjs');

// Runs simpleFlow with scripted answers. -> { code, out, home }
async function run(answers, before = () => {}) {
  const e = setupEnv();
  process.env.CLIP_PROC_MATCH = 'fake-clip';
  const orig = process.stdout.write.bind(process.stdout); let out = '';
  try {
    await before(e);
    ui.useLines(answers);
    // Only the flow's own text (strings) is captured; the test runner reports with buffers and must get through.
    process.stdout.write = (s, ...rest) => (typeof s === 'string' ? ((out += s), true) : orig(s, ...rest));
    const code = await simpleFlow();
    process.stdout.write = orig;
    const state = fs.existsSync(path.join(e.home, '.paperclip', 'fake-state.json')) ? JSON.parse(fs.readFileSync(path.join(e.home, '.paperclip', 'fake-state.json'), 'utf8')) : null;
    return { code, out, home: e.home, state, tmp: e.tmp };
  } finally {
    process.stdout.write = orig; ui.useLines(null);
    await pc.stopServer();
  }
}
const done = (r) => restoreEnv(r.tmp);
// company, agent 1 (Claude Code, name, default role), add another, agent 2 (custom command), no more, confirm
const HAPPY = ['Acme Corp', '1', 'Boss', '', 'y', '11', 'Worker', '', 'node worker.js', 'n', 'y'];

test('simple setup: saying yes to the automatic start writes the sign-in start entry; saying no writes nothing', async () => {
  const yes = await run([...HAPPY, 'y']);
  try {
    assert.equal(yes.code, 0, yes.out);
    const { autostartFile } = await import('../src/autostart.mjs');
    const f = autostartFile();
    assert.ok(fs.existsSync(f), yes.out);
    assert.match(fs.readFileSync(f, 'utf8'), /run/);
    assert.match(yes.out, /start by itself/i);
  } finally { done(yes); }
  const no = await run([...HAPPY, 'n']);
  try {
    assert.equal(no.code, 0, no.out);
    const { autostartFile } = await import('../src/autostart.mjs');
    assert.ok(!fs.existsSync(autostartFile()));
  } finally { done(no); }
});

test('simple setup: choosing Cancel in the agent menu after "Add another agent?" adds nothing more and carries on', async () => {
  // company, agent 1, add another = yes, type menu: 13 = Cancel, then confirm
  const r = await run(['Acme Corp', '1', 'Boss', '', 'y', '13', 'y', 'n']);
  try {
    assert.equal(r.code, 0, r.out);
    assert.deepEqual(r.state.agents.map((a) => a.name), ['Boss']);
    assert.match(r.out, /No more agents were added/);
    assert.match(r.out, /Cancel/);
  } finally { done(r); }
});

test('simple setup: a role Paperclip does not accept is asked again, so setup does not fail later', async () => {
  // company, agent 1, name, role "co" (invalid) then "cto", no more agents, confirm, automatic start no
  const r = await run(['Acme Corp', '1', 'Boss', 'co', 'cto', 'n', 'y', 'n']);
  try {
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /Role must be one of/);
    assert.equal(r.state.agents[0].role, 'cto');
  } finally { done(r); }
});

test('start command: starts Paperclip and prints where it is', async () => {
  const e = setupEnv();
  process.env.CLIP_PROC_MATCH = 'fake-clip';
  try {
    await pc.onboard({});
    const { runCli } = await import('./helpers.mjs');
    const r = await runCli(['start']);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /Paperclip is running/);
    assert.equal(await pc.serverUp(), true);
  } finally { await pc.stopServer(); restoreEnv(e.tmp); }
});

test('simple setup: installs, creates the company and two agents, and proves each one', async () => {
  const r = await run(HAPPY);
  try {
    assert.equal(r.code, 0, r.out);
    assert.equal(r.state.companies[0].name, 'Acme Corp');
    assert.deepEqual(r.state.agents.map((a) => [a.name, a.adapterType]), [['Boss', 'claude_local'], ['Worker', 'process']]);
    assert.equal(r.state.agents[1].adapterConfig.command, 'node');
    assert.match(r.out, /Boss.*woke OK/s);
    assert.match(r.out, new RegExp(`http://localhost:${process.env.CLIP_PORT}`));
    assert.ok(fs.existsSync(path.join(process.env.CLIP_HOME, 'agents', 'Boss.conf')));
  } finally { done(r); }
});

test('simple setup: a foreign program on the port stops the wizard before anything is installed', async () => {
  let foreign;
  const r = await run(HAPPY, () => { foreign = http.createServer((q, s) => s.end('hello')).listen(Number(process.env.CLIP_PORT), '127.0.0.1'); });
  foreign.close();
  try {
    assert.equal(r.code, 1);
    assert.match(r.out, /something else/i);
    assert.equal(r.state, null);
  } finally { done(r); }
});

test('simple setup: existing Paperclip data is backed up first', async () => {
  const r = await run(HAPPY, (e) => {
    const d = path.join(e.home, '.paperclip', 'instances', 'default'); fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, 'config.json'), '{"keep":true}');
  });
  try {
    assert.equal(r.code, 0, r.out);
    const b = fs.readdirSync(process.env.CLIP_BACKUP_ROOT)[0];
    assert.equal(fs.readFileSync(path.join(process.env.CLIP_BACKUP_ROOT, b, 'instance', 'config.json'), 'utf8'), '{"keep":true}');
    assert.equal(fs.readFileSync(path.join(r.home, '.paperclip', 'instances', 'default', 'config.json'), 'utf8'), '{"keep":true}');
  } finally { done(r); }
});

test('simple setup: an E404 from a private registry is retried with the public one', async () => {
  const r = await run(HAPPY, () => { process.env.STUB_E404 = '1'; });
  try { assert.equal(r.code, 0, r.out); assert.match(r.out, /registry\.npmjs\.org/); } finally { done(r); }
});

test('simple setup: an agent waiting for board approval is reported pending, not OK', async () => {
  const r = await run(HAPPY, () => { process.env.STUB_PENDING = '1'; });
  try { assert.equal(r.code, 0, r.out); assert.match(r.out, /Boss.*waiting for approval/s); assert.doesNotMatch(r.out, /Boss.*woke OK/s); } finally { done(r); }
});

test('simple setup: a failed wake is reported with its reason and exits 1', async () => {
  const r = await run(HAPPY, () => { process.env.STUB_WAKE_FAIL = '1'; });
  try { assert.equal(r.code, 1); assert.match(r.out, /not logged in/); assert.match(r.out, /need attention/i); } finally { done(r); }
});

test('simple setup: a local agent whose wake takes Paperclip down is reported as stopped, not OK, and exits 1', async () => {
  const r = await run(HAPPY, () => { process.env.STUB_CRASH_ON_WAKE = '1'; });
  try {
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /Boss: Paperclip stopped right after the wake/);
    assert.doesNotMatch(r.out, /Boss: woke OK/);
    assert.match(r.out, /Worker: woke OK/); // a custom-command agent is not affected
    assert.match(r.out, /need attention/i);
    assert.match(r.out, /Paperclip is not running now/i);
    assert.doesNotMatch(r.out, /Open Paperclip/);
  } finally { done(r); }
});

test('simple setup: when sign-in to Paperclip fails, the fresh install is rolled back', async () => {
  const r = await run(HAPPY, () => { process.env.STUB_AUTH_FAIL = '1'; });
  try {
    assert.equal(r.code, 1);
    assert.match(r.out, /previous/i);
    assert.equal(fs.existsSync(path.join(r.home, '.paperclip', 'instances', 'default')), false);
  } finally { done(r); }
});

test('simple setup: a Paperclip that is already running is stopped for the backup, then setup carries on', async () => {
  const r = await run(['y', ...HAPPY], async () => { await pc.onboard({}); assert.equal(await pc.startServer(20), true); });
  try { assert.equal(r.code, 0, r.out); assert.match(r.out, /already running/i); assert.equal(r.state.agents.length, 2); } finally { done(r); }
});

test('simple setup: declining to stop a running Paperclip changes nothing', async () => {
  const r = await run(['n', ...HAPPY], async () => { await pc.onboard({}); assert.equal(await pc.startServer(20), true); });
  try { assert.equal(r.code, 1); assert.match(r.out, /nothing was changed/i); assert.equal(r.state, null); } finally { done(r); }
});

test('simple setup: company text with a shell character is refused and asked again', async () => {
  const r = await run(['R&D', 'Acme', ...HAPPY.slice(1)]);
  try { assert.equal(r.code, 0, r.out); assert.match(r.out, /not allowed/i); assert.equal(r.state.companies[0].name, 'Acme'); } finally { done(r); }
});
