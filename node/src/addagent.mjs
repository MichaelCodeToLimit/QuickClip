// add-agent: add one agent to the company that is already set up, without the menus. Flags answer the questions;
// anything left out is asked. The same questions and checks as the setup and the Customise tool.
import fs from 'node:fs';
import { say, out, getText } from './ui.mjs';
import * as pc from './pc.mjs';
import { askAgent, prove, saveAgentConf } from './simple.mjs';
import { ensureReady, findCompany } from './customize.mjs';

const FLAGS = ['type', 'name', 'role', 'title', 'cwd', 'model', 'command', 'url'];
export const ADD_AGENT_USAGE = 'Usage: quickclip add-agent [--type claude|codex|gemini|cursor|opencode|pi|hermes|grok|kimi|openclaw|process|http] [--name NAME] [--role ROLE] [--title "Head of Growth"] [--command "node worker.js"] [--url ADDRESS] [--cwd FOLDER] [--model MODEL]\nWhat you leave out is asked (the role defaults to engineer, or ceo for the first agent, when you give any flag).';

// -> { type, name, ... } with only the flags that were given, or null for an unknown flag or a flag without a value
export function parseAddAgentFlags(argv) {
  const preset = {};
  for (let i = 0; i < argv.length; i++) {
    const m = /^--([a-z]+)$/.exec(argv[i]);
    if (!m || !FLAGS.includes(m[1]) || i + 1 >= argv.length) return null;
    preset[m[1]] = argv[++i];
  }
  return preset;
}

export async function addAgentFlow(argv = []) {
  const preset = parseAddAgentFlags(argv);
  if (!preset) { out(ADD_AGENT_USAGE + '\n'); return 2; }
  if (!(await ensureReady())) return 1;
  const co = await findCompany();
  if (!co) { say('No Paperclip company was found. Run the setup first.'); return 1; }
  const agents = await pc.listAgents(co.id);
  const ag = await askAgent(agents.map((a) => String(a.name).toLowerCase()), { preset });
  if (!ag) return 1;
  if (ag.adapter.kind === 'local') fs.mkdirSync(ag.config.cwd, { recursive: true });
  const r = await pc.hireAgent(co.id, { name: ag.name, role: ag.role, title: ag.title, adapterType: ag.adapter.type, adapterConfig: ag.config, reason: `${ag.role} (added by QuickClip)` });
  if (!r.ok) { say('Could not create the agent:'); out(r.out.trim().split(/\r?\n/).slice(-4).join('\n') + '\n'); return 1; }
  saveAgentConf(ag, r.id, co.id, 'add-agent');
  const failed = await prove(co.id, [{ ag, id: r.id, pending: r.pending }]);
  if (failed) out(`${getText('The agent was created, but it needs attention (details above).')}\n`);
  return failed ? 1 : 0;
}
