import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { langKeys } from '../../tools/lang-keys.mjs';
import { toVisual, RTL_LANGS } from '../../tools/lang-visual.mjs';

process.env.CLIP_TEST = '1';
const ui = await import('../src/ui.mjs');
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const nodeLang = path.join(repo, 'node', 'lang');
const psLang = path.join(repo, 'powershell', 'files', 'lang');
const codes = fs.readdirSync(nodeLang).filter((f) => f.endsWith('.txt') && !f.endsWith('.visual.txt')).map((f) => f.slice(0, -4));
const parse = (f) => fs.readFileSync(f, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => l.split('\t'));

test('every language file translates exactly the texts the code shows', () => {
  const keys = langKeys();
  assert.ok(codes.length >= 12);
  for (const c of codes) {
    const rows = parse(path.join(nodeLang, `${c}.txt`));
    assert.deepEqual(rows.map((r) => r[0]), keys, `${c}.txt is out of date: run node tools/lang-keys.mjs and update it`);
    assert.ok(rows.every((r) => r.length === 2 && r[1].trim() !== ''), `${c}.txt has an empty translation`);
  }
});

test('both editions ship the same language files', () => {
  assert.deepEqual(fs.readdirSync(psLang).sort(), fs.readdirSync(nodeLang).sort());
  for (const c of codes) assert.equal(fs.readFileSync(path.join(psLang, `${c}.txt`), 'utf8'), fs.readFileSync(path.join(nodeLang, `${c}.txt`), 'utf8'), c);
});

test('--lang picks the translation; test mode stays English when no language is given', () => {
  try {
    process.env.CLIP_LANG = 'fr';
    assert.equal(ui.getText('Nothing was changed.'), "Rien n'a été modifié.");
    process.env.CLIP_LANG = 'xx';
    assert.equal(ui.getText('Nothing was changed.'), 'Nothing was changed.');
    delete process.env.CLIP_LANG;
    assert.equal(ui.currentLang(), 'en');
  } finally { delete process.env.CLIP_LANG; }
});

test('Arabic and Hebrew display-order copies match their translations (run node tools/lang-visual.mjs)', () => {
  for (const c of RTL_LANGS) {
    const want = parse(path.join(nodeLang, `${c}.txt`)).map(([en, tr]) => `${en}\t${toVisual(tr)}`).join('\n') + '\n';
    for (const d of [nodeLang, psLang]) assert.equal(fs.readFileSync(path.join(d, `${c}.visual.txt`), 'utf8'), want, `${d} ${c}.visual.txt`);
  }
});

test('display order: RTL text reversed, English runs kept, brackets mirrored, Arabic letters joined', () => {
  assert.equal(toVisual('לא שונה דבר.'), '.רבד הנוש אל');
  assert.equal(toVisual('Paperclip לא פועל. הקלד/י: start'), 'start :י/דלקה .לעופ אל Paperclip');
  assert.equal(toVisual('(הערה)'), '(הרעה)');
  assert.equal(toVisual('لا'), 'ﻻ');
  assert.equal(toVisual('سلام'), 'ﻡﻼﺳ');
  assert.equal(toVisual('Nothing was changed.'), 'Nothing was changed.');
});

test('Windows gets the display-order copy; CLIP_RTL=logical keeps the original order', () => {
  try {
    process.env.CLIP_LANG = 'he';
    process.env.CLIP_RTL = 'visual';
    assert.equal(ui.getText('Nothing was changed.'), '.רבד הנוש אל');
    process.env.CLIP_RTL = 'logical';
    assert.equal(ui.getText('Nothing was changed.'), 'לא שונה דבר.');
  } finally { delete process.env.CLIP_LANG; delete process.env.CLIP_RTL; }
});
