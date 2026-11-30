// Runs a wizard flow in-process with scripted answers, capturing only the flow's own text.
import fs from 'node:fs';
import path from 'node:path';
import { setupEnv, restoreEnv } from './helpers.mjs';

const ui = await import('../src/ui.mjs');
const pc = await import('../src/pc.mjs');
export { pc, restoreEnv };

// -> { code, out, state, home, tmp }. `before(env)` may set up files or processes first.
export async function runWith(flow, answers, before = () => {}) {
  const e = setupEnv();
  process.env.CLIP_PROC_MATCH = 'fake-clip';
  const orig = process.stdout.write.bind(process.stdout); let out = '';
  try {
    await before(e);
    ui.useLines(answers);
    process.stdout.write = (s, ...rest) => (typeof s === 'string' ? ((out += s), true) : orig(s, ...rest));
    const code = await flow();
    process.stdout.write = orig;
    const sf = path.join(e.home, '.paperclip', 'fake-state.json');
    return { code, out, home: e.home, tmp: e.tmp, state: fs.existsSync(sf) ? JSON.parse(fs.readFileSync(sf, 'utf8')) : null };
  } finally { process.stdout.write = orig; ui.useLines(null); await pc.stopServer(); }
}
export const log = () => fs.readFileSync(process.env.STUB_LOG, 'utf8');

// A finished setup: running server, one company, one agent, and the conf files QuickClip would have written.
export async function seed() {
  const { setConf, agentConfPath } = await import('../src/conf.mjs');
  const { mainConfPath } = await import('../src/simple.mjs');
  await pc.onboard({});
  await pc.startServer(20);
  const c = await pc.createCompany({ name: 'Acme' });
  const a = await pc.hireAgent(c.id, { name: 'Boss', role: 'ceo', adapterType: 'process', adapterConfig: { command: 'node' } });
  setConf(mainConfPath(), 'COMPANY', 'Acme'); setConf(mainConfPath(), 'COMPANY_ID', c.id);
  setConf(agentConfPath('Boss'), 'NAME', 'Boss'); setConf(agentConfPath('Boss'), 'ID', a.id); setConf(agentConfPath('Boss'), 'COMPANY_ID', c.id);
  return { companyId: c.id, agentId: a.id };
}
