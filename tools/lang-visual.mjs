// Windows terminals (conhost, Windows Terminal) draw text left to right only and do not join Arabic letters
// (microsoft/terminal#538). For Arabic and Hebrew this writes lang/<code>.visual.txt: each translation already
// shaped and put in display order, which QuickClip uses on Windows (CLIP_RTL=logical turns that off).
// Usage: node tools/lang-visual.mjs   (run after changing ar.txt or he.txt)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const RTL_LANGS = ['ar', 'he'];
const RTL = /[֐-ࣿיִ-﷿ﹰ-﻿]/;

// Arabic letters: [code, first presentation form, D = joins both sides | R = joins only to the letter before].
// Forms follow in the order isolated, final (, initial, medial) in Unicode's Arabic Presentation Forms-B block.
const LETTERS = [[0x622, 0xFE81, 'R'], [0x623, 0xFE83, 'R'], [0x624, 0xFE85, 'R'], [0x625, 0xFE87, 'R'], [0x626, 0xFE89, 'D'],
  [0x627, 0xFE8D, 'R'], [0x628, 0xFE8F, 'D'], [0x629, 0xFE93, 'R'], [0x62A, 0xFE95, 'D'], [0x62B, 0xFE99, 'D'], [0x62C, 0xFE9D, 'D'],
  [0x62D, 0xFEA1, 'D'], [0x62E, 0xFEA5, 'D'], [0x62F, 0xFEA9, 'R'], [0x630, 0xFEAB, 'R'], [0x631, 0xFEAD, 'R'], [0x632, 0xFEAF, 'R'],
  [0x633, 0xFEB1, 'D'], [0x634, 0xFEB5, 'D'], [0x635, 0xFEB9, 'D'], [0x636, 0xFEBD, 'D'], [0x637, 0xFEC1, 'D'], [0x638, 0xFEC5, 'D'],
  [0x639, 0xFEC9, 'D'], [0x63A, 0xFECD, 'D'], [0x641, 0xFED1, 'D'], [0x642, 0xFED5, 'D'], [0x643, 0xFED9, 'D'], [0x644, 0xFEDD, 'D'],
  [0x645, 0xFEE1, 'D'], [0x646, 0xFEE5, 'D'], [0x647, 0xFEE9, 'D'], [0x648, 0xFEED, 'R'], [0x649, 0xFEEF, 'R'], [0x64A, 0xFEF1, 'D']];
const FORM = new Map(LETTERS.map(([c, base, t]) => [c, { base, dual: t === 'D' }]));
const LAM_ALEF = new Map([[0x622, 0xFEF5], [0x623, 0xFEF7], [0x625, 0xFEF9], [0x627, 0xFEFB]]); // isolated; final is +1
const TATWEEL = 0x640;
const isMark = (c) => /\p{M}/u.test(String.fromCodePoint(c));
const joinsNext = (c) => c === TATWEEL || FORM.get(c)?.dual === true;
const joinsPrev = (c) => c === TATWEEL || FORM.has(c);

export function shapeArabic(s) {
  const cps = [...s].map((ch) => ch.codePointAt(0));
  const letterAt = (i, step) => { for (let j = i + step; j >= 0 && j < cps.length; j += step) if (!isMark(cps[j])) return cps[j]; return null; };
  const out = [];
  for (let i = 0; i < cps.length; i++) {
    const c = cps[i];
    const f = FORM.get(c);
    if (!f) { out.push(c); continue; }
    const prev = letterAt(i, -1);
    const joinPrev = prev !== null && joinsNext(prev);
    if (c === 0x644) { // lam + alef becomes one letter
      let j = i + 1; const marks = [];
      while (j < cps.length && isMark(cps[j])) marks.push(cps[j++]);
      if (j < cps.length && LAM_ALEF.has(cps[j])) { out.push(LAM_ALEF.get(cps[j]) + (joinPrev ? 1 : 0), ...marks); i = j; continue; }
    }
    const next = letterAt(i, 1);
    const joinNext = f.dual && next !== null && joinsPrev(next);
    out.push(f.base + (f.dual ? (joinPrev ? (joinNext ? 3 : 1) : (joinNext ? 2 : 0)) : (joinPrev ? 1 : 0)));
  }
  return String.fromCodePoint(...out);
}

const MIRROR = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<' };
// A run that reads left to right inside RTL text: from one Latin letter or digit to the last one before RTL text.
const LTR_RUN = /[A-Za-z0-9](?:[^֐-ࣿיִ-﷿ﹰ-﻿]*[A-Za-z0-9])?/g;

// Display order for a terminal that draws left to right: the line reads from the right, English runs stay as they are.
export function toVisual(s) {
  if (!RTL.test(s)) return s;
  s = shapeArabic(s);
  const parts = []; let last = 0;
  for (const m of s.matchAll(LTR_RUN)) { if (m.index > last) parts.push({ rtl: true, t: s.slice(last, m.index) }); parts.push({ rtl: false, t: m[0] }); last = m.index + m[0].length; }
  if (last < s.length) parts.push({ rtl: true, t: s.slice(last) });
  return parts.reverse().map((p) => (p.rtl ? (p.t.match(/\P{M}\p{M}*/gu) || []).reverse().map((g) => MIRROR[g] || g).join('') : p.t)).join('');
}

export function writeVisualFiles(root) {
  for (const dir of [path.join(root, 'node', 'lang'), path.join(root, 'powershell', 'files', 'lang')]) {
    for (const code of RTL_LANGS) {
      const rows = fs.readFileSync(path.join(dir, `${code}.txt`), 'utf8').split(/\r?\n/).filter(Boolean).map((l) => l.split('\t'));
      fs.writeFileSync(path.join(dir, `${code}.visual.txt`), rows.map(([en, tr]) => `${en}\t${toVisual(tr)}`).join('\n') + '\n');
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeVisualFiles(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
  console.log(`wrote ${RTL_LANGS.map((c) => c + '.visual.txt').join(', ')} for both editions`);
}
