import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { setupEnv, restoreEnv, stubLog } from './helpers.mjs';

const ui = await import('../src/ui.mjs');
const pc = await import('../src/pc.mjs');
const { advancedFlow } = await import('../src/advanced.mjs');

async function run(answers, before = () => {}) {
  const e = setupEnv();
  process.env.CLIP_PROC_MATCH = 'fake-clip';
  const orig = process.stdout.write.bind(process.stdout); let out = '';
  try {
    await before(e);
    ui.useLines(answers);
    process.stdout.write = (s, ...rest) => (typeof s === 'string' ? ((out += s), true) : orig(s, ...rest));
    const code = await advancedFlow();
    process.stdout.write = orig;
    const sf = path.join(e.home, '.paperclip', 'fake-state.json');
    return { code, out, state: fs.existsSync(sf) ? JSON.parse(fs.readFileSync(sf, 'utf8')) : null, log: stubLog(), tmp: e.tmp };
  } finally { process.stdout.write = orig; ui.useLines(null); await pc.stopServer(); }
}
// reach (this computer), version, background service?, board approval?  | company | agent 1: Claude Code, name, role, folder, model | more? | agent 2: custom command | more? | confirm
// Real Paperclip cannot run as a service on Windows, so there the service question is not asked.
const WIN = process.platform === 'win32';
const opts = (reach = '1', version = '', service = 'n', governed = 'n') => (WIN ? [reach, version, governed] : [reach, version, service, governed]);
const rest = ['Acme Corp', '1', 'Boss', '', '', '', 'y', '11', 'Worker', '', 'node worker.js', 'n', 'y'];

test('advanced setup: asks the extra questions, installs without a background service and creates agents directly', async () => {
  const r = await run([...opts(), ...rest]);
  try {
    assert.equal(r.code, 0, r.out);
    assert.equal(r.state.agents.length, 2);
    assert.match(r.log, /onboard --yes --no-install-service/);
    assert.match(r.log, /agent create/);
  } finally { restoreEnv(r.tmp); }
});

test('advanced setup: choosing the network option explains why it is not available and asks again', async () => {
  const r = await run(['2', ...opts(), ...rest]); // 2 = network option, refused, then 1 = this computer
  try { assert.equal(r.code, 0, r.out); assert.match(r.out, /needs a browser sign-in/i); assert.equal(r.state.companies.length, 1); } finally { restoreEnv(r.tmp); }
});

test('advanced setup: the background service and board approval answers reach Paperclip', async () => {
  const r = await run([...opts('1', '', 'y', 'y'), ...rest]);
  try {
    assert.equal(r.code, 0, r.out);
    assert.match(r.log, /agent hire/);
    if (WIN) {
      assert.match(r.log, /onboard --yes --no-install-service/);
      assert.match(r.out, /cannot run as a background service on Windows/i);
    } else assert.match(r.log, /onboard --yes --install-service/);
  } finally { restoreEnv(r.tmp); }
});

test('advanced setup: a version that is not latest/canary/x.y.z is refused and asked again', async () => {
  const r = await run(['1', 'x; rm -rf', ...opts('1', '').slice(1), ...rest]); // this computer, bad version, then the default
  try { assert.equal(r.code, 0, r.out); assert.match(r.out, /latest/i); } finally { restoreEnv(r.tmp); }
});
