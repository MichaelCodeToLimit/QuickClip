# Advanced mode: the Simple setup plus the choices Paperclip's own installer really offers.
function Read-AdvancedOptions {
  $local = $false
  for ($t = 0; $t -lt 5 -and -not $local; $t++) {
    $local = ((Read-Menu (Get-Text 'Who should be able to reach Paperclip?') @((Get-Text 'Only this computer (recommended)'), (Get-Text 'Other computers on my network'), (Get-Text 'My Tailscale network'))) -eq 1)
    if (-not $local) { Write-Say 'QuickClip signs in to Paperclip on its own, and that only works when Paperclip is limited to this computer. Opening it to other computers needs a browser sign-in, which QuickClip does not do yet. You can change this later with: npx paperclipai configure' }
  }
  if (-not $local) { return $null }
  $version = $null
  for ($t = 0; $t -lt 3 -and $null -eq $version; $t++) {
    $v = (Read-Text (Get-Text 'Paperclip version to install (latest, canary, or a number like 2026.609.0)') 'latest').Trim()
    if ($v -match '^(latest|canary|\d+\.\d+\.\d+)$') { if ($v -eq 'latest') { $version = '' } else { $version = $v } }
    else { Write-Say 'Type latest, canary, or a version number like 2026.609.0.' }
  }
  if ($null -eq $version) { return $null }
  # Real Paperclip (2026.1117.0): `service` is not supported on Windows, so the question is not asked.
  $service = $false
  Write-Say 'Paperclip cannot run as a background service on Windows yet, so that option is not offered. Start it later with: npx paperclipai run'
  $governed = Read-YesNo (Get-Text 'Send new agents to the board for approval instead of creating them right away?') 'n'
  return [pscustomobject]@{ Version = $version; Service = $service; Governed = $governed }
}
function Invoke-AdvancedFlow { return (Invoke-SetupFlow -Advanced -AskOptions { Read-AdvancedOptions }) }
