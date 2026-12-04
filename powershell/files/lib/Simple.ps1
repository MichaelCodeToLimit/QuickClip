# Simple mode: about 6 screens. The helpers here are shared with advanced, customise and uninstall.
$script:NotAllowed = 'That text is not allowed (it contains one of & | % < > ^ or a backtick).'
function Get-AgentsDir { $r = $env:CLIP_HOME; if (-not $r) { $r = Join-Path (Get-UserHome) '.quickclip' }; return (Join-Path $r 'agents') }
function Get-AgentConfPath { param([string]$Name) return (Join-Path (Get-AgentsDir) "$Name.conf") }
function Get-MainConfPath { return (Join-Path (Split-Path -Parent (Get-AgentsDir)) 'quickclip.conf') }
# Set-Conf/Get-Conf work on $env:CLIP_CONF, so point it at the file for the call.
function Set-ConfIn { param([string]$File, [string]$Key, [string]$Value) $old = $env:CLIP_CONF; $env:CLIP_CONF = $File; try { Set-Conf $Key $Value } finally { $env:CLIP_CONF = $old } }
function Get-ConfFrom { param([string]$File, [string]$Key) $old = $env:CLIP_CONF; $env:CLIP_CONF = $File; try { return (Get-Conf $Key) } finally { $env:CLIP_CONF = $old } }
function Get-Slug { param([string]$S) $x = ($S.ToLower() -replace '[^a-z0-9]+', '-').Trim('-'); if ($x) { return $x } else { return 'agent' } }

function Read-CompanyName {
  for ($t = 0; $t -lt 3; $t++) {
    $n = (Read-Text (Get-Text 'Name your company') 'My Company').Trim()
    if (-not $n -or $n.Length -gt 60) { Write-Say 'Use 1 to 60 characters.' }
    elseif (-not (Test-SafeArg $n)) { Write-Say $script:NotAllowed }
    else { return $n }
  }
  return $null
}

# Asks about one agent. -> @{ Adapter; Name; Role; Config } or $null. $Taken holds lower-case names already used.
# The only roles Paperclip accepts (from its own error message, real paperclipai 2026.1117.0).
$script:Roles = @('ceo', 'cto', 'cmo', 'cfo', 'security', 'engineer', 'designer', 'pm', 'qa', 'devops', 'researcher', 'general')
function Read-Agent {
  # -AllowCancel adds a "Cancel" item to the type menu (for an extra agent); choosing it returns the string 'cancel'.
  param([string[]]$Taken = @(), [switch]$Advanced, [hashtable]$Preset = @{}, [switch]$AllowCancel)
  # $Preset (from the add-agent flags): type, name, role, cwd, model, command, url. A preset value is never asked about, and
  # a bad one is reported once and gives $null instead of asking again.
  $a = $null
  if ($Preset.ContainsKey('type')) {
    $a = $script:Adapters | Where-Object { $_.Key -eq ([string]$Preset['type']).ToLower() } | Select-Object -First 1
    if (-not $a) { Write-Host "$(Get-Text 'Unknown agent type') `"$($Preset['type'])`". $(Get-Text 'Choose one of'): $(($script:Adapters | ForEach-Object { $_.Key }) -join ', ')"; return $null }
    $d = Test-AdapterAvailable $a
    if (-not $d.Available) { Write-Host $d.Why; return $null }
  }
  for ($t = 0; $t -lt 3 -and -not $a; $t++) {
    $labels = @($script:Adapters | ForEach-Object { if ((Test-AdapterAvailable $_).Available) { $_.Label } else { "$($_.Label) ($(Get-Text 'not installed'))" } })
    if ($AllowCancel) { $labels += (Get-Text 'Cancel') }
    $pick = Read-Menu (Get-Text 'What kind of agent?') $labels
    if ($AllowCancel -and $pick -eq $labels.Count) { return 'cancel' }
    $c = $script:Adapters[$pick - 1]
    $d = Test-AdapterAvailable $c
    if ($d.Available) { $a = $c } else { Write-Host $d.Why }
  }
  if (-not $a) { return $null }
  $name = ''
  if ($Preset.ContainsKey('name')) {
    $n = ([string]$Preset['name']).Trim()
    if ($n -notmatch '^[A-Za-z0-9][A-Za-z0-9 _-]{0,39}$') { Write-Say 'Use letters, numbers, spaces, - and _ (up to 40 characters).'; return $null }
    if ($Taken -contains $n.ToLower()) { Write-Say 'You already have an agent with that name.'; return $null }
    $name = $n
  }
  for ($t = 0; $t -lt 3 -and -not $name; $t++) {
    $def = 'CEO'; if ($Taken.Count -gt 0) { $def = "$($a.Key)-agent" }
    $n = (Read-Text (Get-Text 'Name this agent') $def).Trim()
    if ($n -notmatch '^[A-Za-z0-9][A-Za-z0-9 _-]{0,39}$') { Write-Say 'Use letters, numbers, spaces, - and _ (up to 40 characters).' }
    elseif ($Taken -contains $n.ToLower()) { Write-Say 'You already have an agent with that name.' }
    else { $name = $n }
  }
  if (-not $name) { return $null }
  $defRole = 'ceo'; if ($Taken.Count -gt 0) { $defRole = 'engineer' }
  $roleHelp = "$(Get-Text 'Role must be one of'): $($script:Roles -join ', ')"
  $titleHelp = 'Use a title of up to 80 characters without & | % < > ^ or backticks.'
  $title = ''
  if ($Preset.ContainsKey('title')) {
    $title = ([string]$Preset['title']).Trim()
    if (-not $title -or $title.Length -gt 80 -or -not (Test-SafeArg $title)) { Write-Host $titleHelp; return $null }
  }
  if ($Preset.ContainsKey('role')) {
    $role = ([string]$Preset['role']).Trim().ToLower()
    if ($script:Roles -notcontains $role) { Write-Host $roleHelp; return $null }
  } elseif ($title) {
    $role = 'general' # a custom title with no role: Paperclip's catch-all role
  } elseif ($Preset.Count -gt 0) {
    $role = $defRole # a scripted call (flags given) is not quizzed about the optional role
  } else {
    $order = @($defRole) + @($script:Roles | Where-Object { $_ -ne $defRole }) # the default first, so just pressing Enter keeps it
    $labels = @(for ($i = 0; $i -lt $order.Count; $i++) { if ($i -eq 0) { "$($order[$i]) ($(Get-Text 'recommended'))" } else { $order[$i] } })
    $labels += (Get-Text 'Custom (type your own title)')
    $pick = Read-Menu (Get-Text 'Role') $labels
    if ($pick -eq $labels.Count) {
      # Paperclip only accepts its own role list, but it has a free-text display title: use role "general" and the typed title.
      for ($t = 0; $t -lt 3 -and -not $title; $t++) {
        $x = (Read-Text (Get-Text 'Custom title (for example: Head of Growth)') '').Trim()
        if ($x -and $x.Length -le 80 -and (Test-SafeArg $x)) { $title = $x } else { Write-Host $titleHelp }
      }
      $role = 'general'
    } else { $role = $order[$pick - 1] }
  }
  $presetKey = 'url'; if ($a.Kind -eq 'local') { $presetKey = 'cwd' } elseif ($a.Kind -eq 'process') { $presetKey = 'command' }
  for ($t = 0; $t -lt 3; $t++) {
    $ans = @{}
    if ($a.Kind -eq 'local') {
      $def = Join-Path (Join-Path (Get-UserHome) 'paperclip-agents') (Get-Slug $name)
      if ($Preset.ContainsKey('cwd')) { $ans['cwd'] = $Preset['cwd'] } elseif ($Advanced) { $ans['cwd'] = (Read-Text (Get-Text 'Work folder (full path)') $def).Trim() } else { $ans['cwd'] = $def }
      if ($Preset.ContainsKey('model')) { $ans['model'] = $Preset['model'] } elseif ($Advanced) { $ans['model'] = (Read-Text (Get-Text 'Model (leave empty for the default)') '').Trim() }
    } elseif ($a.Kind -eq 'process') {
      if ($Preset.ContainsKey('command')) { $ans['command'] = $Preset['command'] } else { $ans['command'] = Read-Text (Get-Text 'Command to run (for example: node worker.js)') '' }
    } else {
      $q = 'Webhook address (http:// or https://)'; if ($a.Kind -eq 'ws') { $q = 'Gateway address (ws:// or wss://)' }
      if ($Preset.ContainsKey('url')) { $ans['url'] = $Preset['url'] } else { $ans['url'] = Read-Text (Get-Text $q) '' }
    }
    $r = New-AdapterConfig $a $ans
    if ($r.Error) { Write-Host $r.Error; if ($Preset.ContainsKey($presetKey)) { return $null }; continue }
    return [pscustomobject]@{ Adapter = $a; Name = $name; Role = $role; Title = $title; Config = $r.Config }
  }
  return $null
}
function Read-Agents {
  param([switch]$Advanced)
  $agents = @()
  for ($i = 0; $i -lt 10; $i++) {
    $ag = Read-Agent -Taken @($agents | ForEach-Object { $_.Name.ToLower() }) -Advanced:$Advanced -AllowCancel:($agents.Count -gt 0)
    if ($ag -is [string]) { Write-Say 'No more agents were added.'; break }
    if (-not $ag) { Write-Say 'Could not read usable answers for that agent, so it was skipped.'; break }
    $agents += $ag
    if (-not (Read-YesNo (Get-Text 'Add another agent?') 'n')) { break }
  }
  return $agents
}

# Backs up the Paperclip instance, runs the work; restores it on failure, exception or Ctrl+C. -> @{ Ok; Backup }
function Invoke-WithRollback {
  param([scriptblock]$Work)
  $backup = Backup-Instance; $done = $false
  try { $done = [bool](& $Work); return [pscustomobject]@{ Ok = $done; Backup = $backup } }
  finally { if (-not $done) { Stop-PcServer | Out-Null; Restore-Instance $backup } }
}

# Is it safe to go on? Stops a Paperclip that is already running (a live database cannot be backed up safely).
# -> @{ Ok; Stopped }
function Initialize-Server {
  if (-not (Test-ServerUp)) { return [pscustomobject]@{ Ok = $true; Stopped = $false } }
  if (-not (Test-IsPaperclip)) {
    Write-Host ((Get-Text 'Something else is already using port') + " $(Get-ClipPort), " + (Get-Text 'so Paperclip cannot start there. Close that program, then run QuickClip again.'))
    return [pscustomobject]@{ Ok = $false; Stopped = $false }
  }
  Write-Say 'Paperclip is already running. QuickClip stops it for a moment to back up its data safely, then starts it again.'
  if (-not (Read-YesNo (Get-Text 'Stop Paperclip now?') 'y')) { Write-Say 'Nothing was changed.'; return [pscustomobject]@{ Ok = $false; Stopped = $false } }
  if (-not (Stop-PcServer)) { Write-Say 'Paperclip did not stop, so nothing was changed. Stop it yourself, then run QuickClip again.'; return [pscustomobject]@{ Ok = $false; Stopped = $false } }
  return [pscustomobject]@{ Ok = $true; Stopped = $true }
}

# Installs (onboard), starts and signs in. -> boolean
function Install-Paperclip {
  param([bool]$Service = $false)
  Write-Say 'Installing Paperclip. The first time this downloads it and can take a few minutes...'
  $r = Invoke-PcOnboard -Service:$Service
  if (-not $r.Ok -and $r.E404) {
    Write-Say 'npm could not find Paperclip on your registry. Trying again with the public registry (https://registry.npmjs.org)...'
    $r = Invoke-PcOnboard -Registry 'https://registry.npmjs.org' -Service:$Service
  }
  if (-not $r.Ok) { Write-Say 'Installing Paperclip failed:'; Write-Host (Get-Last $r.Out); return $false }
  Write-Say 'Starting Paperclip...'
  if (-not (Start-PcServer)) { Write-Say 'Paperclip did not start. Try again, or start it yourself with: npx paperclipai run'; return $false }
  if (-not (Test-IsPaperclip)) { Write-Say 'Something answered, but it does not look like Paperclip. Nothing more was done.'; return $false }
  if (-not (Confirm-PcSignedIn)) { Write-Say 'QuickClip could not sign in to Paperclip on its own. This happens when Paperclip is set to a mode that needs a browser sign-in.'; return $false }
  return $true
}

# Creates the company and every agent. -> @{ Ok; CompanyId; Created = @(@{ Ag; Id; Pending }) }
function New-All {
  param([string]$Company, $Agents, [bool]$Governed = $false)
  $c = New-PcCompany -Name $Company
  if (-not $c.Ok) { Write-Say 'Could not create the company:'; Write-Host (Get-Last $c.Out); return [pscustomobject]@{ Ok = $false; CompanyId = ''; Created = @() } }
  $created = @()
  foreach ($ag in $Agents) {
    if ($ag.Adapter.Kind -eq 'local') { New-Item -ItemType Directory -Force $ag.Config.cwd | Out-Null }
    $r = New-PcAgent -CompanyId $c.Id -Name $ag.Name -Role $ag.Role -AdapterType $ag.Adapter.Type -AdapterConfig $ag.Config -Reason "$($ag.Role) (set up by QuickClip)" -Governed:$Governed -Title $ag.Title
    if (-not $r.Ok) { Write-Host ((Get-Text 'Could not create the agent') + " $($ag.Name):`n$(Get-Last $r.Out)"); return [pscustomobject]@{ Ok = $false; CompanyId = $c.Id; Created = $created } }
    $created += [pscustomobject]@{ Ag = $ag; Id = $r.Id; Pending = $r.Pending }
  }
  return [pscustomobject]@{ Ok = $true; CompanyId = $c.Id; Created = $created }
}

# Prints one line per agent. A pending agent is not tested. -> number of agents that failed
function Test-LocalAgent {
  param($Ag)
  $kind = ''
  if ($Ag.Adapter) { $kind = $Ag.Adapter.Kind }
  elseif ($Ag.Type) { $a = $script:Adapters | Where-Object { $_.Type -eq $Ag.Type } | Select-Object -First 1; if ($a) { $kind = $a.Kind } }
  return ($kind -eq 'local')
}
# After waking a local agent Paperclip is watched for a while: on a real Windows run its server crashed seconds after
# such a wake, and "woke OK" alone hid that. -> number of agents that failed
function Show-Proof {
  param([string]$CompanyId, $Created)
  $failed = 0; $watched = @()
  foreach ($x in @($Created)) {
    if ($x.Pending) { Write-Host "  - $($x.Ag.Name): $(Get-Text 'waiting for approval in Paperclip (the agent was created, but has not been tested)')"; continue }
    $t = Test-PcAgent -CompanyId $CompanyId -AgentId $x.Id
    if (-not $t.Ok) {
      # Try to fix it first (CLI engine, newest Claude Code / Codex), then test once more; the error shows only if that fails too.
      $type = if ($x.Ag.Adapter) { $x.Ag.Adapter.Type } else { $x.Ag.Type }
      if ($type -in 'claude_local', 'codex_local') { Write-Host "  $($x.Ag.Name): $(Get-Text 'the test failed, trying to fix it (this can take a few minutes)...')" }
      $done = @(Repair-PcAgent -CompanyId $CompanyId -AgentId $x.Id)
      foreach ($d in $done) { Write-Host "    $d" }
      if ($done.Count -gt 0) { $t = Test-PcAgent -CompanyId $CompanyId -AgentId $x.Id }
    }
    if (-not $t.Ok) { $failed++; Write-Host "  x $($x.Ag.Name): $($t.Reason)" }
    elseif (Test-LocalAgent $x.Ag) { $watched += $x.Ag.Name }
    else { Write-Host "  + $($x.Ag.Name): $(Get-Text 'woke OK')" }
  }
  if ($watched.Count -gt 0) {
    # Real runs: the server died 20 to 24 seconds after the wake, so 40 gives a safe margin.
    $sec = 40; if ($env:CLIP_WAKE_WATCH) { $sec = [int]$env:CLIP_WAKE_WATCH }
    if ($sec -gt 0) { Write-Host "  $(Get-Text 'Watching Paperclip for') $sec $(Get-Text 'seconds to be sure it stays up after waking') $($watched -join ', ')..." }
    $alive = Watch-PcServer -Sec $sec
    foreach ($n in $watched) {
      if ($alive) { Write-Host "  + ${n}: $(Get-Text 'woke OK')" }
      else { $failed++; Write-Host "  x ${n}: $(Get-Text 'Paperclip stopped right after the wake, so the agent did not run. Start it again with: npx paperclipai run')" }
    }
  }
  return $failed
}

function Save-AgentConf {
  param($Ag, [string]$Id, [string]$CompanyId, [string]$Mode)
  $f = Get-AgentConfPath $Ag.Name
  Set-ConfIn $f 'NAME' $Ag.Name; Set-ConfIn $f 'ID' $Id; Set-ConfIn $f 'COMPANY_ID' $CompanyId; Set-ConfIn $f 'TYPE' $Ag.Adapter.Type; Set-ConfIn $f 'MODE' $Mode
}
function Save-Confs {
  param([string]$Company, [string]$CompanyId, $Created, [string]$Mode, [string]$Backup)
  $f = Get-MainConfPath
  Set-ConfIn $f 'COMPANY' $Company; Set-ConfIn $f 'COMPANY_ID' $CompanyId; Set-ConfIn $f 'PORT' ([string](Get-ClipPort)); Set-ConfIn $f 'MODE' $Mode; Set-ConfIn $f 'BACKUP' $Backup
  foreach ($x in @($Created)) { Save-AgentConf $x.Ag $x.Id $CompanyId $Mode }
}
function Show-Summary {
  param([string]$Company, $Agents)
  Write-Host ''; Write-Say 'Ready to set up:'
  Write-Host "  $(Get-Text 'Company'): $Company"
  foreach ($ag in @($Agents)) { Write-Host "  $(Get-Text 'Agent'): $($ag.Name) ($($ag.Adapter.Label), $(if ($ag.Title) { "$($ag.Title) [$($ag.Role)]" } else { $ag.Role }))" }
}

# AskOptions (advanced only) -> @{ Governed; Service; Version } or $null to stop.
function Invoke-SetupFlow {
  param([switch]$Advanced, [scriptblock]$AskOptions)
  if (-not (Invoke-Preflight)) { return 1 }
  $srv = Initialize-Server
  if (-not $srv.Ok) { return 1 }
  $o = [pscustomobject]@{ Governed = $false; Service = $false; Version = '' }
  if ($AskOptions) {
    $o = & $AskOptions
    if (-not $o) { Write-Say 'Nothing was changed.'; if ($srv.Stopped) { Start-PcServer | Out-Null }; return 1 }
    if ($o.Version) { $env:CLIP_PC_VERSION = $o.Version }
  }
  $company = Read-CompanyName
  if (-not $company) { Write-Say 'No usable company name. Nothing was changed.'; return 1 }
  $agents = @(Read-Agents -Advanced:$Advanced)
  if ($agents.Count -eq 0) { Write-Say 'No agents chosen. Nothing was changed.'; return 1 }
  Show-Summary $company $agents
  if (-not (Read-YesNo (Get-Text 'Set everything up now?') 'y')) { Write-Say 'Cancelled. Nothing was changed.'; if ($srv.Stopped) { Start-PcServer | Out-Null }; return 1 }

  $script:SetupResult = $null
  $rb = Invoke-WithRollback {
    if (-not (Install-Paperclip -Service ([bool]$o.Service))) { return $false }
    $script:SetupResult = New-All -Company $company -Agents $agents -Governed ([bool]$o.Governed)
    return $script:SetupResult.Ok
  }
  if (-not $rb.Ok) {
    Write-Say 'Setup failed. Your previous Paperclip data was restored.'
    if ($srv.Stopped) { Start-PcServer | Out-Null }
    return 1
  }
  $res = $script:SetupResult
  $mode = 'simple'; if ($Advanced) { $mode = 'advanced' }
  Save-Confs -Company $company -CompanyId $res.CompanyId -Created $res.Created -Mode $mode -Backup $rb.Backup
  Write-Host ''; Write-Say 'Checking each agent...'
  $failed = [int](Show-Proof -CompanyId $res.CompanyId -Created $res.Created)
  Write-Host ''
  if ($failed -gt 0) { Write-Host "$failed $(Get-Text 'agent(s) need attention (details above). They are created, so fix the cause and test again from the Customise tool.')" }
  else { Write-Say 'Done! Your company is ready.' }
  if (Read-YesNo (Get-Text 'Start Paperclip automatically when you sign in to this computer?') 'y') {
    $af = Enable-Autostart
    if ($af) { Write-Host "$(Get-Text 'Paperclip will start by itself when you sign in. Entry:') $af" }
    else { Write-Say 'Could not set up the automatic start. You can start Paperclip with the start script instead.' }
  }
  if (Read-YesNo (Get-Text 'Add QuickClip to the Start menu, with icons?') 'y') {
    $desk = Read-YesNo (Get-Text 'Also put the shortcuts on the Desktop?') 'n'
    $made = @(New-QuickClipShortcuts -Desktop:$desk)
    if ($made.Count -gt 0) { Write-Host "$(Get-Text 'Shortcuts added'): $($made.Count) ($(Get-Text 'Start menu > QuickClip'))" }
  }
  if (Test-ServerUp) { Write-Host "$(Get-Text 'Open Paperclip'): $(Get-ClipBaseUrl)" }
  else { Write-Say 'Paperclip is not running now. Start it by double-clicking Start Paperclip.bat, or run: npx paperclipai run' }
  if ($failed -gt 0) { return 1 } else { return 0 }
}

# ---- shortcuts with icons. Windows cannot give a .bat file its own icon, so QuickClip makes shortcuts (.lnk) to the .bat files, each with
# the matching icon from files\icons: a "QuickClip" folder in the Start menu, and on request the Desktop. CLIP_SHORTCUT_DIR and
# CLIP_DESKTOP_DIR redirect them (tests); with CLIP_TEST and no redirect nothing is written.
$script:ShortcutList = @(
  @('Setup', 'Setup.bat', 'setup.ico'), @('Customise', 'Customise.bat', 'customise.ico'), @('Add an agent', 'Add an agent.bat', 'add-agent.ico'),
  @('Start Paperclip', 'Start Paperclip.bat', 'start.ico'), @('Paperclip Terminal', 'Paperclip Terminal.bat', 'terminal.ico'), @('Uninstall', 'Uninstall.bat', 'uninstall.ico')
)
function Get-ShortcutDirs {
  $menu = $env:CLIP_SHORTCUT_DIR; if (-not $menu -and -not $env:CLIP_TEST) { $menu = Join-Path ([Environment]::GetFolderPath('Programs')) 'QuickClip' }
  $desk = $env:CLIP_DESKTOP_DIR; if (-not $desk -and -not $env:CLIP_TEST) { $desk = [Environment]::GetFolderPath('Desktop') }
  return [pscustomobject]@{ Menu = $menu; Desktop = $desk }
}
# -> the shortcut files written
function New-QuickClipShortcuts {
  param([switch]$Desktop)
  $dirs = Get-ShortcutDirs
  if (-not $dirs.Menu) { return @() }
  $launchers = Split-Path -Parent (Get-ClipRoot) # the .bat files sit one folder above files\
  $icons = Join-Path (Get-ClipRoot) 'icons'
  $made = @()
  try {
    $sh = New-Object -ComObject WScript.Shell
    $targets = @(@{ Dir = $dirs.Menu; Prefix = '' })
    if ($Desktop -and $dirs.Desktop) { $targets += @{ Dir = $dirs.Desktop; Prefix = 'QuickClip ' } }
    foreach ($t in $targets) {
      New-Item -ItemType Directory -Force $t.Dir | Out-Null
      foreach ($s in $script:ShortcutList) {
        $bat = Join-Path $launchers $s[1]
        if (-not (Test-Path -LiteralPath $bat)) { continue }
        $f = Join-Path $t.Dir "$($t.Prefix)$($s[0]).lnk"
        $lnk = $sh.CreateShortcut($f)
        $lnk.TargetPath = $bat; $lnk.WorkingDirectory = $launchers; $lnk.Description = "QuickClip: $($s[0])"
        $ico = Join-Path $icons $s[2]; if (Test-Path -LiteralPath $ico) { $lnk.IconLocation = "$ico,0" }
        $lnk.Save(); $made += $f
      }
    }
  } catch { Write-Say 'Could not make the shortcuts. You can still double-click the .bat files.' }
  return $made
}
# -> how many shortcuts were removed (the Start-menu folder, and QuickClip's own Desktop shortcuts)
function Remove-QuickClipShortcuts {
  $dirs = Get-ShortcutDirs; $n = 0
  if ($dirs.Menu -and (Test-Path -LiteralPath $dirs.Menu)) { $n += @(Get-ChildItem -LiteralPath $dirs.Menu -Filter '*.lnk').Count; Remove-Item -LiteralPath $dirs.Menu -Recurse -Force -ErrorAction SilentlyContinue }
  if ($dirs.Desktop) { foreach ($s in $script:ShortcutList) { $f = Join-Path $dirs.Desktop "QuickClip $($s[0]).lnk"; if (Test-Path -LiteralPath $f) { Remove-Item -LiteralPath $f -Force; $n++ } } }
  return $n
}
function Invoke-SimpleFlow { return (Invoke-SetupFlow) }
