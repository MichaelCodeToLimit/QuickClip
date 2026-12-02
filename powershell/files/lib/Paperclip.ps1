# Everything that touches `paperclipai` lives here (see docs/paperclip-api.md). We drive Paperclip's own CLI with --json.
function Get-Exe {
  param([string]$Name)
  $c = Get-Command $Name -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($c) { return $c.Source } else { return $null }
}

function ConvertTo-ArgString {
  param([string[]]$Arguments)
  return (($Arguments | ForEach-Object {
    if ($_ -eq '' -or $_ -match '[\s"]') {
      $s = $_ -replace '(\\*)"', '$1$1\"'
      $s = $s -replace '(\\+)$', '$1$1'
      '"' + $s + '"'
    } else { $_ }
  }) -join ' ')
}
function Stop-ProcessTree {
  param($Proc)
  try { & taskkill /T /F /PID $Proc.Id 2>&1 | Out-Null } catch { }
  try { if (-not $Proc.HasExited) { $Proc.Kill() } } catch { }
}

# Runs a program with captured output and a timeout. ExitCode 124 on timeout.
function Start-Capture {
  param([string]$Exe, [string[]]$Arguments, [int]$TimeoutSec = 60)
  $o = [IO.Path]::GetTempFileName(); $e = [IO.Path]::GetTempFileName()
  $p = Start-Process -FilePath $Exe -ArgumentList (ConvertTo-ArgString $Arguments) `
    -RedirectStandardOutput $o -RedirectStandardError $e -NoNewWindow -PassThru -WorkingDirectory (Get-UserHome)
  $null = $p.Handle
  return [pscustomobject]@{ Proc = $p; Out = $o; Err = $e; Deadline = (Get-Date).AddSeconds($TimeoutSec) }
}
function Wait-Capture {
  param($H)
  try {
    $p = $H.Proc; $timedOut = $false
    $ms = [int][Math]::Max(0, ($H.Deadline - (Get-Date)).TotalMilliseconds)
    if (-not $p.WaitForExit($ms)) { $timedOut = $true; Stop-ProcessTree $p } else { $p.WaitForExit() }
    $out = ''; $err = ''
    try { $out = [IO.File]::ReadAllText($H.Out) } catch { }
    try { $err = [IO.File]::ReadAllText($H.Err) } catch { }
    $code = 124; if (-not $timedOut) { $code = $p.ExitCode }
    return [pscustomobject]@{ ExitCode = $code; Output = ($out + $err); TimedOut = $timedOut }
  } finally { Remove-Item -LiteralPath $H.Out, $H.Err -ErrorAction SilentlyContinue }
}
function Invoke-Capture {
  param([string]$Exe, [string[]]$Arguments, [int]$TimeoutSec = 60)
  return (Wait-Capture (Start-Capture -Exe $Exe -Arguments $Arguments -TimeoutSec $TimeoutSec))
}

# On Windows the CLI is a .cmd shim, so refuse characters cmd.exe treats specially.
# shortcut: text with & | % < > ^ ` is refused rather than escaped, upgrade if users need those characters in names.
function Test-SafeArg { param([string]$A) return ($A -notmatch '[%&|<>^`\r\n]') }

# ---- the server
function Get-ClipPort { if ($env:CLIP_PORT) { return [int]$env:CLIP_PORT } else { return 3100 } }
function Get-ClipBaseUrl { return "http://localhost:$(Get-ClipPort)" }
# -> @{ Status; Body } or $null when nothing answers
function Get-Http {
  param([string]$Path)
  try {
    $r = [System.Net.HttpWebRequest]::Create("http://127.0.0.1:$(Get-ClipPort)$Path"); $r.Timeout = 1500; $r.ReadWriteTimeout = 1500
    try { $resp = $r.GetResponse() } catch [System.Net.WebException] { if ($_.Exception.Response) { $resp = $_.Exception.Response } else { return $null } }
    $sr = New-Object IO.StreamReader($resp.GetResponseStream()); $body = $sr.ReadToEnd(); $sr.Close(); $code = [int]$resp.StatusCode; $resp.Close()
    return [pscustomobject]@{ Status = $code; Body = $body }
  } catch { return $null }
}
function Test-ServerUp { return [bool](Get-Http '/api/health') }
# assumption: /api/health answers 200 with a JSON object (docs name the endpoint, not its body).
function Test-IsPaperclip {
  $r = Get-Http '/api/health'
  if (-not $r -or $r.Status -ne 200) { return $false }
  try { $j = $r.Body | ConvertFrom-Json; return ($j -is [pscustomobject]) } catch { return $false }
}

# ---- running paperclipai: an installed `paperclipai` if there is one, else npx.
function Get-PcCli {
  $exe = Get-Exe 'paperclipai'
  if ($exe) { return [pscustomobject]@{ Exe = $exe; Pre = @() } }
  $v = 'latest'; if ($env:CLIP_PC_VERSION) { $v = $env:CLIP_PC_VERSION }
  return [pscustomobject]@{ Exe = (Get-Exe 'npx'); Pre = @('--yes', "paperclipai@$v") }
}
function Invoke-Pc {
  param([string[]]$Arguments, [int]$TimeoutSec = 120, [hashtable]$Env = @{})
  $cli = Get-PcCli
  if (-not $cli.Exe) { return [pscustomobject]@{ ExitCode = 127; Output = 'npx was not found'; TimedOut = $false } }
  foreach ($a in $Arguments) { if (-not (Test-SafeArg $a)) { return [pscustomobject]@{ ExitCode = 127; Output = "Unsafe argument: $a"; TimedOut = $false } } }
  $saved = @{}
  foreach ($k in $Env.Keys) { $saved[$k] = [Environment]::GetEnvironmentVariable($k); [Environment]::SetEnvironmentVariable($k, $Env[$k]) }
  try {
    $r = Invoke-Capture -Exe $cli.Exe -Arguments (@($cli.Pre) + $Arguments) -TimeoutSec $TimeoutSec
    # Seen on a real PC: login was turned off again, but `paperclipai` still used the sign-in saved while it was on (auth.json). That
    # account is valid but no member of the company, so Paperclip answered "API error 403: User does not have access to this company".
    # In the local mode the saved sign-in is not needed: set it aside (a copy is kept) and try once more.
    if ($r.ExitCode -ne 0 -and ([string]$r.Output) -match 'does not have access to this company' -and (Get-DeploymentMode) -ne 'authenticated' -and (Remove-StaleCredential)) {
      Write-Say 'An old saved sign-in (from when the login was on) was set aside, so QuickClip works as this computer again (a copy is kept as auth.json.quickclip-old).'
      $r = Invoke-Capture -Exe $cli.Exe -Arguments (@($cli.Pre) + $Arguments) -TimeoutSec $TimeoutSec
    }
    return $r
  }
  finally { foreach ($k in $saved.Keys) { [Environment]::SetEnvironmentVariable($k, $saved[$k]) } }
}
# -> @{ Ok; Data; Out }; parses the JSON the command printed (anything before/after it is ignored)
function Invoke-PcJson {
  param([string[]]$Arguments, [int]$TimeoutSec = 120)
  $r = Invoke-Pc -Arguments $Arguments -TimeoutSec $TimeoutSec
  $o = [string]$r.Output; $open = $o.IndexOfAny([char[]]'[{'); $close = [Math]::Max($o.LastIndexOf('}'), $o.LastIndexOf(']'))
  $data = $null; $parsed = $false
  if ($open -ge 0 -and $close -gt $open) { try { $data = ($o.Substring($open, $close - $open + 1) | ConvertFrom-Json); $parsed = $true } catch { } }
  return [pscustomobject]@{ Ok = ($r.ExitCode -eq 0 -and $parsed); Data = $data; Out = $o }
}
function Read-SharedText {
  param([string]$Path)
  try { $fs = [IO.File]::Open($Path, 'Open', 'Read', 'ReadWrite'); try { return (New-Object IO.StreamReader($fs)).ReadToEnd() } finally { $fs.Close() } } catch { return '' }
}
# Installs/configures Paperclip and starts it. Real `onboard --yes` keeps running as the server and never exits (seen on
# paperclipai 2026.1117.0), so it is started hidden with its output in files. We return as soon as the server answers,
# or when onboard exits (ok only on exit code 0). -> @{ Ok; E404; Out }
function Invoke-PcOnboard {
  param([string]$Registry = '', [switch]$Service)
  $svc = '--no-install-service'; if ($Service) { $svc = '--install-service' }
  $cli = Get-PcCli
  if (-not $cli.Exe) { return [pscustomobject]@{ Ok = $false; E404 = $false; Out = 'npx was not found' } }
  $o = [IO.Path]::GetTempFileName(); $e = [IO.Path]::GetTempFileName()
  $old = $env:npm_config_registry
  if ($Registry) { $env:npm_config_registry = $Registry }
  try { $p = Start-Process -FilePath $cli.Exe -ArgumentList (ConvertTo-ArgString (@($cli.Pre) + @('onboard', '--yes', $svc))) -RedirectStandardOutput $o -RedirectStandardError $e -WindowStyle Hidden -PassThru -WorkingDirectory (Get-UserHome) }
  finally { if ($Registry) { if ($null -eq $old) { Remove-Item Env:npm_config_registry -ErrorAction SilentlyContinue } else { $env:npm_config_registry = $old } } }
  $null = $p.Handle
  $wait = 600; if ($env:CLIP_ONBOARD_WAIT) { $wait = [int]$env:CLIP_ONBOARD_WAIT }
  $deadline = (Get-Date).AddSeconds($wait); $ok = $false
  while ((Get-Date) -lt $deadline) {
    if ($p.HasExited) { $ok = ($p.ExitCode -eq 0); break }
    if (Test-IsPaperclip) { $ok = $true; break }
    Start-Sleep -Milliseconds 700
  }
  if (-not $p.HasExited -and -not $ok) { Stop-ProcessTree $p }
  $out = (Read-SharedText $o) + (Read-SharedText $e)
  if ($p.HasExited) { Remove-Item -LiteralPath $o, $e -ErrorAction SilentlyContinue }
  return [pscustomobject]@{ Ok = $ok; E404 = ($out -match 'E404'); Out = $out }
}
# Where Paperclip listens, saved by the Tailscale item as BIND in QuickClip's settings ('' = Paperclip's default, this computer only).
# Paperclip reads it as PAPERCLIP_BIND (its docs: loopback | lan | tailnet | custom).
function Get-BindSetting {
  $root = $env:CLIP_HOME; if (-not $root) { $root = Join-Path (Get-UserHome) '.quickclip' }
  $f = Join-Path $root 'quickclip.conf'
  if (-not (Test-Path -LiteralPath $f)) { return '' }
  $m = [regex]::Match([IO.File]::ReadAllText($f), '(?m)^BIND=([a-z]+)\s*$')
  if ($m.Success) { return $m.Groups[1].Value } else { return '' }
}
# HOSTS, saved by the Tailscale item: the names Paperclip accepts besides localhost, handed over as PAPERCLIP_ALLOWED_HOSTNAMES.
# An environment setting, not `paperclipai allowed-hostname`: that command failed on a real Windows PC with "EPERM: operation not
# permitted, fsync" while writing Paperclip's config.
function Get-HostsSetting {
  $root = $env:CLIP_HOME; if (-not $root) { $root = Join-Path (Get-UserHome) '.quickclip' }
  $f = Join-Path $root 'quickclip.conf'
  if (-not (Test-Path -LiteralPath $f)) { return '' }
  $m = [regex]::Match([IO.File]::ReadAllText($f), '(?m)^HOSTS=([a-z0-9.,-]+)\s*$')
  if ($m.Success) { return $m.Groups[1].Value } else { return '' }
}
# Tailscale on this computer: on PATH, or (outside tests) its usual Windows place. -> the program, or ''
function Get-TailscaleExe {
  $e = Get-Exe 'tailscale'
  if ($e) { return $e }
  $win = 'C:\Program Files\Tailscale\tailscale.exe'
  if (-not $env:CLIP_TEST -and (Test-Path -LiteralPath $win)) { return $win }
  return ''
}
# This computer's Tailscale name (MagicDNS), e.g. my-pc.tail1234.ts.net. -> '' when Tailscale is not signed in
function Get-TailscaleName {
  param([string]$Exe)
  $r = Invoke-Capture -Exe $Exe -Arguments @('status', '--json') -TimeoutSec 20
  if ($r.ExitCode -ne 0) { return '' }
  $m = [regex]::Match([string]$r.Output, '"Self"\s*:\s*\{[^{}]*?"DNSName"\s*:\s*"([^"]*)"')
  if (-not $m.Success) { return '' }
  return $m.Groups[1].Value.TrimEnd('.').ToLower()
}
function Get-ServerLogPath { return (Join-Path (Split-Path (Get-MainConfPath)) 'server.log') }
# The one-time link Paperclip prints (to its log) when the only admin is still the local placeholder:
#   http://localhost:3100/board-claim/<token>?code=<code>. Signing in there and pressing Claim makes that account the instance
#   admin and an active owner of every existing company. -> the link, or '' when none shows up within -WaitSec.
function Read-BoardClaimUrl {
  param([string]$Log, [int]$WaitSec = 20)
  if ($env:CLIP_CLAIM_WAIT) { $WaitSec = [int]$env:CLIP_CLAIM_WAIT }
  $end = (Get-Date).AddSeconds($WaitSec)
  do {
    foreach ($f in @($Log, "$Log.err")) {
      if (Test-Path -LiteralPath $f) {
        $t = ''; try { $t = [IO.File]::ReadAllText($f) } catch { }
        $m = [regex]::Match(($t -replace '\x1b\[[0-9;?]*[A-Za-z]', ''), 'https?://[^\s"'']+/board-claim/[^\s"'']+\?code=[^\s"'']+')
        if ($m.Success) { return $m.Value }
      }
    }
    Start-Sleep -Milliseconds 500
  } while ((Get-Date) -lt $end)
  return ''
}
# -Log: a file that receives Paperclip's output (and "<file>.err" its error output)
function Start-PcServer {
  param([int]$WaitSec = 60, [string]$Log = '')
  if (Test-ServerUp) { return $true }
  $cli = Get-PcCli
  if (-not $cli.Exe) { return $false }
  $redir = @{}
  if ($Log) {
    New-Item -ItemType Directory -Force (Split-Path $Log) | Out-Null
    [IO.File]::WriteAllText($Log, ''); [IO.File]::WriteAllText("$Log.err", '')
    $redir = @{ RedirectStandardOutput = $Log; RedirectStandardError = "$Log.err" }
  }
  # A saved BIND (the Tailscale item) reaches Paperclip as PAPERCLIP_BIND; the child inherits it, then it is put back.
  $bind = Get-BindSetting; $hosts = Get-HostsSetting; $oldBind = $env:PAPERCLIP_BIND; $oldHosts = $env:PAPERCLIP_ALLOWED_HOSTNAMES
  if ($bind) { $env:PAPERCLIP_BIND = $bind }
  if ($hosts) { $env:PAPERCLIP_ALLOWED_HOSTNAMES = $hosts }
  try { Start-Process -FilePath $cli.Exe -ArgumentList (ConvertTo-ArgString (@($cli.Pre) + @('run'))) -WindowStyle Hidden -WorkingDirectory (Get-UserHome) @redir | Out-Null } catch { return $false }
  finally { $env:PAPERCLIP_BIND = $oldBind; $env:PAPERCLIP_ALLOWED_HOSTNAMES = $oldHosts }
  for ($i = 0; $i -lt $WaitSec; $i++) { if (Test-ServerUp) { return $true }; Start-Sleep -Seconds 1 }
  return (Test-ServerUp)
}
# ---- start Paperclip when the person signs in: one .cmd file in the user's Startup folder (no admin rights).
# CLIP_AUTOSTART_DIR overrides the folder (tests); with CLIP_TEST and no override nothing is written.
function Get-AutostartFile {
  if ($env:CLIP_AUTOSTART_DIR) { return (Join-Path $env:CLIP_AUTOSTART_DIR 'QuickClip Paperclip.cmd') }
  if ($env:CLIP_TEST) { return $null }
  $appData = $env:APPDATA; if (-not $appData) { $appData = Join-Path (Get-UserHome) 'AppData\Roaming' }
  return (Join-Path $appData 'Microsoft\Windows\Start Menu\Programs\Startup\QuickClip Paperclip.cmd')
}
# -> the file written, or $null
function Enable-Autostart {
  $f = Get-AutostartFile
  $cli = Get-PcCli
  if (-not $f -or -not $cli.Exe) { return $null }
  $line = '"' + $cli.Exe + '" ' + (ConvertTo-ArgString (@($cli.Pre) + @('run')))
  New-Item -ItemType Directory -Force (Split-Path $f) | Out-Null
  $bind = Get-BindSetting; $set = ''; if ($bind) { $set = "set `"PAPERCLIP_BIND=$bind`"`r`n" } # keep the Tailscale setting after a restart
  $hosts = Get-HostsSetting; if ($hosts) { $set += "set `"PAPERCLIP_ALLOWED_HOSTNAMES=$hosts`"`r`n" }
  [IO.File]::WriteAllText($f, "@echo off`r`n${set}start `"`" /min cmd /c $line`r`n")
  return $f
}
# -> $true when an entry was removed
function Disable-Autostart {
  $f = Get-AutostartFile
  if (-not $f -or -not (Test-Path -LiteralPath $f)) { return $false }
  Remove-Item -LiteralPath $f -Force
  return $true
}
# Watches the server for -Sec seconds. -> $false as soon as it stops answering (two misses in a row), $true if it kept answering.
function Watch-PcServer {
  param([int]$Sec)
  $end = (Get-Date).AddSeconds($Sec); $misses = 0
  while ((Get-Date) -lt $end) {
    if (Test-ServerUp) { $misses = 0 } else { $misses++; if ($misses -ge 2) { return $false } }
    Start-Sleep -Milliseconds 800
  }
  # On Windows a refused connection can take about a second, so a short watch may fit only one miss: check once more.
  return (Test-ServerUp)
}
function Get-ListenerPid {
  param([int]$Port)
  $r = Invoke-Capture -Exe 'netstat' -Arguments @('-ano', '-p', 'tcp') -TimeoutSec 20
  foreach ($l in ([string]$r.Output -split "`r?`n")) {
    $m = [regex]::Match($l, '^\s*TCP\s+\S+:(\d+)\s+\S+\s+LISTENING\s+(\d+)')
    if ($m.Success -and [int]$m.Groups[1].Value -eq $Port) { return [int]$m.Groups[2].Value }
  }
  return 0
}
function Get-CommandLineOf {
  param([int]$ProcId)
  $p = Get-CimInstance Win32_Process -Filter "ProcessId=$ProcId" -ErrorAction SilentlyContinue
  if ($p) { return [string]$p.CommandLine } else { return '' }
}
# Stops the server. Only a process whose command line mentions paperclip is ever stopped (CLIP_PROC_MATCH for tests).
function Stop-PcServer {
  if (-not (Test-ServerUp)) { return $true }
  Invoke-Pc -Arguments @('service', 'stop') -TimeoutSec 60 | Out-Null # best effort; assumption: `service stop|status|install|uninstall` exist
  if (-not (Test-ServerUp)) { return $true }
  $procId = Get-ListenerPid (Get-ClipPort)
  if ($procId -gt 0 -and $procId -ne $PID) {
    $m = 'paperclip'; if ($env:CLIP_PROC_MATCH) { $m = $env:CLIP_PROC_MATCH }
    if ((Get-CommandLineOf $procId) -match $m) { try { & taskkill /T /F /PID $procId 2>&1 | Out-Null } catch { } }
  }
  for ($i = 0; $i -lt 10; $i++) { if (-not (Test-ServerUp)) { return $true }; Start-Sleep -Seconds 1 }
  return (-not (Test-ServerUp))
}

# ---- company and agents (control plane). Needs the local_trusted mode that `onboard --yes` sets up.
function Test-PcSignedIn { return (Invoke-PcJson -Arguments @('auth', 'whoami', '--json') -TimeoutSec 60).Ok }
# An earlier `auth login` leaves a token for this address in ~/.paperclip/auth.json. A fresh local Paperclip does not know it and
# answers 401 "Agent token did not verify", so QuickClip's own sign-in fails (seen with real paperclipai 2026.1117.0: whoami works
# without the file, exits 1 with it). Sets that entry aside, keeping the whole original as auth.json.quickclip-old. The file is edited
# as text (re-saving it through ConvertTo-Json would rewrite its dates in Windows PowerShell 5.1) and only saved if it still parses.
function Get-AuthFile { return (Join-Path (Split-Path (Split-Path (Get-InstanceDir) -Parent) -Parent) 'auth.json') }
function Remove-StaleCredential {
  $f = Get-AuthFile
  if (-not (Test-Path -LiteralPath $f)) { return $false }
  $new = [IO.File]::ReadAllText($f); $changed = $false
  foreach ($h in 'localhost', '127.0.0.1') {
    $key = [regex]::Escape("http://${h}:$(Get-ClipPort)")
    $n = [regex]::Replace($new, '"' + $key + '/?"\s*:\s*\{[^{}]*\}\s*,?', '')
    if ($n -ne $new) { $changed = $true; $new = $n }
  }
  if (-not $changed) { return $false }
  $new = [regex]::Replace($new, ',(\s*[}\]])', '$1')
  try { $null = $new | ConvertFrom-Json -ErrorAction Stop } catch { return $false }
  Copy-Item -LiteralPath $f -Destination "$f.quickclip-old" -Force
  [IO.File]::WriteAllText($f, $new)
  return $true
}
# Signed in, if need be after setting aside a stale saved token (local mode only: in login mode a token is the person's own). -> boolean
function Confirm-PcSignedIn {
  if (Test-PcSignedIn) { return $true }
  if ((Get-DeploymentMode) -eq 'authenticated') {
    # Login mode (a normal account with email and password): QuickClip is let in by a one-time approval in the browser.
    Write-Say 'Paperclip is in login mode, so QuickClip needs a one-time approval. Sign in to Paperclip in your browser, then follow the link below and approve QuickClip:'
    return ((Invoke-PcAuthLogin) -and (Test-PcSignedIn))
  }
  if (-not (Remove-StaleCredential)) { return $false }
  Write-Say 'An old saved sign-in for this address was set aside (a copy is kept as auth.json.quickclip-old next to it).'
  return (Test-PcSignedIn)
}
function Get-UnsafeText {
  param($V)
  if ($null -eq $V) { return $null }
  if ($V -is [string]) { if (Test-SafeArg $V) { return $null } else { return $V } }
  if ($V -is [System.Collections.IDictionary]) { foreach ($x in $V.Values) { $b = Get-UnsafeText $x; if ($b) { return $b } }; return $null }
  if ($V -is [System.Collections.IEnumerable]) { foreach ($x in $V) { $b = Get-UnsafeText $x; if ($b) { return $b } } }
  return $null
}
function New-Refusal {
  param([string]$Bad)
  $t = $Bad; if ($t.Length -gt 40) { $t = $t.Substring(0, 40) }
  return [pscustomobject]@{ Ok = $false; Id = ''; Pending = $false; Out = ((Get-Text 'This text is not allowed (it contains one of & | % < > ^ or a backtick)') + ": $t") }
}
function Get-Last {
  param([string]$Text, [int]$N = 6)
  return ((([string]$Text).Trim() -split "`r?`n") | Select-Object -Last $N) -join "`n"
}
# assumptions: payload {name, issuePrefix} is accepted and the reply has a top-level "id" (docs example shows both).
function New-PcCompany {
  param([string]$Name)
  $bad = Get-UnsafeText $Name; if ($bad) { return (New-Refusal $bad) }
  $prefix = $Name -replace '[^A-Za-z]', ''; if ($prefix.Length -gt 4) { $prefix = $prefix.Substring(0, 4) }; $prefix = $prefix.ToUpper(); if (-not $prefix) { $prefix = 'CO' }
  $r = Invoke-PcJson -Arguments @('company', 'create', '--payload-json', (@{ name = $Name; issuePrefix = $prefix } | ConvertTo-Json -Compress), '--json')
  $id = ''; if ($r.Ok -and $r.Data.id) { $id = [string]$r.Data.id }
  return [pscustomobject]@{ Ok = ($id -ne ''); Id = $id; Pending = $false; Out = $r.Out }
}
# -Governed sends a hire request that waits for board approval; otherwise the agent is created right away.
function New-PcAgent {
  param([string]$CompanyId, [string]$Name, [string]$Role, [string]$AdapterType, [hashtable]$AdapterConfig = @{}, [string]$Reason = '', [string]$Instructions = '', [switch]$Governed, [string]$Title = '')
  $bad = Get-UnsafeText @($CompanyId, $Name, $Role, $Title, $AdapterType, $AdapterConfig, $Reason, $Instructions); if ($bad) { return (New-Refusal $bad) }
  # role is Paperclip's fixed list; title is its free-text display title (a custom job title)
  $p = [ordered]@{ name = $Name; role = $Role; adapterType = $AdapterType; adapterConfig = $AdapterConfig }
  if ($Title) { $p['title'] = $Title }
  if ($Reason) { $p['reason'] = $Reason }
  if ($Instructions) { $p['instructionsBundle'] = @{ files = @{ 'AGENTS.md' = $Instructions } } }
  $verb = 'create'; if ($Governed) { $verb = 'hire' }
  $r = Invoke-PcJson -Arguments @('agent', $verb, '-C', $CompanyId, '--payload-json', ($p | ConvertTo-Json -Compress -Depth 6), '--json')
  $id = ''; $pending = $false
  if ($r.Ok -and $r.Data.id) { $id = [string]$r.Data.id; $pending = (([string]$r.Data.status -match 'pending') -or [bool]$r.Data.approval -or [bool]$r.Data.approvalId) }
  return [pscustomobject]@{ Ok = ($id -ne ''); Id = $id; Pending = $pending; Out = $r.Out }
}
function Get-PcAgents {
  param([string]$CompanyId)
  $r = Invoke-PcJson -Arguments @('agent', 'list', '-C', $CompanyId, '--json')
  if ($null -eq $r.Data) { return @() }
  return @($r.Data)
}
function Remove-PcAgent { param([string]$Id) return ((Invoke-Pc -Arguments @('agent', 'delete', $Id, '--yes') -TimeoutSec 60).ExitCode -eq 0) }
# Wakes the agent so the server runs its adapter once. A refusal carries the adapter's own reason. -> @{ Ok; Reason }
# A successful wake means "woke OK", not a full task test.
function Test-PcAgent {
  param([string]$CompanyId, [string]$AgentId)
  $r = Invoke-Pc -Arguments @('agent', 'wake', $AgentId, '-C', $CompanyId, '--reason', 'QuickClip check') -TimeoutSec 120
  if ($r.ExitCode -eq 0) { return [pscustomobject]@{ Ok = $true; Reason = '' } }
  $line = Get-Last ([string]$r.Output) 1; if (-not $line) { $line = Get-Text 'failed' }
  if ($line.Length -gt 200) { $line = $line.Substring(0, 200) }
  return [pscustomobject]@{ Ok = $false; Reason = $line }
}

# ---- login mode (Paperclip's "authenticated" mode): an owner account with an email and a password.
# Real paperclipai 2026.1117.0: the mode lives in config.json (server.deploymentMode). `auth bootstrap-ceo` reads that saved
# value, not the PAPERCLIP_DEPLOYMENT_MODE variable, and needs --force because a fresh local instance already has an admin.
function Get-InstanceConfigPath { param([string]$Name = 'default') return (Join-Path (Get-InstanceDir $Name) 'config.json') }
function Get-DeploymentMode {
  try { $m = [regex]::Match((Get-Content -Raw -LiteralPath (Get-InstanceConfigPath)), '"deploymentMode"\s*:\s*"([^"]*)"'); if ($m.Success) { return $m.Groups[1].Value } } catch { }
  return ''
}
# Replaces only that one setting in the text: re-saving the whole file through ConvertTo-Json would rewrite its dates in
# Windows PowerShell 5.1. -> $true when exactly one setting was found and changed
function Set-DeploymentMode {
  param([string]$Mode)
  $f = Get-InstanceConfigPath
  $t = [IO.File]::ReadAllText($f)
  if (([regex]::Matches($t, '"deploymentMode"\s*:\s*"[^"]*"')).Count -ne 1) { return $false }
  [IO.File]::WriteAllText($f, [regex]::Replace($t, '"deploymentMode"\s*:\s*"[^"]*"', ('"deploymentMode": "' + $Mode + '"')))
  return $true
}
# -> @{ Ok; Url; Out }: a one-time link where the person types their own email and password
function New-OwnerInvite {
  param([int]$Hours = 24)
  $r = Invoke-Pc -Arguments @('auth', 'bootstrap-ceo', '--force', '--expires-hours', [string]$Hours) -TimeoutSec 120
  $o = ([string]$r.Output) -replace '\x1b\[[0-9;?]*[A-Za-z]', ''
  $m = [regex]::Match($o, 'https?://\S+/invite/\S+')
  return [pscustomobject]@{ Ok = $m.Success; Url = $m.Value; Out = $o }
}
# Browser approval, so QuickClip can sign in once login mode is on. Runs attached to the console. -> boolean
function Invoke-PcAuthLogin {
  $cli = Get-PcCli
  if (-not $cli.Exe) { return $false }
  $p = Start-Process -FilePath $cli.Exe -ArgumentList (ConvertTo-ArgString (@($cli.Pre) + @('auth', 'login', '--no-browser'))) -NoNewWindow -Wait -PassThru
  return ($p.ExitCode -eq 0)
}

# ---- the instance folder (database and master key live here)
function Get-PaperclipRoot { return (Join-Path (Get-UserHome) '.paperclip') }
function Get-InstanceDir { param([string]$Name = 'default') return (Join-Path (Join-Path (Get-PaperclipRoot) 'instances') $Name) }
function Backup-Instance {
  param([string]$Name = 'default')
  $root = $env:CLIP_BACKUP_ROOT; if (-not $root) { $root = Join-Path (Join-Path (Get-UserHome) '.quickclip') 'backups' }
  $dir = Join-Path $root ((Get-Date -Format 'yyyyMMddHHmmss') + "-$PID-" + (Get-Random -Maximum 100000))
  New-Item -ItemType Directory -Force $dir | Out-Null
  Set-Content -LiteralPath (Join-Path $dir 'path.txt') -Value (Get-InstanceDir $Name)
  if (Test-Path -LiteralPath (Get-InstanceDir $Name)) { Copy-Item -LiteralPath (Get-InstanceDir $Name) -Destination (Join-Path $dir 'instance') -Recurse -Force }
  else { Set-Content -LiteralPath (Join-Path $dir 'none') -Value '' }
  return $dir
}
function Restore-Instance {
  param([string]$Dir)
  $target = ([string](Get-Content -LiteralPath (Join-Path $Dir 'path.txt') | Select-Object -First 1)).Trim()
  if (-not $target) { return }
  Remove-Item -LiteralPath $target -Recurse -Force -ErrorAction SilentlyContinue
  if (-not (Test-Path -LiteralPath (Join-Path $Dir 'none'))) {
    New-Item -ItemType Directory -Force (Split-Path -Parent $target) | Out-Null
    Copy-Item -LiteralPath (Join-Path $Dir 'instance') -Destination $target -Recurse -Force
  }
}
