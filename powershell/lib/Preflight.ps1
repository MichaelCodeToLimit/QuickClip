# Checks that run before anything is installed.
# Paperclip needs Node.js 24.11 or newer.
function Test-NodeVersion {
  param([string]$Version)
  $p = $Version.Split('.'); $maj = [int]$p[0]; $min = [int]$p[1]
  $ok = ($maj -gt 24) -or ($maj -eq 24 -and $min -ge 11)
  if ($ok) { return [pscustomobject]@{ Ok = $true; Msg = "Node.js $Version" } }
  return [pscustomobject]@{ Ok = $false; Msg = (Get-Text "Paperclip needs Node.js 24.11 or newer, and this computer has $Version. Install the current LTS from https://nodejs.org, open a new terminal window, and run QuickClip again.") }
}
# An empty answer (npm did not reply) is not a reason to block.
function Test-PublicRegistry { param([string]$Url) return ([string]::IsNullOrWhiteSpace($Url) -or ($Url.Trim() -match '^https?://registry\.npmjs\.org/?$')) }

function Invoke-Preflight {
  $v = ''; $node = Get-Exe 'node'
  if ($node) { $v = ([string](Invoke-Capture -Exe $node -Arguments @('--version') -TimeoutSec 20).Output).Trim().TrimStart('v') }
  if (-not $v) { Write-Say 'Node.js was not found. Install the current LTS from https://nodejs.org, open a new terminal window, and run QuickClip again.'; return $false }
  $n = Test-NodeVersion $v
  if (-not $n.Ok) { Write-Host $n.Msg; return $false }
  $reg = ''; $npm = Get-Exe 'npm'
  if ($npm) { $r = Invoke-Capture -Exe $npm -Arguments @('config', 'get', 'registry') -TimeoutSec 30; if ($r.ExitCode -eq 0) { $reg = (([string]$r.Output).Trim() -split "`r?`n" | Select-Object -Last 1) } }
  if (-not (Test-PublicRegistry $reg)) { Write-Host "Your npm uses $reg instead of the public registry. If installing Paperclip fails with `"E404`", QuickClip will try again with https://registry.npmjs.org." }
  return $true
}
