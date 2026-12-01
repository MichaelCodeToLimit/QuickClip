// Customise: add, remove and re-test agents of a company that is already set up.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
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
  if (!(await pc.ensureSignedIn())) { say('QuickClip could not sign in to Paperclip. If it is in login mode, approve QuickClip in your browser (run: npx paperclipai auth login), then run this again. Nothing was changed.'); return false; }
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
  const log = pc.serverLogPath();
  let claimUrl = '';
  if (pc.getDeploymentMode() === 'authenticated') {
    say('Paperclip is already in login mode. To show your owner link, Paperclip restarts for a moment.');
    if (!(await yesNo(getText('Restart Paperclip now?'), 'y'))) { say('Nothing was changed.'); return; }
    if (!(await pc.stopServer())) { say('Paperclip did not stop, so nothing was changed. Stop it yourself, then try again.'); return; }
    if (!(await pc.startServer(undefined, { log }))) { say('Paperclip did not start. Start it with: npx paperclipai run'); return; }
    claimUrl = await pc.readBoardClaimUrl(log);
  } else {
    say('This turns on login for Paperclip. Paperclip restarts for a moment and QuickClip backs up its data first. Then you create the owner account yourself, with your own email and a password. From then on QuickClip also needs a one-time approval in your browser.');
    if (!(await yesNo(getText('Switch Paperclip to login mode?'), 'n'))) { say('Nothing was changed.'); return; }
    if (!(await pc.stopServer())) { say('Paperclip did not stop, so nothing was changed. Stop it yourself, then try again.'); return; }
    const backup = await pc.backupInstance();
    out(`${getText('A backup copy was saved to')} ${backup}\n`);
    try { pc.setDeploymentMode('authenticated'); } catch { await pc.restoreInstance(backup); say('Could not change the setting, so nothing was changed.'); await pc.startServer(); return; }
    if (!(await pc.startServer(undefined, { log }))) {
      await pc.stopServer(); await pc.restoreInstance(backup);
      say('Paperclip did not start in login mode, so the old settings were put back. Start it with: npx paperclipai run');
      await pc.startServer(); return;
    }
    claimUrl = await pc.readBoardClaimUrl(log);
  }
  if (claimUrl) {
    // The claim link is Paperclip's own way to hand an existing company to a new owner: after you sign in, "Claim" makes your
    // account the instance admin and an active owner of every existing company.
    out(`\n${getText('Copy this link first (select it and copy it)')}:\n  ${claimUrl}\n\n${getText('Then:')}\n  1. ${getText('Open Paperclip in your browser')} (${pc.baseUrl()}) ${getText('and create your account with your own email and a password.')}\n  2. ${getText('After the account is created, open a NEW browser tab and paste the link you copied.')}\n  3. ${getText('Press Claim (accept the invitation). That makes your account the owner of your Paperclip organisation.')}\n${getText('The link works once. QuickClip never sees your password.')}\n\n`);
  } else {
    say('Paperclip did not offer an owner-claim link (an owner may already exist). QuickClip makes an invite link instead.');
    const inv = await pc.ownerInvite(24);
    if (!inv.ok) { say('Could not get an owner invite link from Paperclip:'); out(inv.out.trim().split(/\r?\n/).slice(-3).join('\n') + '\n'); return; }
    out(`\n${getText('Copy this link first (select it and copy it)')}:\n  ${inv.url}\n\n${getText('Then:')}\n  1. ${getText('Open Paperclip in your browser')} (${pc.baseUrl()}) ${getText('and create your account with your own email and a password.')}\n  2. ${getText('After the account is created, open a NEW browser tab and paste the link you copied.')}\n  3. ${getText('Accept the invitation there.')}\n${getText('The link works once and expires in 24 hours.')}\n`);
    say('If Paperclip then says "No organization access", the account is not yet an owner of your company. Run this item again after restarting Paperclip, or add the account as a member in Paperclip.');
  }
  await text(getText('Press Enter after you have created the account'), '');
  if (await pc.whoami()) say('QuickClip is already connected to your login.');
  else {
    say('Now QuickClip asks Paperclip to approve it. Follow the link it prints:');
    if ((await pc.authLogin()) && (await pc.whoami())) say('Done. QuickClip is connected to your login.');
    else say('QuickClip is not connected to your login yet. Run: npx paperclipai auth login   (then this tool works again)');
  }
  out(`${getText('Sign in at')} ${pc.baseUrl()}\n`);
}

// Optional: guided steps to host Paperclip on Render. QuickClip never touches the person's Render account, password or API key:
// it prints what to click, and writes the two secrets Paperclip needs to a private file (not to the screen).
// Settings come from Paperclip's Docker docs (image, port 3100, data folder /paperclip, secrets, claim in the browser).
// Render's own screens and prices were not checked here, so the steps say to follow Render's pages where they differ.
export async function renderFlow() {
  say('This guides you through running Paperclip on Render, so it is online all the time. It costs money: Render needs a paid service with a disk, because Paperclip keeps its data in one folder that must survive restarts. Check the price on https://render.com/pricing before you start. QuickClip does not touch your Render account.');
  out(`\n${getText('Step 1: create your Render account (skip this if you have one)')}\n`);
  out('  1. Open https://render.com and choose Get Started (or Sign Up).\n  2. Sign up with GitHub, Google, GitLab or your email, and confirm your email if Render asks.\n  3. Add a payment method in Account Settings > Billing, because a disk needs a paid service.\n  (These are the usual steps. If Render\'s pages look different, follow Render\'s.)\n');
  await text(getText('Press Enter when your Render account is ready'), '');
  const f = path.join(path.dirname(mainConfPath()), 'render-paperclip.env.txt');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, `BETTER_AUTH_SECRET=${crypto.randomBytes(32).toString('hex')}\nPAPERCLIP_TOOL_ACTION_SIGNING_SECRET=${crypto.randomBytes(32).toString('hex')}\n`, { mode: 0o600 });
  out(`\n${getText('Step 2: create the service')}\n`);
  out(`  In the Render dashboard choose New > Web Service, then deploy an existing image (a Docker image from a registry).\n  Image:               ghcr.io/paperclipai/paperclip:latest\n  Instance type:       a paid one (Free cannot keep a disk). The image is large; if it will not start, pick a bigger size.\n  Environment variables (add all of these):\n    BETTER_AUTH_SECRET                     copy from ${f}\n    PAPERCLIP_TOOL_ACTION_SIGNING_SECRET   copy from ${f}\n    PAPERCLIP_PUBLIC_URL                   https://<your service name>.onrender.com\n    PORT                                   3100\n  Disk:                add a disk, mount path /paperclip, size 10 GB or more\n  Health check path:   /api/health\n  Keep ${f} private and keep the same values every time you redeploy. Do not share or commit it.\n`);
  out(`\n${getText('Step 3: claim it')}\n  When Render shows the service as live, open its address, choose Sign in / Create account, then Create one, then Claim this instance. The first person to claim it becomes the admin, so do this before you share the address. Paperclip then asks for an organisation, a first agent and a model connection.\n`);
  say('Not checked by QuickClip: the exact Render screen names, the right instance size, and the price. QuickClip\'s own tools (setup, add agent, customise) still work only with the Paperclip on this computer.');
}

export async function customizeFlow() {
  if (!(await ensureReady())) return 1;
  const co = await findCompany();
  if (!co) { say('No Paperclip company was found. Run the setup first.'); return 1; }
  out(`${getText('Company')}: ${co.name || co.id}\n`);
  for (let round = 0; round < 50; round++) {
    const c = await menu(getText('What do you want to do?'), [getText('List the agents'), getText('Add an agent'), getText('Remove an agent'), getText('Test the agents again'), getText('Create an owner login (email and password)'), getText('Host Paperclip on Render (guided, costs money)'), getText('Quit')]);
    const agents = await pc.listAgents(co.id);
    if (c === 7) return 0;
    if (c === 6) { await renderFlow(); continue; }
    if (c === 5) { await accountFlow(); continue; }
    if (c === 1) {
      if (!agents.length) say('There are no agents yet.');
      for (const a of agents) out(`  ${a.name} (${a.adapterType}, ${a.status || '?'})\n`);
    } else if (c === 2) {
      const ag = await askAgent(agents.map((a) => String(a.name).toLowerCase()), { allowCancel: true });
      if (!ag || ag === CANCEL) continue;
      if (ag.adapter.kind === 'local') fs.mkdirSync(ag.config.cwd, { recursive: true });
      const r = await pc.hireAgent(co.id, { name: ag.name, role: ag.role, title: ag.title, adapterType: ag.adapter.type, adapterConfig: ag.config, reason: `${ag.role} (added by QuickClip)` });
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
