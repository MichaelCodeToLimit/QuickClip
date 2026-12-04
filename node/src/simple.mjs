// Simple mode: about 6 screens. The helpers here are shared with advanced, customise and uninstall.
import fs from 'node:fs';
import path from 'node:path';
import { say, out, getText, menu, text, yesNo, userHome } from './ui.mjs';
import { setConf, agentConfPath, agentsDir } from './conf.mjs';
import * as pc from './pc.mjs';
import { ADAPTERS, detect, buildAdapterConfig } from './adapters.mjs';
import { preflight } from './preflight.mjs';
import { enableAutostart } from './autostart.mjs';

const NAME_OK = /^[A-Za-z0-9][A-Za-z0-9 _-]{0,39}$/;
const NOT_ALLOWED = 'That text is not allowed (it contains one of & | % < > ^ or a backtick).';
export const mainConfPath = () => path.join(path.dirname(agentsDir()), 'quickclip.conf');
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'agent';
const tail = (s) => s.trim().split(/\r?\n/).slice(-6).join('\n');

export async function askCompanyName() {
  for (let tries = 0; tries < 3; tries++) {
    const n = (await text(getText('Name your company'), 'My Company')).trim();
    if (!n || n.length > 60) say('Use 1 to 60 characters.');
    else if (!pc.isSafeArg(n)) say(NOT_ALLOWED);
    else return n;
  }
  return null;
}

// Asks about one agent. -> { adapter, name, role, config } or null. `taken` holds lower-case names already used.
// preset (from the add-agent command's flags): { type, name, role, cwd, model, command, url }. A preset value is never
// asked about, and a bad one is reported once and gives null instead of asking again.
// allowCancel adds a "Cancel" item to the type menu (for an extra agent); choosing it returns CANCEL.
export const CANCEL = 'cancel';
// The only roles Paperclip accepts (from its own error message, real paperclipai 2026.1117.0).
export const ROLES = ['ceo', 'cto', 'cmo', 'cfo', 'security', 'engineer', 'designer', 'pm', 'qa', 'devops', 'researcher', 'general'];
export async function askAgent(taken, { advanced = false, preset = {}, allowCancel = false } = {}) {
  let a = null;
  if (preset.type !== undefined) {
    a = ADAPTERS.find((x) => x.key === String(preset.type).toLowerCase()) || null;
    if (!a) { say(`${getText('Unknown agent type')} "${preset.type}". ${getText('Choose one of')}: ${ADAPTERS.map((x) => x.key).join(', ')}`); return null; }
    const d = detect(a);
    if (!d.available) { say(d.why); return null; }
  }
  for (let tries = 0; tries < 3 && !a; tries++) {
    const labels = ADAPTERS.map((x) => (detect(x).available ? x.label : `${x.label} (${getText('not installed')})`));
    if (allowCancel) labels.push(getText('Cancel'));
    const pick = await menu(getText('What kind of agent?'), labels);
    if (allowCancel && pick === labels.length) return CANCEL;
    const c = ADAPTERS[pick - 1];
    const d = detect(c);
    if (d.available) a = c; else say(d.why);
  }
  if (!a) return null;
  let name = '';
  if (preset.name !== undefined) {
    const n = String(preset.name).trim();
    if (!NAME_OK.test(n)) { say('Use letters, numbers, spaces, - and _ (up to 40 characters).'); return null; }
    if (taken.includes(n.toLowerCase())) { say('You already have an agent with that name.'); return null; }
    name = n;
  }
  for (let tries = 0; tries < 3 && !name; tries++) {
    const n = (await text(getText('Name this agent'), taken.length ? `${a.key}-agent` : 'CEO')).trim();
    if (!NAME_OK.test(n)) say('Use letters, numbers, spaces, - and _ (up to 40 characters).');
    else if (taken.includes(n.toLowerCase())) say('You already have an agent with that name.');
    else name = n;
  }
  if (!name) return null;
  const defRole = taken.length ? 'engineer' : 'ceo';
  let role; let title = '';
  const roleHelp = `${getText('Role must be one of')}: ${ROLES.join(', ')}`;
  const titleOk = (t) => t.length > 0 && t.length <= 80 && pc.isSafeArg(t);
  if (preset.title !== undefined) {
    title = String(preset.title).trim();
    if (!titleOk(title)) { say('Use a title of up to 80 characters without & | % < > ^ or backticks.'); return null; }
  }
  if (preset.role !== undefined) {
    role = String(preset.role).trim().toLowerCase();
    if (!ROLES.includes(role)) { say(roleHelp); return null; }
  } else if (title) {
    role = 'general'; // a custom title with no role: Paperclip's catch-all role
  } else if (Object.keys(preset).length > 0) {
    role = defRole; // a scripted call (flags given) is not quizzed about the optional role
  } else {
    const order = [defRole, ...ROLES.filter((r) => r !== defRole)]; // the default first, so just pressing Enter keeps it
    const labels = order.map((r, i) => (i === 0 ? `${r} (${getText('recommended')})` : r));
    labels.push(getText('Custom (type your own title)'));
    const pick = await menu(getText('Role'), labels);
    if (pick === labels.length) {
      // Paperclip only accepts its own role list, but it has a free-text display title: use role "general" and the typed title.
      for (let tries = 0; tries < 3 && !title; tries++) {
        const t = (await text(getText('Custom title (for example: Head of Growth)'), '')).trim();
        if (titleOk(t)) title = t; else say('Use a title of up to 80 characters without & | % < > ^ or backticks.');
      }
      role = 'general';
    } else role = order[pick - 1];
  }
  const presetKey = a.kind === 'local' ? 'cwd' : a.kind === 'process' ? 'command' : 'url';
  for (let tries = 0; tries < 3; tries++) {
    const answers = {};
    if (a.kind === 'local') {
      const def = path.join(userHome(), 'paperclip-agents', slug(name));
      answers.cwd = preset.cwd !== undefined ? preset.cwd : advanced ? (await text(getText('Work folder (full path)'), def)).trim() : def;
      answers.model = preset.model !== undefined ? preset.model : advanced ? (await text(getText('Model (leave empty for the default)'), '')).trim() : '';
    } else if (a.kind === 'process') answers.command = preset.command !== undefined ? preset.command : await text(getText('Command to run (for example: node worker.js)'), '');
    else answers.url = preset.url !== undefined ? preset.url : await text(getText(a.kind === 'ws' ? 'Gateway address (ws:// or wss://)' : 'Webhook address (http:// or https://)'), '');
    const r = buildAdapterConfig(a, answers);
    if (r.error) { say(r.error); if (preset[presetKey] !== undefined) return null; continue; }
    return { adapter: a, name, role, title, config: r.config };
  }
  return null;
}
export async function askAgents({ advanced = false } = {}) {
  const agents = [];
  for (let i = 0; i < 10; i++) {
    const ag = await askAgent(agents.map((x) => x.name.toLowerCase()), { advanced, allowCancel: agents.length > 0 });
    if (ag === CANCEL) { say('No more agents were added.'); break; }
    if (!ag) { say('Could not read usable answers for that agent, so it was skipped.'); break; }
    agents.push(ag);
    if (!(await yesNo(getText('Add another agent?'), 'n'))) break;
  }
  return agents;
}

// Backs up the Paperclip instance, runs work(); restores it on failure, exception or Ctrl+C. -> { ok, backup }
export async function withRollback(work) {
  const backup = await pc.backupInstance();
  let done = false;
  const undo = async () => { await pc.stopServer(); await pc.restoreInstance(backup); };
  const onSig = async () => { pc.abortCurrent(); await undo(); say('Stopped. Your previous Paperclip data was restored.'); process.exit(130); };
  process.on('SIGINT', onSig); process.on('SIGTERM', onSig);
  try { done = await work(); return { ok: done, backup }; }
  finally { process.off('SIGINT', onSig); process.off('SIGTERM', onSig); if (!done) await undo(); }
}

// Is it safe to go on? Stops a Paperclip that is already running (a live database cannot be backed up safely).
// -> { ok, stopped }
export async function prepareServer() {
  if (!(await pc.serverUp())) return { ok: true, stopped: false };
  if (!(await pc.isPaperclip())) {
    say(`Something else is already using port ${pc.port()}, so Paperclip cannot start there. Close that program, then run QuickClip again.`);
    return { ok: false, stopped: false };
  }
  say('Paperclip is already running. QuickClip stops it for a moment to back up its data safely, then starts it again.');
  if (!(await yesNo(getText('Stop Paperclip now?'), 'y'))) { say('Nothing was changed.'); return { ok: false, stopped: false }; }
  if (!(await pc.stopServer())) { say('Paperclip did not stop, so nothing was changed. Stop it yourself, then run QuickClip again.'); return { ok: false, stopped: false }; }
  return { ok: true, stopped: true };
}

// Installs (onboard), starts and signs in. -> boolean
export async function install({ service = false } = {}) {
  say('Installing Paperclip. The first time this downloads it and can take a few minutes...');
  let r = await pc.onboard({ service });
  if (!r.ok && r.e404) {
    say('npm could not find Paperclip on your registry. Trying again with the public registry (https://registry.npmjs.org)...');
    r = await pc.onboard({ registry: 'https://registry.npmjs.org', service });
  }
  if (!r.ok) { say('Installing Paperclip failed:'); out(tail(r.out) + '\n'); return false; }
  say('Starting Paperclip...');
  if (!(await pc.startServer())) { say('Paperclip did not start. Try again, or start it yourself with: npx paperclipai run'); return false; }
  if (!(await pc.isPaperclip())) { say('Something answered, but it does not look like Paperclip. Nothing more was done.'); return false; }
  if (!(await pc.ensureSignedIn())) {
    say('QuickClip could not sign in to Paperclip on its own. This happens when Paperclip is set to a mode that needs a browser sign-in.');
    return false;
  }
  return true;
}

// Creates the company and every agent. -> { ok, companyId, created: [{ ag, id, pending }] }
export async function createAll(company, agents, { governed = false } = {}) {
  const c = await pc.createCompany({ name: company });
  if (!c.ok) { say('Could not create the company:'); out(tail(c.out) + '\n'); return { ok: false, companyId: '', created: [] }; }
  const created = [];
  for (const ag of agents) {
    if (ag.adapter.kind === 'local') fs.mkdirSync(ag.config.cwd, { recursive: true });
    const r = await pc.hireAgent(c.id, { name: ag.name, role: ag.role, title: ag.title, adapterType: ag.adapter.type, adapterConfig: ag.config, reason: `${ag.role} (set up by QuickClip)`, governed });
    if (!r.ok) { out(`${getText('Could not create the agent')} ${ag.name}:\n${tail(r.out)}\n`); return { ok: false, companyId: c.id, created }; }
    created.push({ ag, id: r.id, pending: r.pending });
  }
  return { ok: true, companyId: c.id, created };
}

// A local CLI agent (Claude Code, Codex...) has `adapter` (just created) or `type` (listed from Paperclip).
const isLocalAgent = (ag) => ((ag.adapter || ADAPTERS.find((a) => a.type === ag.type) || {}).kind) === 'local';

// Prints one line per agent. A pending agent is not tested. After waking a local agent Paperclip is watched for a while:
// on a real Windows run its server crashed seconds after such a wake, and "woke OK" alone hid that.
// -> number of agents that failed
export async function prove(companyId, created) {
  let failed = 0; const watched = [];
  for (const { ag, id, pending } of created) {
    if (pending) { out(`  - ${ag.name}: ${getText('waiting for approval in Paperclip (the agent was created, but has not been tested)')}\n`); continue; }
    let t = await pc.testAgent(companyId, id);
    if (!t.ok) {
      // Try to fix it first (CLI engine, newest Claude Code / Codex), then test once more; the error shows only if that fails too.
      if (['claude_local', 'codex_local'].includes(ag.adapter?.type || ag.type)) out(`  ${ag.name}: ${getText('the test failed, trying to fix it (this can take a few minutes)...')}\n`);
      const done = await pc.repairAgent(companyId, id);
      for (const d of done) out(`    ${d}\n`);
      if (done.length) t = await pc.testAgent(companyId, id);
    }
    if (!t.ok) { failed++; out(`  x ${ag.name}: ${t.reason}\n`); } else if (isLocalAgent(ag)) watched.push(ag.name);
    else out(`  + ${ag.name}: ${getText('woke OK')}\n`);
  }
  if (watched.length) {
    // Real runs: the server died 20 to 24 seconds after the wake, so 40 gives a safe margin.
    const sec = Number(process.env.CLIP_WAKE_WATCH ?? 40);
    if (sec > 0) out(`  ${getText('Watching Paperclip for')} ${sec} ${getText('seconds to be sure it stays up after waking')} ${watched.join(', ')}...\n`);
    const alive = await pc.watchServer(sec);
    for (const name of watched) {
      if (alive) out(`  + ${name}: ${getText('woke OK')}\n`);
      else { failed++; out(`  x ${name}: ${getText('Paperclip stopped right after the wake, so the agent did not run. Start it again with: npx paperclipai run')}\n`); }
    }
  }
  return failed;
}

export function saveConfs({ company, companyId, created, mode, backup }) {
  const f = mainConfPath();
  setConf(f, 'COMPANY', company); setConf(f, 'COMPANY_ID', companyId); setConf(f, 'PORT', String(pc.port())); setConf(f, 'MODE', mode); setConf(f, 'BACKUP', backup);
  for (const { ag, id } of created) saveAgentConf(ag, id, companyId, mode);
}
export function saveAgentConf(ag, id, companyId, mode) {
  const a = agentConfPath(ag.name);
  setConf(a, 'NAME', ag.name); setConf(a, 'ID', id); setConf(a, 'COMPANY_ID', companyId); setConf(a, 'TYPE', ag.adapter.type); setConf(a, 'MODE', mode);
}

export function showSummary(company, agents) {
  out('\n'); say('Ready to set up:');
  out(`  ${getText('Company')}: ${company}\n`);
  for (const ag of agents) out(`  ${getText('Agent')}: ${ag.name} (${ag.adapter.label}, ${ag.title ? `${ag.title} [${ag.role}]` : ag.role})\n`);
}

export const simpleFlow = () => setupFlow();
// askOptions (advanced only) -> { governed, service, version } or null to stop.
export async function setupFlow({ advanced = false, askOptions = null } = {}) {
  if (!(await preflight())) return 1;
  const srv = await prepareServer();
  if (!srv.ok) return 1;
  let o = {};
  if (askOptions) {
    o = await askOptions();
    if (!o) { say('Nothing was changed.'); if (srv.stopped) await pc.startServer(); return 1; }
    if (o.version) process.env.CLIP_PC_VERSION = o.version;
  }
  const company = await askCompanyName();
  if (!company) { say('No usable company name. Nothing was changed.'); return 1; }
  const agents = await askAgents({ advanced });
  if (!agents.length) { say('No agents chosen. Nothing was changed.'); return 1; }
  showSummary(company, agents);
  if (!(await yesNo(getText('Set everything up now?'), 'y'))) { say('Cancelled. Nothing was changed.'); if (srv.stopped) await pc.startServer(); return 1; }

  let result;
  const { ok, backup } = await withRollback(async () => {
    if (!(await install(o))) return false;
    result = await createAll(company, agents, { governed: !!o.governed });
    return result.ok;
  });
  if (!ok) {
    say('Setup failed. Your previous Paperclip data was restored.');
    if (srv.stopped) await pc.startServer();
    return 1;
  }
  saveConfs({ company, companyId: result.companyId, created: result.created, mode: advanced ? 'advanced' : 'simple', backup });
  out('\n'); say('Checking each agent...');
  const failed = await prove(result.companyId, result.created);
  out('\n');
  if (failed) { out(`${failed} ${getText('agent(s) need attention (details above). They are created, so fix the cause and test again from the Customise tool.')}\n`); }
  else say('Done! Your company is ready.');
  if (!o.service && (await yesNo(getText('Start Paperclip automatically when you sign in to this computer?'), 'y'))) {
    const f = enableAutostart();
    if (f) out(`${getText('Paperclip will start by itself when you sign in. Entry:')} ${f}\n`);
    else say('Could not set up the automatic start. You can start Paperclip with the start script instead.');
  }
  if (await pc.serverUp()) out(`${getText('Open Paperclip')}: ${pc.baseUrl()}\n`);
  else say('Paperclip is not running now. Start it with the start script (clip-start), or: npx paperclipai run');
  return failed ? 1 : 0;
}
