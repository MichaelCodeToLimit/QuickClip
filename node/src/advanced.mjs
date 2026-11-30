// Advanced mode: the Simple setup plus the choices Paperclip's own installer really offers.
import { say, getText, menu, text, yesNo } from './ui.mjs';
import { setupFlow } from './simple.mjs';

const VERSION_OK = /^(latest|canary|\d+\.\d+\.\d+)$/;

async function askOptions() {
  let local = false;
  for (let tries = 0; tries < 5 && !local; tries++) {
    local = (await menu(getText('Who should be able to reach Paperclip?'),
      [getText('Only this computer (recommended)'), getText('Other computers on my network'), getText('My Tailscale network')])) === 1;
    if (!local) say('QuickClip signs in to Paperclip on its own, and that only works when Paperclip is limited to this computer. Opening it to other computers needs a browser sign-in, which QuickClip does not do yet. You can change this later with: npx paperclipai configure');
  }
  if (!local) return null;
  let version = null;
  for (let tries = 0; tries < 3 && version === null; tries++) {
    const v = (await text(getText('Paperclip version to install (latest, canary, or a number like 2026.609.0)'), 'latest')).trim();
    if (VERSION_OK.test(v)) version = v === 'latest' ? '' : v; else say('Type latest, canary, or a version number like 2026.609.0.');
  }
  if (version === null) return null;
  // Real Paperclip (2026.1117.0): `service` is not supported on Windows, so the question is not asked there.
  let service = false;
  if (process.platform === 'win32') say('Paperclip cannot run as a background service on Windows yet, so that option is not offered. Start it later with: npx paperclipai run');
  else service = await yesNo(getText('Keep Paperclip running in the background, starting when you sign in?'), 'n');
  const governed = await yesNo(getText('Send new agents to the board for approval instead of creating them right away?'), 'n');
  return { version, service, governed };
}

export const advancedFlow = () => setupFlow({ advanced: true, askOptions });
