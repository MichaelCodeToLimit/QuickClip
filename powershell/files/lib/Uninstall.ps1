# Uninstall: remove everything (backup first, one yes/no), or only stop Paperclip and its service (keeping data).
function Invoke-UninstallFlow {
  $inst = 'default'
  if (-not (Test-Path -LiteralPath (Get-InstanceDir $inst)) -and -not (Test-ServerUp)) { Write-Say 'Nothing to remove: no Paperclip data was found.'; return 0 }
  $c = Read-Menu (Get-Text 'What do you want to do?') @(
    (Get-Text 'Remove everything (Paperclip, all its companies, agents and data; a backup is saved first)'),
    (Get-Text 'Only stop Paperclip and remove its background service (keeps all your data)'),
    (Get-Text 'Cancel'))
  if ($c -eq 3) { Write-Say 'Nothing was changed.'; return 0 }
  if ($c -eq 2) {
    if (-not (Stop-PcServer)) { Write-Say 'Paperclip did not stop. Stop it yourself, then run this again.'; return 1 }
    Invoke-Pc -Arguments @('service', 'uninstall', '--instance', $inst) -TimeoutSec 60 | Out-Null # best effort: there may be no service
    if (Disable-Autostart) { Write-Say 'Removed the automatic start when you sign in.' }
    Write-Say 'Stopped Paperclip and removed its background service. Your companies, agents and data were kept.'
    return 0
  }
  Write-Say 'This deletes every company, agent, task and secret key in this Paperclip instance. QuickClip saves a backup copy first.'
  if (-not (Read-YesNo (Get-Text 'Remove everything now?') 'n')) { Write-Say 'Nothing was changed.'; return 0 }
  if (-not (Stop-PcServer)) { Write-Say 'Paperclip did not stop, so nothing was deleted. Stop it yourself, then run this again.'; return 1 }
  $backup = Backup-Instance $inst
  if (Disable-Autostart) { Write-Say 'Removed the automatic start when you sign in.' }
  if ((Remove-QuickClipShortcuts) -gt 0) { Write-Say 'Removed the QuickClip shortcuts (Start menu and Desktop).' }
  Remove-Item -LiteralPath (Get-InstanceDir $inst) -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath (Get-AgentsDir) -Recurse -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath (Get-MainConfPath) -Force -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath (Get-ServerLogPath), ((Get-ServerLogPath) + '.err') -Force -ErrorAction SilentlyContinue # Paperclip's output, which can hold a one-time owner link
  Write-Host "$(Get-Text 'Removed'): $(Get-InstanceDir $inst)"
  Write-Host "$(Get-Text 'A backup copy was saved to') $backup. $(Get-Text 'Delete it yourself when you are sure you do not need it.')"
  return 0
}
