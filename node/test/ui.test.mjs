import test from 'node:test';
import assert from 'node:assert/strict';

process.env.CLIP_TEST = '1';
const ui = await import('../src/ui.mjs');

function capture(fn) {
  const orig = process.stdout.write.bind(process.stdout);
  let buf = '';
  process.stdout.write = (s) => { buf += s; return true; };
  try { fn(); } finally { process.stdout.write = orig; }
  return buf;
}

test('banner prints nothing in plain mode', () => {
  assert.equal(capture(() => ui.banner('AGENT SETUP')), '');
});

test('getText returns the English text when no language is set', () => {
  delete process.env.CLIP_LANG;
  assert.equal(ui.getText('Hello'), 'Hello');
});

test('menu in plain mode reads a 1-based answer and falls back to 1', async () => {
  ui.useLines(['2', 'junk']);
  const orig = process.stdout.write.bind(process.stdout);
  process.stdout.write = () => true;
  try {
    assert.equal(await ui.menu('Pick', ['a', 'b']), 2);
    assert.equal(await ui.menu('Pick', ['a', 'b']), 1);
  } finally { process.stdout.write = orig; ui.useLines(null); }
});
