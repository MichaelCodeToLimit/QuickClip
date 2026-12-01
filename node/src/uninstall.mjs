// Uninstall: remove everything (backup first, one yes/no), or only stop Paperclip and its service (keeping data).
import fs from 'node:fs';
import { say, out, getText, menu, yesNo } from './ui.mjs';
import { agentsDir } from './conf.mjs';
import * as pc from './pc.mjs';
import { mainConfPath } from './simple.mjs';
import { disableAutostart } from './autostart.mjs';

const INSTANCE = 'default';

export async function uninstallFlow() {
  if (!fs.existsSync(pc.instanceDir(INSTANCE)) && !(await pc.serverUp())) { say('Nothing to remove: no Paperclip data was found.'); return 0; }
  const c = await menu(getText('What do you want to do?'), [
    getText('Remove everything (Paperclip, all its companies, agents and data; a backup is saved first)'),
    getText('Only stop Paperclip and remove its background service (keeps all your data)'),
    getText('Cancel')]);
  if (c === 3) { say('Nothing was changed.'); return 0; }
  if (c === 2) {
    if (!(await pc.stopServer())) { say('Paperclip did not stop. Stop it yourself, then run this again.'); return 1; }
    await pc.pcRun(['service', 'uninstall', '--instance', INSTANCE], 60); // best effort: there may be no service
    if (disableAutostart()) say('Removed the automatic start when you sign in.');
    say('Stopped Paperclip and removed its background service. Your companies, agents and data were kept.');
    return 0;
  }
  say('This deletes every company, agent, task and secret key in this Paperclip instance. QuickClip saves a backup copy first.');
  if (!(await yesNo(getText('Remove everything now?'), 'n'))) { say('Nothing was changed.'); return 0; }
  if (!(await pc.stopServer())) { say('Paperclip did not stop, so nothing was deleted. Stop it yourself, then run this again.'); return 1; }
  const backup = await pc.backupInstance(INSTANCE);
  if (disableAutostart()) say('Removed the automatic start when you sign in.');
  fs.rmSync(pc.instanceDir(INSTANCE), { recursive: true, force: true });
  fs.rmSync(agentsDir(), { recursive: true, force: true });
  fs.rmSync(mainConfPath(), { force: true });
  fs.rmSync(pc.serverLogPath(), { force: true }); // Paperclip's output, which can hold a one-time owner link
  out(`${getText('Removed')}: ${pc.instanceDir(INSTANCE)}\n`);
  out(`${getText('A backup copy was saved to')} ${backup}. ${getText('Delete it yourself when you are sure you do not need it.')}\n`);
  return 0;
}
