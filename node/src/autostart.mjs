// Start Paperclip when the person signs in to the computer. One small file in the OS's own per-user startup place
// (no admin rights): Windows Startup folder, macOS LaunchAgents, Linux autostart. CLIP_AUTOSTART_DIR overrides the folder (tests).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startCommandLine, serverEnv } from './pc.mjs';

const NAME = { win32: 'QuickClip Paperclip.cmd', darwin: 'com.quickclip.paperclip.plist' };

export function autostartFile() {
  const name = NAME[process.platform] || 'quickclip-paperclip.desktop';
  if (process.env.CLIP_AUTOSTART_DIR) return path.join(process.env.CLIP_AUTOSTART_DIR, name);
  if (process.env.CLIP_TEST) return null; // never write to the real startup folder from a test
  const home = os.homedir();
  const dir = process.platform === 'win32' ? path.join(process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup')
    : process.platform === 'darwin' ? path.join(home, 'Library', 'LaunchAgents') : path.join(process.env.XDG_CONFIG_HOME || path.join(home, '.config'), 'autostart');
  return path.join(dir, name);
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// -> the file written, or null
export function enableAutostart() {
  const f = autostartFile();
  if (!f) return null;
  const env = Object.entries(serverEnv()); // set by the Tailscale item: keep Paperclip reachable from your Tailscale devices after a restart
  const cmd = (process.platform !== 'win32' ? env.map(([k, v]) => `${k}=${v} `).join('') : '') + startCommandLine();
  const body = process.platform === 'win32' ? `@echo off\r\n${env.map(([k, v]) => `set "${k}=${v}"\r\n`).join('')}start "" /min cmd /c ${cmd}\r\n`
    : process.platform === 'darwin' ? `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict>\n<key>Label</key><string>com.quickclip.paperclip</string>\n<key>ProgramArguments</key><array><string>/bin/sh</string><string>-lc</string><string>${esc(cmd)}</string></array>\n<key>RunAtLoad</key><true/>\n</dict></plist>\n`
      : `[Desktop Entry]\nType=Application\nName=Paperclip (QuickClip)\nExec=sh -c '${cmd.replace(/'/g, "'\\''")}'\nTerminal=false\n`;
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, body);
  return f;
}

// -> true when an entry was removed
export function disableAutostart() {
  const f = autostartFile();
  if (!f || !fs.existsSync(f)) return false;
  fs.rmSync(f, { force: true });
  return true;
}
