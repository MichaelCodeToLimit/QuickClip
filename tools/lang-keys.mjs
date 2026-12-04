// Lists every English text QuickClip passes to its translation helpers (one per line, sorted).
// Usage: node tools/lang-keys.mjs. Texts built with ${...} or $(...) are not listed and stay English.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = (d, ext) => fs.readdirSync(d, { recursive: true }).filter((f) => f.endsWith(ext)).map((f) => path.join(d, f));
const unNode = (s) => s.replace(/\\(.)/g, '$1');
const unPs = (s) => s.replace(/''/g, "'");

export function langKeys() {
  const keys = new Set();
  const nodeRe = /\b(?:getText|say|tip|menu|yesNo|text)\(\s*(?:'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)")/g;
  for (const f of files(path.join(root, 'node', 'src'), '.mjs')) {
    const s = fs.readFileSync(f, 'utf8');
    for (const m of s.matchAll(nodeRe)) keys.add(unNode(m[1] ?? m[2]));
    for (const m of s.matchAll(/\bmenu\([^\n]*?\[([^\]\n]*)\]/g)) for (const o of m[1].matchAll(/'((?:[^'\\]|\\.)*)'/g)) keys.add(unNode(o[1]));
  }
  const psRe = /(?:Get-Text|Write-Say|Write-Tip|Read-Menu|Read-YesNo|Read-Text)\s+(?:-\w+\s+)?(?:'((?:[^'\n]|'')*)'|"([^"$`\n]*)")/g;
  for (const f of files(path.join(root, 'powershell', 'files'), '.ps1')) {
    const s = fs.readFileSync(f, 'utf8');
    for (const m of s.matchAll(psRe)) keys.add(m[1] !== undefined ? unPs(m[1]) : m[2]);
    for (const m of s.matchAll(/Read-Menu[^\n]*?@\(([^)\n]*)\)/g)) for (const o of m[1].matchAll(/'((?:[^'\n]|'')*)'/g)) keys.add(unPs(o[1]));
  }
  // Not shown as text: a mode value and the terminal's own prompt name.
  for (const k of ['', 'authenticated', 'paperclip', 'prompt']) keys.delete(k);
  return [...keys].sort();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.stdout.write(langKeys().join('\n') + '\n');
