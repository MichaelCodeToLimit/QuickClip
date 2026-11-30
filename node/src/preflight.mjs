// Checks that run before anything is installed.
import fs from 'node:fs';
import { say, getText, userHome } from './ui.mjs';
import { runCapture } from './pc.mjs';

// Paperclip needs Node.js 24.11 or newer.
export function checkNode(v = process.versions.node) {
  const [maj, min] = v.split('.').map(Number);
  const ok = maj > 24 || (maj === 24 && min >= 11);
  return { ok, msg: ok ? `Node.js ${v}` : getText(`Paperclip needs Node.js 24.11 or newer, and this computer has ${v}. Install the current LTS from https://nodejs.org, open a new terminal window, and run QuickClip again.`) };
}
// An empty answer (npm did not reply) is not a reason to block.
export const isPublicRegistry = (url) => !url || /^https?:\/\/registry\.npmjs\.org\/?$/i.test(url.trim());

export async function preflight() {
  const n = checkNode();
  if (!n.ok) { say(n.msg); return false; }
  const r = await runCapture('npm', ['config', 'get', 'registry'], 30);
  const reg = r.code === 0 ? r.out.trim().split(/\r?\n/).pop() : '';
  if (!isPublicRegistry(reg)) say(`Your npm uses ${reg} instead of the public registry. If installing Paperclip fails with "E404", QuickClip will try again with https://registry.npmjs.org.`);
  try {
    const s = fs.statfsSync(userHome());
    if (s.bavail * s.bsize < 1e9) say('Warning: less than 1 GB of free disk space. Paperclip may not install.');
  } catch { /* cannot tell, carry on */ }
  return true;
}
