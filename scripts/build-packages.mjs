// Builds the downloads for the website from the last commit (HEAD):
//   site/downloads/quickclip-node.zip         Node.js edition only
//   site/downloads/quickclip-powershell.zip   PowerShell edition only
//   site/downloads/quickclip-mac.zip          Node.js edition for Mac (no .bat files, Mac README)
//   site/downloads/quickclip.zip              everything (both editions, docs, wiki, tests)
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

// Each edition on its own, without its tests (they need the shared fake programs), plus the licence.
archive('quickclip-node.zip', ['--prefix=quickclip-node/', '--add-file=' + path.join(root, 'LICENSE'), 'HEAD:node', '--', '.', ':(exclude)test']);
archive('quickclip-powershell.zip', ['--prefix=quickclip-powershell/', '--add-file=' + path.join(root, 'LICENSE'), 'HEAD:powershell', '--', '.', ':(exclude)tests']);
// Mac: the Node.js edition without the Windows launchers, with a Mac-specific README.
archive('quickclip-mac.zip', ['--prefix=quickclip-mac/', '--add-file=' + path.join(root, 'LICENSE'), '--add-file=' + path.join(root, 'scripts', 'README-Mac.md'),
  'HEAD:node', '--', '.', ':(exclude)test', ':(exclude)*.bat', ':(exclude)README.md']);
archive('quickclip.zip', ['--prefix=quickclip/', 'HEAD', '--', '.', ':(exclude)site']);
