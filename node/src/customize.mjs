// Customise: add, remove and re-test agents of a company that is already set up.
import fs from 'node:fs';
import { say, out, getText, menu, text, yesNo } from './ui.mjs';
import { getConf, agentConfPath } from './conf.mjs';
import * as pc from './pc.mjs';
import { askAgent, CANCEL, mainConfPath, prove, saveAgentConf } from './simple.mjs';

// Paperclip must be running, ours to talk to, and signed in. -> boolean
export async function ensureReady() {
  if (!(await pc.serverUp())) {
    say('Starting Paperclip...');
    if (!(await pc.startServer())) { say('Paperclip did not start. Try: npx paperclipai run'); return false; }
  }
  if (!(await pc.isPaperclip())) { say(`Something else is using port ${pc.port()}, not Paperclip. Nothing was changed.`); return false; }
  if (!(await pc.whoami())) { say('QuickClip could not sign in to Paperclip on its own (it needs the local mode). Nothing was changed.'); return false; }
  return true;
}

export async function findCompany() {
  const id = getConf(mainConfPath(), 'COMPANY_ID');
  if (id) return { id, name: getConf(mainConfPath(), 'COMPANY') };
  const r = await pc.pcJson(['company', 'list', '--json'], 60);
  const list = Array.isArray(r.data) ? r.data.filter((c) => c && typeof c.id === 'string') : [];
  if (list.length <= 1) return list[0] ? { id: list[0].id, name: String(list[0].name || '') } : null;
  const c = list[(await menu(getText('Which company?'), list.map((x) => String(x.name || x.id)))) - 1];
  return { id: c.id, name: String(c.name || '') };
}

// Optional: login for Paperclip with an owner account (the person types their own email and password in the browser).
export async function accountFlow() {
  if (pc.getDeploymentMode() !== 'authenticated') {
    say('This turns on login for Paperclip. Paperclip restarts for a moment and QuickClip backs up its data first. Then you create the owner account yourself, with your own email and a password. From then on QuickClip also needs a one-time approval in your browser.');
    if (!(await yesNo(getText('Switch Paperclip to login mode?'), 'n'))) { say('Nothing was changed.'); return; }
    if (!(await pc.stopServer())) { say('Paperclip did not stop, so nothing was changed. Stop it yourself, then try again.'); return; }
    const backup = await pc.backupInstance();
    out(`${getText('A backup copy was saved to')} ${backup}\n`);
    try { pc.setDeploymentMode('authenticated'); } catch { await pc.restoreInstance(backup); say('Could not change the setting, so nothing was changed.'); await pc.startServer(); return; }
    if (!(await pc.startServer())) {
      await pc.stopServer(); await pc.restoreInstance(backup);
      say('Paperclip did not start in login mode, so the old settings were put back. Start it with: npx paperclipai run');
      await pc.startServer(); return;
    }
  } else say('Paperclip is already in login mode. QuickClip makes a new owner invite link.');
  const inv = await pc.ownerInvite(24);
  if (!inv.ok) { say('Could not get an owner invite link from Paperclip:'); out(inv.out.trim().split(/\r?\n/).slice(-3).join('\n') + '\n'); return; }
  out(`\n${getText('Open this link in your browser and create your owner account with your email and a password')}:\n  ${inv.url}\n${getText('The link works once and expires in 24 hours.')}\n\n`);
  await text(getText('Press Enter after you have created the account'), '');
  if (await pc.whoami()) say('QuickClip is already connected to your login.');
  else {
    say('Now QuickClip asks Paperclip to approve it. Follow the link it prints:');
    if ((await pc.authLogin()) && (await pc.whoami())) say('Done. QuickClip is connected to your login.');
    else say('QuickClip is not connected to your login yet. Run: npx paperclipai auth login   (then this tool works again)');
  }
  out(`${getText('Sign in at')} ${pc.baseUrl()}\n`);
}

export async function customizeFlow() {
  if (!(await ensureReady())) return 1;
  const co = await findCompany();
  if (!co) { say('No Paperclip company was found. Run the setup first.'); return 1; }
  out(`${getText('Company')}: ${co.name || co.id}\n`);
  for (let round = 0; round < 50; round++) {
    const c = await menu(getText('What do you want to do?'), [getText('List the agents'), getText('Add an agent'), getText('Remove an agent'), getText('Test the agents again'), getText('Create an owner login (email and password)'), getText('Quit')]);
    const agents = await pc.listAgents(co.id);
    if (c === 6) return 0;
    if (c === 5) { await accountFlow(); continue; }
    if (c === 1) {
      if (!agents.length) say('There are no agents yet.');
      for (const a of agents) out(`  ${a.name} (${a.adapterType}, ${a.status || '?'})\n`);
    } else if (c === 2) {
      const ag = await askAgent(agents.map((a) => String(a.name).toLowerCase()), { advanced: true, allowCancel: true });
      if (!ag || ag === CANCEL) continue;
      if (ag.adapter.kind === 'local') fs.mkdirSync(ag.config.cwd, { recursive: true });
      const r = await pc.hireAgent(co.id, { name: ag.name, role: ag.role, adapterType: ag.adapter.type, adapterConfig: ag.config, reason: `${ag.role} (added by QuickClip)` });
      if (!r.ok) { say('Could not create the agent:'); out(r.out.trim().split(/\r?\n/).slice(-4).join('\n') + '\n'); continue; }
      saveAgentConf(ag, r.id, co.id, 'customize');
      await prove(co.id, [{ ag, id: r.id, pending: r.pending }]);
    } else if (c === 3) {
      if (!agents.length) { say('There are no agents to remove.'); continue; }
      const i = await menu(getText('Which agent?'), [...agents.map((a) => String(a.name)), getText('Cancel')]);
      if (i > agents.length) continue;
      const a = agents[i - 1];
      if (!(await yesNo(`${getText('Remove')} ${a.name}? ${getText('This cannot be undone.')}`, 'n'))) { say('Nothing was removed.'); continue; }
      const bk = await pc.pcRun(['db:backup'], 120);
      if (bk.code !== 0) {
        // Seen on a real Paperclip (2026.1117.0): db:backup can fail with ECONNREFUSED on the database port.
        out(`${getText("Paperclip's own backup failed")}: ${bk.out.trim().split(/\r?\n/).pop()}\n`);
        if (!(await yesNo(getText('Make a QuickClip copy of the data instead? Paperclip stops for a moment.'), 'y'))) { say('Nothing was removed.'); continue; }
        if (!(await pc.stopServer())) { say('Paperclip did not stop, so nothing was removed.'); continue; }
        out(`${getText('A backup copy was saved to')} ${await pc.backupInstance()}\n`);
        if (!(await ensureReady())) return 1;
      }
      if (await pc.deleteAgent(a.id)) { fs.rmSync(agentConfPath(a.name), { force: true }); out(`${getText('Removed')}: ${a.name}\n`); }
      else say('Paperclip refused to remove it (an agent with cost history is kept). You can terminate it from Paperclip instead.');
    } else if (c === 4) {
      if (!agents.length) { say('There are no agents to test.'); continue; }
      await prove(co.id, agents.map((a) => ({ ag: { name: String(a.name), type: a.adapterType }, id: a.id, pending: /pending/i.test(String(a.status || '')) })));
    }
  }
  return 0;
}
