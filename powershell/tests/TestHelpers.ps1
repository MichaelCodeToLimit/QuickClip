$script:Root = (Resolve-Path "$PSScriptRoot\..\files").Path # the scripts and lib live in powershell\files; the launchers sit above
$script:Fakes = (Resolve-Path "$PSScriptRoot\..\..\fakes").Path
$script:OrigPath = $env:PATH
$script:OrigUserProfile = $env:USERPROFILE
$script:OrigHome = $env:HOME

function New-TestEnv {
  param([string]$Tmp)
  $env:CLIP_TEST = '1'
  $h = Join-Path $Tmp 'h h'
  New-Item -ItemType Directory -Force $h | Out-Null
  $env:USERPROFILE = $h; $env:HOME = $h
  $env:CLIP_HOME = Join-Path $Tmp 'c h'
  $env:CLIP_BACKUP_ROOT = (Join-Path $Tmp 'backups')
  $env:CLIP_AUTOSTART_DIR = (Join-Path $Tmp 'autostart')
  $env:CLIP_SHORTCUT_DIR = (Join-Path $Tmp 'startmenu'); $env:CLIP_DESKTOP_DIR = (Join-Path $Tmp 'desktop')
  $env:STUB_LOG = ((Join-Path $Tmp 'stub.log') -replace '\\','/')
  Set-Content -Path (Join-Path $Tmp 'stub.log') -Value '' -NoNewline
  $env:PATH = "$script:Fakes;$script:OrigPath"
  $env:CLIP_TEST_TIMEOUT = '6'
  # Never look at (or stop) a real Gateway on this machine: use an unused port unless a test picks its own.
  $env:CLIP_PORT = [string](Get-Random -Minimum 30000 -Maximum 50000)
  $env:CLIP_PROC_MATCH = 'fake-clip'
  $env:CLIP_WAKE_WATCH = '2'; $env:CLIP_CLAIM_WAIT = '3'
  foreach ($v in 'STUB_E404','STUB_FAIL_ONBOARD','STUB_PENDING','STUB_WAKE_FAIL','STUB_WAKE_FAIL_ONCE','STUB_AUTH_FAIL','STUB_NO_HEALTH','STUB_ONBOARD_BLOCKS','STUB_DB_BACKUP_FAIL','STUB_CRASH_ON_WAKE','STUB_LOGIN_FAIL','STUB_NO_CLAIM','STUB_TS_LOGGED_OUT','STUB_SAVED_USER_NO_ACCESS','STUB_NOT_OWNER','PAPERCLIP_BIND','STUB_NPM_REGISTRY') { Remove-Item "Env:$v" -ErrorAction SilentlyContinue }
  return $h
}

function Invoke-Wizard {
  param([string]$ScriptName, [string]$Answers, [string[]]$ExtraArgs = @(), [switch]$NoTestMode)
  $shell = if ($env:CLIP_TEST_SHELL) { $env:CLIP_TEST_SHELL } else { 'pwsh' }
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $shell
  $argList = @('-NoProfile','-ExecutionPolicy','Bypass','-File',"`"$script:Root\$ScriptName`"") + $ExtraArgs
  $psi.Arguments = $argList -join ' '
  $psi.RedirectStandardInput = $true; $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true
  $psi.UseShellExecute = $false
  if ($NoTestMode) { $psi.EnvironmentVariables.Remove('CLIP_TEST') }
  $p = [System.Diagnostics.Process]::Start($psi)
  $outTask = $p.StandardOutput.ReadToEndAsync(); $errTask = $p.StandardError.ReadToEndAsync()
  $p.StandardInput.Write($Answers); $p.StandardInput.Close()
  if (-not $p.WaitForExit(180000)) { $p.Kill(); return [pscustomobject]@{ Code = -1; Out = 'TIMEOUT' } }
  $p.WaitForExit()
  return [pscustomobject]@{ Code = $p.ExitCode; Out = ($outTask.Result + $errTask.Result) }
}

function Get-StubLog { param([string]$Tmp) return (Get-Content -Raw (Join-Path $Tmp 'stub.log')) }
function Restore-TestEnv {
  $env:PATH = $script:OrigPath; $env:USERPROFILE = $script:OrigUserProfile; $env:HOME = $script:OrigHome
  foreach ($v in 'CLIP_TEST','CLIP_HOME','CLIP_BACKUP_ROOT','CLIP_AUTOSTART_DIR','CLIP_SHORTCUT_DIR','CLIP_DESKTOP_DIR','STUB_LOG','CLIP_TEST_TIMEOUT','CLIP_PORT','CLIP_PROC_MATCH','CLIP_WAKE_WATCH','CLIP_CLAIM_WAIT','CLIP_CONF','STUB_E404','STUB_FAIL_ONBOARD','STUB_PENDING','STUB_WAKE_FAIL','STUB_WAKE_FAIL_ONCE','STUB_AUTH_FAIL','STUB_NO_HEALTH','STUB_ONBOARD_BLOCKS','STUB_DB_BACKUP_FAIL','STUB_CRASH_ON_WAKE','STUB_LOGIN_FAIL','STUB_NO_CLAIM','STUB_TS_LOGGED_OUT','STUB_SAVED_USER_NO_ACCESS','STUB_NOT_OWNER','PAPERCLIP_BIND','STUB_NPM_REGISTRY') { Remove-Item "Env:$v" -ErrorAction SilentlyContinue }
}

# The fake Paperclip server keeps running for up to 30 s, so every test stops it.
function Stop-FakePaperclip { try { & node (Join-Path $script:Fakes 'fake-clip.mjs') paperclipai __stop 2>&1 | Out-Null } catch { } }
function Get-FakeState {
  param([string]$Home_)
  $f = Join-Path $Home_ '.paperclip\fake-state.json'
  if (Test-Path $f) { return (Get-Content -Raw $f | ConvertFrom-Json) } else { return $null }
}
