import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { NODE_ROOT, setupEnv, restoreEnv, runCli } from './helpers.mjs';

const read = (f) => fs.readFileSync(path.join(NODE_ROOT, f), 'utf8');
const names = ['setup', 'customize', 'uninstall', 'add-agent', 'terminal'];

describe('launchers', () => {
  it('all launchers and the entry point exist', () => {
    for (const n of names) for (const ext of ['bat', 'command']) assert.ok(fs.existsSync(path.join(NODE_ROOT, `clip-${n}.${ext}`)), `clip-${n}.${ext}`);
    assert.ok(fs.existsSync(path.join(NODE_ROOT, 'bin', 'quickclip.mjs')));
  });
  it('the .bat launchers quote the script path, check for Node.js and pass the right command', () => {
    for (const n of names) assert.match(read(`clip-${n}.bat`), new RegExp(`node "%~dp0bin\\\\quickclip\\.mjs" ${n}`));
    assert.match(read('clip-setup.bat'), /where node/);
  });
  it('the .command launchers are executable in git', { skip: !fs.existsSync(path.join(NODE_ROOT, '..', '.git')) }, () => {
    for (const f of [...names.map((n) => `clip-${n}.command`), 'bin/quickclip.mjs']) {
      const mode = execFileSync('git', ['ls-files', '-s', f], { cwd: NODE_ROOT, encoding: 'utf8' }).split(' ')[0];
      assert.equal(mode, '100755', f);
    }
  });
  it('the CLI prints usage and exits 2 for an unknown command', () => {
    let code = 0;
    try { execFileSync(process.execPath, [path.join(NODE_ROOT, 'bin', 'quickclip.mjs'), 'nope'], { stdio: 'pipe' }); } catch (e) { code = e.status; }
    assert.equal(code, 2);
  });
  it('setup runs end to end through the real entry point', async () => {
    const e = setupEnv();
    process.env.CLIP_PROC_MATCH = 'fake-clip';
    try {
      const r = await runCli(['setup', '--mode', 'simple'], ['Acme', '1', 'Boss', '', 'n', 'y'].join('\n') + '\n');
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, /Boss: woke OK/);
      assert.match(r.out, /Open Paperclip/);
    } finally {
      execFileSync(process.execPath, [path.join(NODE_ROOT, '..', 'fakes', 'fake-clip.mjs'), 'paperclipai', '__stop'], { env: process.env });
      restoreEnv(e.tmp);
    }
  });
});
