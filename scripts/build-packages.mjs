// Builds the downloads for the website from the last commit (HEAD):
//   site/downloads/quickclip-node.zip         Node.js edition only
//   site/downloads/quickclip-powershell.zip   PowerShell edition only
//   site/downloads/quickclip-mac.zip          Node.js edition for Mac (no .bat files, Mac README)
//   site/downloads/quickclip.zip              everything (both editions, docs, wiki, tests)
//   site/downloads/QuickClip-Update.bat, quickclip-update.command   the updaters (Windows, Mac/Linux)
//   site/downloads/QuickClip-Install.bat      the Windows updater again, for a fresh install without unzipping by hand
// Usage (from the repo root, after committing): node scripts/build-packages.mjs
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'site', 'downloads');
fs.mkdirSync(outDir, { recursive: true });

function archive(file, args) {
  const r = spawnSync('git', ['archive', '--format=zip', ...args], { cwd: root, maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`git archive failed for ${file}: ${r.stderr}`);
  fs.writeFileSync(path.join(outDir, file), r.stdout);
  console.log(`${file}  ${(r.stdout.length / 1024).toFixed(0)} KB`);
}

// The updater goes in each edition's folder, and next to the zips for folders unzipped from an older version.
const updaters = ['QuickClip-Update.bat', 'quickclip-update.command'];
for (const f of updaters) fs.copyFileSync(path.join(root, 'scripts', 'update', f), path.join(outDir, f));
// The same Windows script, named for people who have not got QuickClip yet: it installs a fresh copy, unzipped fast.
fs.copyFileSync(path.join(root, 'scripts', 'update', 'QuickClip-Update.bat'), path.join(outDir, 'QuickClip-Install.bat'));
const [winUpdate, macUpdate] = updaters.map((f) => '--add-file=' + path.join(root, 'scripts', 'update', f));

// Each edition on its own, without its tests (they need the shared fake programs), plus the licence.
archive('quickclip-node.zip', ['--add-file=' + path.join(root, 'LICENSE'), winUpdate, macUpdate, 'HEAD:node', '--', '.', ':(exclude)test']);
archive('quickclip-powershell.zip', ['--add-file=' + path.join(root, 'LICENSE'), winUpdate, 'HEAD:powershell', '--', '.', ':(exclude)tests']);
// Mac: the Node.js edition without the Windows launchers, with a Mac-specific README.
archive('quickclip-mac.zip', ['--add-file=' + path.join(root, 'LICENSE'), macUpdate, '--add-file=' + path.join(root, 'scripts', 'README-Mac.md'),
  'HEAD:node', '--', '.', ':(exclude)test', ':(exclude)*.bat', ':(exclude)README.md']);
archive('quickclip.zip', ['HEAD', '--', '.', ':(exclude)site']);
