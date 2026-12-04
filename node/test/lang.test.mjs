import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { langKeys } from '../../tools/lang-keys.mjs';

process.env.CLIP_TEST = '1';
const ui = await import('../src/ui.mjs');
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const nodeLang = path.join(repo, 'node', 'lang');
const psLang = path.join(repo, 'powershell', 'files', 'lang');
const codes = fs.readdirSync(nodeLang).filter((f) => f.endsWith('.txt')).map((f) => f.slice(0, -4));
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
