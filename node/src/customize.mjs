// Customise: add, remove and re-test agents of a company that is already set up.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { say, out, getText, menu, text, yesNo } from './ui.mjs';
import { getConf, setConf, agentConfPath } from './conf.mjs';
import { autostartFile, enableAutostart } from './autostart.mjs';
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
    out(`\n${getText('Copy this link first (select it and copy it)')}:\n  ${inv.url}\n\n${getText('Then:')}\n  1. ${getText('Open Paperclip in your browser')} (${pc.baseUrl()}) ${getText('and create your account with your own email and a password.')}\n  2. ${getText('After the account is created, open a NEW browser tab and paste the link you copied.')}\n  3. ${getText('Accept the invitation there.')}\n${getText('The link works once and expires in 24 hours.')}\n`);  }
  await text(getText('Press Enter after you have created the account'), '');
  if (await pc.whoami()) say('QuickClip is already connected to your login.');
  else {
    say('Now QuickClip asks Paperclip to approve it. Follow the link it prints:');
    if ((await pc.authLogin()) && (await pc.whoami())) say('Done. QuickClip is connected to your login.');
    else say('QuickClip is not connected to your login yet. Run: npx paperclipai auth login   (then this tool works again)');
  }
  // Seen on a real PC: an account made through the invite link signed in fine but got "No organization access". Only Paperclip's
  // board claim makes an account an owner, so QuickClip checks (a connected owner sees the company) and finishes that step itself.
  if ((await pc.whoami()) && !(await ownsCompany())) {
    say('Your account is not the owner of your company yet. One more step:');
    if (!claimUrl && (await pc.stopServer()) && (await pc.startServer(undefined, { log }))) claimUrl = await pc.readBoardClaimUrl(log);
    if (!claimUrl) say('Paperclip did not offer an owner-claim link, so QuickClip cannot finish this. In Paperclip, an owner can add your account as a member of the company.');
    else {
      out(`  1. ${getText('In the browser where you are signed in, open this link:')}\n     ${claimUrl}\n  2. ${getText('Press Claim.')}\n`);
      await text(getText('Press Enter after you have pressed Claim'), '');
      say((await ownsCompany()) ? 'Done. Your account is now the owner of your company.' : 'Your account still cannot see the company. Check that you pressed Claim while signed in with your new account, then run this item again.');
    }
  }
  out(`${getText('Sign in at')} ${pc.baseUrl()}\n`);
}
// Does the signed-in account see at least one company? An account without access gets an empty list or an error.
async function ownsCompany() {
  const r = await pc.pcJson(['company', 'list', '--json'], 60);
  return Array.isArray(r.data) && r.data.length > 0;
}

// The way back from the owner login: Paperclip's local mode again (no password, only this computer can open it). The company, agents and
// accounts stay in Paperclip's database; QuickClip backs up first and puts the old settings back if Paperclip will not start. The Tailscale
// settings (BIND, HOSTS) are cleared, because other devices need the login.
export async function loginOffFlow() {
  say('This turns the login off again. Paperclip goes back to the simple mode: no password, and only this computer can open it. Your company, agents and accounts are kept. Paperclip restarts for a moment and QuickClip backs up its data first. Using Paperclip from your other devices (Tailscale) stops working.');
  if (!(await yesNo(getText('Turn the login off?'), 'n'))) { say('Nothing was changed.'); return; }
  if (!(await pc.stopServer())) { say('Paperclip did not stop, so nothing was changed. Stop it yourself, then try again.'); return; }
  const backup = await pc.backupInstance();
  out(`${getText('A backup copy was saved to')} ${backup}\n`);
  try { pc.setDeploymentMode('local_trusted'); } catch { await pc.restoreInstance(backup); say('Could not change the setting, so nothing was changed.'); await pc.startServer(); return; }
  pc.dropStaleCredential(); // the sign-in saved while the login was on would make Paperclip act as that account (403 on the company)
  const binding = pc.serverEnv();
  setConf(mainConfPath(), 'BIND', ''); setConf(mainConfPath(), 'HOSTS', '');
  const auto = autostartFile();
  if (auto && fs.existsSync(auto)) enableAutostart(); // start-at-sign-in without the Tailscale settings
  if (!(await pc.startServer())) {
    await pc.stopServer(); await pc.restoreInstance(backup);
    if (binding.PAPERCLIP_BIND) setConf(mainConfPath(), 'BIND', binding.PAPERCLIP_BIND);
    if (binding.PAPERCLIP_ALLOWED_HOSTNAMES) setConf(mainConfPath(), 'HOSTS', binding.PAPERCLIP_ALLOWED_HOSTNAMES);
    if (auto && fs.existsSync(auto)) enableAutostart();
    say('Paperclip did not start without the login, so the old settings were put back.');
    await pc.startServer(); return;
  }
  if (await pc.ensureSignedIn()) out(`${getText('Done. The login is off. Open Paperclip on this computer at')} ${pc.baseUrl()}\n`);
  else say('The login is off, but QuickClip could not sign in on its own yet. Close this tool and open it again.');
}

// Optional: guided steps to host Paperclip on Render. QuickClip never touches the person's Render account, password or API key:
// it prints what to click, and writes the two secrets Paperclip needs to a private file (not to the screen).
// Settings come from Paperclip's Docker docs (image, port 3100, data folder /paperclip, secrets, claim in the browser).
// Render's own screens and prices were not checked here, so the steps say to follow Render's pages where they differ.
// The two secrets Paperclip's Docker image needs (from its Docker docs), in a private file next to QuickClip's settings. -> the file
function writeSecretsFile(name) {
  const f = path.join(path.dirname(mainConfPath()), name);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, `BETTER_AUTH_SECRET=${crypto.randomBytes(32).toString('hex')}\nPAPERCLIP_TOOL_ACTION_SIGNING_SECRET=${crypto.randomBytes(32).toString('hex')}\n`, { mode: 0o600 });
  return f;
}

// Optional, free: use the Paperclip on this computer from your phone or other computers over Tailscale (free Personal plan).
// QuickClip does the steps from Paperclip's "Tailscale Private Access" guide itself: it reads this computer's Tailscale name,
// turns on login (the owner-login item) if needed, saves BIND=tailnet and HOSTS=<its names> (handed to Paperclip as PAPERCLIP_BIND and
// PAPERCLIP_ALLOWED_HOSTNAMES on every start, see pc.serverEnv) so every
// start (start script, start at sign-in) uses PAPERCLIP_BIND=tailnet, restarts Paperclip and prints the one link to open.
export async function tailscaleFlow() {
  say('Use your Paperclip from your phone or another computer, for free. It works while this computer is on.');
  let ts = pc.tailscaleExe();
  if (!ts) {
    out(`\n${getText('First install Tailscale (free) on this computer and on your phone')}: https://tailscale.com/download\n${getText('Sign in with the same account on both.')}\n`);
    await text(getText('Press Enter when that is done'), '');
    ts = pc.tailscaleExe();
    if (!ts) { say('QuickClip still cannot find Tailscale on this computer. Install it, then choose this again. Nothing was changed.'); return; }
  }
  const host = await pc.tailscaleName(ts);
  if (!host || !/^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/.test(host)) { say('Tailscale is installed but not signed in here. Open the Tailscale app, sign in, then choose this again. Nothing was changed.'); return; }
  out(`${getText('This computer on Tailscale')}: ${host}\n`);
  if (pc.getDeploymentMode() !== 'authenticated') {
    say('Your other devices need a Paperclip login (email and password). QuickClip sets that up first.');
    await accountFlow();
    if (pc.getDeploymentMode() !== 'authenticated') { say('Login was not turned on, so nothing more was changed.'); return; }
  }
  if (!(await yesNo(getText('Restart Paperclip now so your other devices can reach it?'), 'y'))) { say('Nothing more was changed.'); return; }
  // Both the full Tailscale name and its short form (my-pc), which also works inside your Tailscale network.
  setConf(mainConfPath(), 'BIND', 'tailnet');
  setConf(mainConfPath(), 'HOSTS', [...new Set([host, host.split('.')[0]])].join(','));
  const auto = autostartFile();
  if (auto && fs.existsSync(auto)) enableAutostart(); // keep start-at-sign-in the same
  await pc.stopServer();
  if (!(await pc.startServer())) { say('Paperclip did not start. Start it with the start script (clip-start).'); return; }
  out(`\n${getText('Done. On your phone or other computer, with Tailscale on, open')}:\n  http://${host}:${pc.port()}\n${getText('Sign in there with your Paperclip email and password.')}\n`);
}

// Optional, free: run Paperclip all the time on an Oracle Cloud "Always Free" Arm server, reached privately over Tailscale (no port opened to
// the internet). Oracle (per its free-tier page): Arm A1 1,500 OCPU hours and 9,000 GB hours a month, 200 GB block storage, free for an
// unlimited time, card needed to sign up. Paperclip: official Docker image for amd64 and arm64, data in /paperclip, two secrets, claim in the
// browser. QuickClip never touches the Oracle account; it prints the steps and writes the secrets to a private file.
export async function oracleFlow() {
  say('This guides you through running Paperclip all the time on a free Oracle Cloud server (Oracle\'s "Always Free" tier). Oracle asks for a card when you sign up, to check who you are. It is more technical than Render: you copy a few commands into the server. QuickClip does not touch your Oracle account.');
  out(`\n${getText('Step 1: create your Oracle Cloud account (skip this if you have one)')}\n  1. Open https://www.oracle.com/cloud/free/ and choose Start for free.\n  2. Fill in your details and the card check. Always Free resources stay free with no time limit (Oracle's words).\n  (These are the usual steps. If Oracle's pages look different, follow Oracle's.)\n`);
  await text(getText('Press Enter when your Oracle account is ready'), '');
  const f = writeSecretsFile('oracle-paperclip.env.txt');
  out(`\n${getText('Step 2: create the free server')}\n  In the Oracle Cloud console: Compute > Instances > Create instance.\n  Image: Ubuntu.   Shape: Ampere (VM.Standard.A1.Flex), for example 2 OCPUs and 12 GB memory (that stays inside the free monthly hours when it runs all month).\n  Save the SSH key Oracle offers. If Oracle says it is out of capacity, try again later or pick another availability domain.\n`);
  out(`\n${getText('Step 3: connect and install Docker and Tailscale')}\n  From this computer:   ssh -i <your key file> ubuntu@<server public IP>\n  Then on the server:\n    curl -fsSL https://get.docker.com | sudo sh\n    curl -fsSL https://tailscale.com/install.sh | sh\n    sudo tailscale up          (sign in with the same Tailscale account as your other devices)\n  Do not open port 3100 to the internet in Oracle's settings; you reach Paperclip over Tailscale.\n`);
  out(`\n${getText('Step 4: start Paperclip on the server')}\n  Copy the secrets file to the server (from this computer):\n    scp -i <your key file> "${f}" ubuntu@<server public IP>:paperclip.env\n  Then on the server (use the server's Tailscale name, from the Tailscale app):\n    sudo docker run -d --name paperclip --restart unless-stopped -p 3100:3100 --env-file paperclip.env \\\n      -e PAPERCLIP_PUBLIC_URL=http://<server tailscale name>:3100 -e PAPERCLIP_ALLOWED_HOSTNAMES=<server tailscale name> \\\n      -v /home/ubuntu/paperclip-data:/paperclip ghcr.io/paperclipai/paperclip:latest\n  Keep ${f} private and keep the same values when you start it again.\n`);
  out(`\n${getText('Step 5: claim it')}\n  On a device with Tailscale, open http://<server tailscale name>:3100, choose Sign in / Create account, then Create one, then Claim this instance. The first person to claim it becomes the admin.\n`);
  say('Not checked by QuickClip: Oracle\'s exact screen names, free capacity in your region, and Paperclip running on that server. The image, data folder, secrets and claim step follow Paperclip\'s Docker docs. QuickClip\'s own tools still manage only the Paperclip on this computer.');
}

export async function renderFlow() {
  say('This guides you through running Paperclip on Render, so it is online all the time. It costs money: Render needs a paid service with a disk, because Paperclip keeps its data in one folder that must survive restarts. Check the price on https://render.com/pricing before you start. QuickClip does not touch your Render account.');
  out(`\n${getText('Step 1: create your Render account (skip this if you have one)')}\n`);
  out('  1. Open https://render.com and choose Get Started (or Sign Up).\n  2. Sign up with GitHub, Google, GitLab or your email, and confirm your email if Render asks.\n  3. Add a payment method in Account Settings > Billing, because a disk needs a paid service.\n  (These are the usual steps. If Render\'s pages look different, follow Render\'s.)\n');
  await text(getText('Press Enter when your Render account is ready'), '');
  const f = writeSecretsFile('render-paperclip.env.txt');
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
    const c = await menu(getText('What do you want to do?'), [getText('List the agents'), getText('Add an agent'), getText('Remove an agent'), getText('Test the agents again'), getText(pc.getDeploymentMode() === 'authenticated' ? 'Owner login: show the link again, or turn the login off' : 'Create an owner login (email and password)'), getText('Host Paperclip on Render (guided, costs money)'), getText('Use Paperclip from your other devices (Tailscale, free)'), getText('Host Paperclip on Oracle Cloud (guided, free tier, credit card required)'), getText('Quit')]);
    const agents = await pc.listAgents(co.id);
    if (c === 9) return 0;
    if (c === 7) { await tailscaleFlow(); continue; }
    if (c === 8) { await oracleFlow(); continue; }
    if (c === 6) { await renderFlow(); continue; }
    if (c === 5) {
      if (pc.getDeploymentMode() !== 'authenticated') { await accountFlow(); continue; }
      const s = await menu(getText('Login is on. What do you want to do?'), [getText('Show the owner link again (if your account has no access yet)'), getText('Turn the login off (no password, this computer only)'), getText('Back')]);
      if (s === 1) await accountFlow(); else if (s === 2) await loginOffFlow();
      continue;
    }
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
      for (const a of agents) if (await pc.ensureCliEngine(a)) out(`  ${a.name}: ${getText("switched to Paperclip's CLI engine (its default engine fails to start agents on Windows)")}\n`);
      await prove(co.id, agents.map((a) => ({ ag: { name: String(a.name), type: a.adapterType }, id: a.id, pending: /pending/i.test(String(a.status || '')) })));
    }
  }
  return 0;
}
