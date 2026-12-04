# Development

- **Node edition:** `cd node && node --test`. No dependencies.
- **PowerShell edition** (Pester 5; works in PowerShell 7 and Windows PowerShell 5.1): `Invoke-Pester -Path powershell/tests`. Each test starts a PowerShell process, so the flow tests take several minutes.
- **Fakes:** `fakes/fake-clip.mjs` plays `paperclipai` (and the agent programs and `npm`). It keeps state in `~/.paperclip/fake-state.json` of the test home and runs a tiny health server. Switches: `STUB_E404`, `STUB_FAIL_ONBOARD`, `STUB_PENDING`, `STUB_WAKE_FAIL`, `STUB_AUTH_FAIL`, `STUB_NO_HEALTH`, `STUB_TESTDRIVE_FAIL`, `STUB_NPM_REGISTRY`.
- **Test environment:** `CLIP_TEST=1` (plain prompts from stdin), `CLIP_HOME`, `CLIP_BACKUP_ROOT`, `CLIP_PORT`, `CLIP_PROC_MATCH`.
- **Translations:** every text passed to `say`/`getText`/`menu`/`yesNo`/`text` (Node) or `Write-Say`/`Get-Text`/`Read-*` (PowerShell) is looked up in `lang/<code>.txt` (lines of `English<TAB>translation`; the same files in `node/lang` and `powershell/files/lang`). `node tools/lang-keys.mjs` lists the texts; `node/test/lang.test.mjs` fails when a text is added or changed without updating every language file. Texts built with `${...}` are not translated. After changing `ar.txt` or `he.txt`, run `node tools/lang-visual.mjs`: it writes `ar.visual.txt` / `he.visual.txt` (shaped and in display order) that Windows uses, because Windows terminals draw only left to right.
- **Packages:** `node scripts/build-packages.mjs` builds the zips from the last commit into `site/downloads` (git-ignored).
- **Paperclip notes:** `docs/paperclip-api.md` lists every command used and every assumption.
