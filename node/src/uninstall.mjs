// Uninstall: stop Paperclip and its service (keeping data), or reset the instance (backup + typed confirmation).
import fs from 'node:fs';
import { say, out, getText, menu, text } from './ui.mjs';
import { agentsDir } from './conf.mjs';
import * as pc from './pc.mjs';
import { mainConfPath } from './simple.mjs';

const INSTANCE = 'default';

export async function uninstallFlow() {
  if (!fs.existsSync(pc.instanceDir(INSTANCE)) && !(await pc.serverUp())) { say('Nothing to remove: no Paperclip data was found.'); return 0; }
  const c = await menu(getText('What do you want to remove?'), [
    getText('Stop Paperclip and remove its background service (keeps all your data)'),
    getText('Reset Paperclip: delete all its companies, agents and data'),
    getText('Cancel')]);
  if (c === 3) { say('Nothing was changed.'); return 0; }
  if (c === 1) {
    if (!(await pc.stopServer())) { say('Paperclip did not stop. Stop it yourself, then run this again.'); return 1; }
    await pc.pcRun(['service', 'uninstall', '--instance', INSTANCE], 60); // best effort: there may be no service
    say('Stopped Paperclip and removed its background service. Your companies, agents and data were kept.');
    return 0;
  }
  say('This deletes every company, agent, task and secret key in this Paperclip instance. QuickClip saves a backup copy first.');
  const typed = (await text(getText(`Type the instance name (${INSTANCE}) to confirm`), '')).trim();
  if (typed !== INSTANCE) { say('That did not match, so nothing was deleted.'); return 1; }
  if (!(await pc.stopServer())) { say('Paperclip did not stop, so nothing was deleted. Stop it yourself, then run this again.'); return 1; }
  const backup = await pc.backupInstance(INSTANCE);
  fs.rmSync(pc.instanceDir(INSTANCE), { recursive: true, force: true });
  fs.rmSync(agentsDir(), { recursive: true, force: true });
  fs.rmSync(mainConfPath(), { force: true });
  out(`${getText('Removed')}: ${pc.instanceDir(INSTANCE)}\n`);
  out(`${getText('A backup copy was saved to')} ${backup}. ${getText('Delete it yourself when you are sure you do not need it.')}\n`);
  return 0;
}
