// Entry: quickclip setup [--mode simple|advanced] [--lang xx] | quickclip customize [--lang xx] | quickclip uninstall [--lang xx]
import { needTty, out, getText, menu, banner } from './ui.mjs';
import { simpleFlow } from './simple.mjs';
import { advancedFlow } from './advanced.mjs';
import { customizeFlow } from './customize.mjs';
import { uninstallFlow } from './uninstall.mjs';
import { addAgentFlow } from './addagent.mjs';

const [cmd = 'setup', ...rest] = process.argv.slice(2);
let mode = '';
const extra = []; // everything that is not --mode / --lang, for add-agent's own flags
for (let i = 0; i < rest.length; i++) {
  if (rest[i] === '--mode') mode = rest[++i];
  else if (rest[i] === '--lang') process.env.CLIP_LANG = rest[++i];
  else extra.push(rest[i]);
}
if (cmd === 'start') { // start the server (Paperclip is offline) and stop
  const pc = await import('./pc.mjs');
  if (await pc.startServer()) { out(`${getText('Paperclip is running')}: ${pc.baseUrl()}\n`); process.exit(0); }
  out(`${getText('Paperclip did not start. Try: npx paperclipai run')}\n`); process.exit(1);
}
if (!['setup', 'customize', 'uninstall', 'add-agent', 'terminal'].includes(cmd)) {
  out('Usage: quickclip start\n       quickclip terminal   (a prompt for start, stop, restart, pause, resume, ...)\n       quickclip setup [--mode simple|advanced] [--lang xx]\n       quickclip customize [--lang xx]\n       quickclip add-agent [--type T] [--name N] [--role R] [--command C] [--url U] [--cwd D] [--model M]\n       quickclip uninstall [--lang xx]\n');
  process.exit(2);
}
needTty();
banner(cmd === 'customize' ? 'CUSTOMISE YOUR COMPANY' : cmd === 'uninstall' ? 'REMOVE PAPERCLIP' : cmd === 'add-agent' ? 'ADD AN AGENT' : cmd === 'terminal' ? 'PAPERCLIP TERMINAL' : 'PAPERCLIP SETUP WIZARD');
let code;
if (cmd === 'terminal') code = await (await import('./terminal.mjs')).terminalFlow();
else if (cmd === 'add-agent') code = await addAgentFlow(extra);
else if (cmd === 'customize') code = await customizeFlow();
else if (cmd === 'uninstall') code = await uninstallFlow();
else {
  if (!mode) mode = (await menu(getText('How do you want to set up?'), [getText('Simple (recommended)'), getText('Advanced')])) === 2 ? 'advanced' : 'simple';
  code = mode === 'advanced' ? await advancedFlow() : await simpleFlow();
}
process.exit(code);
