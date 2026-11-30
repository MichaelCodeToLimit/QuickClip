import test from 'node:test';
import assert from 'node:assert/strict';
import { setupEnv, restoreEnv } from './helpers.mjs';

const { checkNode, isPublicRegistry, preflight } = await import('../src/preflight.mjs');

test('checkNode needs Node 24.11 or newer and explains the upgrade', () => {
  assert.equal(checkNode('24.11.0').ok, true);
  assert.equal(checkNode('24.22.1').ok, true);
  assert.equal(checkNode('25.0.0').ok, true);
  assert.equal(checkNode('24.10.9').ok, false);
  const old = checkNode('22.1.0');
  assert.equal(old.ok, false);
  assert.match(old.msg, /24\.11/);
  assert.match(old.msg, /nodejs\.org/);
});

test('isPublicRegistry recognises npmjs and flags anything else', () => {
  assert.equal(isPublicRegistry('https://registry.npmjs.org/'), true);
  assert.equal(isPublicRegistry('https://registry.npmjs.org'), true);
  assert.equal(isPublicRegistry('https://npm.pkg.github.com/'), false);
  assert.equal(isPublicRegistry(''), true); // npm not answering is not a reason to block
});

test('preflight passes on a normal machine (fake npm answers the public registry)', async () => {
  const e = setupEnv();
  try { process.env.STUB_NPM_REGISTRY = 'https://registry.npmjs.org/'; assert.equal(await preflight(), true); } finally { restoreEnv(e.tmp); }
});

test('preflight still passes with a private registry but says what it will do', async () => {
  const e = setupEnv();
  const orig = process.stdout.write.bind(process.stdout); let buf = '';
  try {
    process.env.STUB_NPM_REGISTRY = 'https://npm.pkg.github.com/';
    process.stdout.write = (s) => { buf += s; return true; };
    assert.equal(await preflight(), true);
  } finally { process.stdout.write = orig; restoreEnv(e.tmp); }
  assert.match(buf, /registry\.npmjs\.org/);
});
