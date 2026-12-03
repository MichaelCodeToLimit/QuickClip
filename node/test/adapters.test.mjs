import test from 'node:test';
import assert from 'node:assert/strict';
import { setupEnv, restoreEnv } from './helpers.mjs';

const { ADAPTERS, adapterByKey, detect, buildAdapterConfig } = await import('../src/adapters.mjs');
const env = (fn) => () => { const e = setupEnv(); try { return fn(e); } finally { restoreEnv(e.tmp); } };

test('the catalogue has exactly the 12 Paperclip adapter types', () => {
  assert.deepEqual(ADAPTERS.map((a) => a.type).sort(), [
    'claude_local', 'codex_local', 'cursor', 'gemini_local', 'grok_local', 'hermes_local', 'http',
    'kimi_local', 'opencode_local', 'openclaw_gateway', 'pi_local', 'process'].sort());
  assert.equal(adapterByKey('claude').type, 'claude_local');
});

test('detect: an installed CLI is available, a missing one says how to get it, remote kinds are always available', env(() => {
  assert.deepEqual(detect(adapterByKey('claude')), { available: true, why: '' });
  const cursor = detect(adapterByKey('cursor'));
  assert.equal(cursor.available, false);
  assert.match(cursor.why, /cursor-agent/);
  for (const k of ['process', 'http', 'openclaw']) assert.equal(detect(adapterByKey(k)).available, true, k);
}));

test('buildAdapterConfig: local CLI needs an absolute cwd and keeps the model', () => {
  const abs = process.platform === 'win32' ? 'C:\\work\\a' : '/work/a';
  assert.deepEqual(buildAdapterConfig(adapterByKey('codex'), { cwd: abs, model: 'o4-mini' }), { config: { cwd: abs, model: 'o4-mini', ...(process.platform === 'win32' ? { engine: 'cli' } : {}) } }); // Codex on Windows: Paperclip's CLI engine
  assert.match(buildAdapterConfig(adapterByKey('codex'), { cwd: 'relative/dir' }).error, /full path/i);
  assert.match(buildAdapterConfig(adapterByKey('codex'), {}).error, /folder/i);
});

test('buildAdapterConfig: process command is split into command and args and refuses shell characters', () => {
  assert.deepEqual(buildAdapterConfig(adapterByKey('process'), { command: 'node script.js --fast' }), { config: { command: 'node', args: ['script.js', '--fast'] } });
  assert.match(buildAdapterConfig(adapterByKey('process'), { command: 'node a.js & calc' }).error, /not allowed/i);
  assert.match(buildAdapterConfig(adapterByKey('process'), { command: '  ' }).error, /command/i);
});

test('buildAdapterConfig: http and gateway need an http(s)/ws(s) address', () => {
  assert.deepEqual(buildAdapterConfig(adapterByKey('http'), { url: 'https://example.com/hook' }), { config: { url: 'https://example.com/hook' } });
  assert.match(buildAdapterConfig(adapterByKey('http'), { url: 'ftp://example.com' }).error, /http/i);
  assert.deepEqual(buildAdapterConfig(adapterByKey('openclaw'), { url: 'ws://127.0.0.1:18789' }), { config: { url: 'ws://127.0.0.1:18789' } });
  assert.match(buildAdapterConfig(adapterByKey('openclaw'), { url: 'http://x' }).error, /ws/i);
});
