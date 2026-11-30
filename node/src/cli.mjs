// Entry: quickclip setup [--mode simple|advanced] [--lang xx] | quickclip customize [--lang xx] | quickclip uninstall [--lang xx]
import { needTty, out, getText, menu, banner } from './ui.mjs';
import { simpleFlow } from './simple.mjs';
import { advancedFlow } from './advanced.mjs';
import { customizeFlow } from './customize.mjs';
import { uninstallFlow } from './uninstall.mjs';

const [cmd = 'setup', ...rest] = process.argv.slice(2);
let mode = '';
for (let i = 0; i < rest.length; i++) {
  if (rest[i] === '--mode') mode = rest[++i];
  else if (rest[i] === '--lang') process.env.CLIP_LANG = rest[++i];
}
if (!['setup', 'customize', 'uninstall'].includes(cmd)) {
  out('Usage: quickclip setup [--mode simple|advanced] [--lang xx]\n       quickclip customize [--lang xx]\n       quickclip uninstall [--lang xx]\n');
  process.exit(2);
}
needTty();
banner(cmd === 'customize' ? 'CUSTOMISE YOUR COMPANY' : cmd === 'uninstall' ? 'REMOVE PAPERCLIP' : 'PAPERCLIP SETUP WIZARD');
let code;
if (cmd === 'customize') code = await customizeFlow();
else if (cmd === 'uninstall') code = await uninstallFlow();
else {
  if (!mode) mode = (await menu(getText('How do you want to set up?'), [getText('Simple (recommended)'), getText('Advanced')])) === 2 ? 'advanced' : 'simple';
  code = mode === 'advanced' ? await advancedFlow() : await simpleFlow();
}
process.exit(code);
