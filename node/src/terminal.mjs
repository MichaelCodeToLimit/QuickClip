// Paperclip terminal: a small prompt for everyday commands (start, stop, restart, pause and resume agents, ...).
// Everything goes through QuickClip's own helpers or Paperclip's CLI; nothing here is new to Paperclip.
import { spawn } from 'node:child_process';
import { say, out, getText, text, inputEnded } from './ui.mjs';
import * as pc from './pc.mjs';
import { findCompany } from './customize.mjs';

const HELP = [
  ['status', 'Is Paperclip running? Its address and login mode'],
  ['start', 'Start Paperclip'],
  ['stop', 'Stop Paperclip'],
  ['restart', 'Stop and start Paperclip'],
  ['open', 'Open Paperclip in your browser'],
  ['agents', 'List the agents'],
  ['pause <name|all>', 'Pause an agent, or all of them'],
  ['resume <name|all>', 'Resume a paused agent, or all of them'],
  ['wake <name>', 'Wake an agent now (a quick test run)'],
  ['backup', "Save a copy of Paperclip's data (Paperclip's own backup)"],
  ['help', 'Show this list'],
  ['exit', 'Close the terminal'],
];
const showHelp = () => { for (const [c, d] of HELP) out(`  ${c.padEnd(19)} ${getText(d)}\n`); };

function openBrowser(url) {
  if (process.env.CLIP_TEST) return; // tests only check what is printed
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try { spawn(cmd, args, { stdio: 'ignore', detached: true, windowsHide: true }).unref(); } catch { /* no browser opener */ }
}

// Signed in and a company found, for the agent commands. -> { id } or null (with the reason already said)
async function company() {
  if (!(await pc.serverUp())) { say('Paperclip is not running. Type: start'); return null; }
  if (!(await pc.ensureSignedIn())) { say('QuickClip could not sign in to Paperclip. If it is in login mode, run: npx paperclipai auth login'); return null; }
  const co = await findCompany();
  if (!co) say('No Paperclip company was found. Run the setup first.');
  return co;
}
// The agents a name points at: one by name (any case), or every agent for "all".
async function pick(co, name) {
  const all = await pc.listAgents(co.id);
  if (!name) { say('Add the agent name, or all. Type agents to see the names.'); return []; }
  const hit = name.toLowerCase() === 'all' ? all : all.filter((a) => String(a.name).toLowerCase() === name.toLowerCase());
  if (!hit.length) say(`${getText('No agent called')} ${name}. ${getText('Type agents to see the names.')}`);
  return hit;
}

async function run(cmd, arg) {
  if (cmd === 'help' || cmd === '?') return showHelp();
  if (cmd === 'status') {
    if (!(await pc.serverUp())) return say('Paperclip is not running. Type: start');
    const mode = pc.getDeploymentMode() === 'authenticated' ? getText('login on (email and password)') : getText('no login (this computer only)');
    return out(`${getText('Paperclip is running')}: ${pc.baseUrl()}   (${mode})\n`);
  }
  if (cmd === 'start') { say('Starting Paperclip...'); return (await pc.startServer()) ? out(`${getText('Paperclip is running')}: ${pc.baseUrl()}\n`) : say('Paperclip did not start. Try: npx paperclipai run'); }
  if (cmd === 'stop') { if (!(await pc.serverUp())) return say('Paperclip is not running.'); return (await pc.stopServer()) ? say('Paperclip stopped.') : say('Paperclip did not stop.'); }
  if (cmd === 'restart') {
    if ((await pc.serverUp()) && !(await pc.stopServer())) return say('Paperclip did not stop, so it was not restarted.');
    say('Starting Paperclip...');
    return (await pc.startServer()) ? out(`${getText('Paperclip is running')}: ${pc.baseUrl()}\n`) : say('Paperclip did not start. Try: npx paperclipai run');
  }
  if (cmd === 'open') { if (!(await pc.serverUp())) return say('Paperclip is not running. Type: start'); out(`${getText('Opening')} ${pc.baseUrl()}\n`); return openBrowser(pc.baseUrl()); }
  if (cmd === 'backup') { const r = await pc.pcRun(['db:backup'], 120); return r.code === 0 ? say('Backup saved (Paperclip keeps it in its data folder).') : out(`${getText("Paperclip's own backup failed")}: ${r.out.trim().split(/\r?\n/).pop()}\n`); }
  if (['agents', 'pause', 'resume', 'wake'].includes(cmd)) {
    const co = await company(); if (!co) return;
    if (cmd === 'agents') {
      const all = await pc.listAgents(co.id);
      if (!all.length) return say('There are no agents yet.');
      for (const a of all) out(`  ${a.name} (${a.adapterType}, ${a.status || '?'})\n`);
      return;
    }
    if (cmd === 'wake' && arg.toLowerCase() === 'all') return say('Wake one agent at a time: wake <name>.');
    for (const a of await pick(co, arg)) {
      if (cmd === 'wake') { const t = await pc.testAgent(co.id, a.id); out(t.ok ? `  + ${a.name}: ${getText('woke OK')}\n` : `  x ${a.name}: ${t.reason}\n`); }
      else out((await pc.setAgentPaused(a.id, cmd === 'pause')) ? `  ${a.name}: ${getText(cmd === 'pause' ? 'paused' : 'resumed')}\n` : `  x ${a.name}: ${getText('Paperclip refused')}\n`);
    }
    return;
  }
  say(`${getText('Unknown command')}: ${cmd}. ${getText('Type help for the list.')}`);
}

export async function terminalFlow() {
  say('Type a command and press Enter. Type help for the list, exit to close.');
  showHelp();
  for (let i = 0; i < 10000; i++) {
    const line = (await text('paperclip', '')).trim();
    if (!line) { if (inputEnded()) return 0; continue; }
    const [cmd, ...rest] = line.split(/\s+/);
    const c = cmd.toLowerCase();
    if (c === 'exit' || c === 'quit') return 0;
    await run(c, rest.join(' '));
  }
  return 0;
}
