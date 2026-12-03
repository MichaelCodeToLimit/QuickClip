import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { setupEnv, restoreEnv } from './helpers.mjs';

const { ADAPTERS, buildAdapterConfig } = await import('../src/adapters.mjs');
const byType = (t) => ADAPTERS.find((a) => a.type === t);
const cwd = path.resolve('work-folder'); // a full path on this computer

test('engine: Claude Code and Codex get engine "cli" on Windows only; other kinds never', () => {
  const e = setupEnv();
  try {
    process.env.CLIP_PLATFORM = 'win32';
    assert.equal(buildAdapterConfig(byType('claude_local'), { cwd }).config.engine, 'cli');
    assert.equal(buildAdapterConfig(byType('codex_local'), { cwd }).config.engine, 'cli');
    assert.equal(buildAdapterConfig(byType('gemini_local'), { cwd }).config.engine, undefined);
    process.env.CLIP_PLATFORM = 'linux';
    assert.equal(buildAdapterConfig(byType('claude_local'), { cwd }).config.engine, undefined);
  } finally { restoreEnv(e.tmp); }
});
