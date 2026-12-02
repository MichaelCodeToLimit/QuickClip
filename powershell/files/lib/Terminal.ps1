# Paperclip terminal: a small prompt for everyday commands (start, stop, restart, pause and resume agents, ...).
# Everything goes through QuickClip's own helpers or Paperclip's CLI; nothing here is new to Paperclip.
$script:TerminalHelp = @(
  @('status', 'Is Paperclip running? Its address and login mode'),
  @('start', 'Start Paperclip'),
  @('stop', 'Stop Paperclip'),
  @('restart', 'Stop and start Paperclip'),
  @('open', 'Open Paperclip in your browser'),
  @('agents', 'List the agents'),
  @('pause <name|all>', 'Pause an agent, or all of them'),
  @('resume <name|all>', 'Resume a paused agent, or all of them'),
  @('wake <name>', 'Wake an agent now (a quick test run)'),
  @('backup', "Save a copy of Paperclip's data (Paperclip's own backup)"),
  @('help', 'Show this list'),
  @('exit', 'Close the terminal')
)
function Show-TerminalHelp { foreach ($h in $script:TerminalHelp) { Write-Host ('  ' + $h[0].PadRight(19) + ' ' + (Get-Text $h[1])) } }

# Paperclip's own `agent pause <id>` / `agent resume <id>`. -> boolean
function Set-PcAgentPaused { param([string]$Id, [bool]$Paused) $v = 'resume'; if ($Paused) { $v = 'pause' }; return ((Invoke-Pc -Arguments @('agent', $v, $Id) -TimeoutSec 60).ExitCode -eq 0) }

# Signed in and a company found, for the agent commands. -> the company, or $null (with the reason already said)
function Get-TerminalCompany {
  if (-not (Test-ServerUp)) { Write-Say 'Paperclip is not running. Type: start'; return $null }
  if (-not (Confirm-PcSignedIn)) { Write-Say 'QuickClip could not sign in to Paperclip. If it is in login mode, run: npx paperclipai auth login'; return $null }
  $co = Find-Company
  if (-not $co) { Write-Say 'No Paperclip company was found. Run the setup first.' }
  return $co
}
# The agents a name points at: one by name (any case), or every agent for "all".
function Select-TerminalAgents {
  param($Co, [string]$Name)
  $all = @(Get-PcAgents -CompanyId $Co.Id)
  if (-not $Name) { Write-Say 'Add the agent name, or all. Type agents to see the names.'; return @() }
  if ($Name -eq 'all') { return $all }
  $hit = @($all | Where-Object { ([string]$_.name) -eq $Name })
  if ($hit.Count -eq 0) { Write-Host "$(Get-Text 'No agent called') $Name. $(Get-Text 'Type agents to see the names.')" }
  return $hit
}

function Invoke-TerminalCommand {
  param([string]$Cmd, [string]$Arg)
  switch ($Cmd) {
    { $_ -in 'help', '?' } { Show-TerminalHelp; return }
    'status' {
      if (-not (Test-ServerUp)) { Write-Say 'Paperclip is not running. Type: start'; return }
      $mode = Get-Text 'no login (this computer only)'; if ((Get-DeploymentMode) -eq 'authenticated') { $mode = Get-Text 'login on (email and password)' }
      Write-Host "$(Get-Text 'Paperclip is running'): $(Get-ClipBaseUrl)   ($mode)"; return
    }
    'start' { Write-Say 'Starting Paperclip...'; if (Start-PcServer) { Write-Host "$(Get-Text 'Paperclip is running'): $(Get-ClipBaseUrl)" } else { Write-Say 'Paperclip did not start. Try: npx paperclipai run' }; return }
    'stop' { if (-not (Test-ServerUp)) { Write-Say 'Paperclip is not running.'; return }; if (Stop-PcServer) { Write-Say 'Paperclip stopped.' } else { Write-Say 'Paperclip did not stop.' }; return }
    'restart' {
      if ((Test-ServerUp) -and -not (Stop-PcServer)) { Write-Say 'Paperclip did not stop, so it was not restarted.'; return }
      Write-Say 'Starting Paperclip...'
      if (Start-PcServer) { Write-Host "$(Get-Text 'Paperclip is running'): $(Get-ClipBaseUrl)" } else { Write-Say 'Paperclip did not start. Try: npx paperclipai run' }; return
    }
    'open' {
      if (-not (Test-ServerUp)) { Write-Say 'Paperclip is not running. Type: start'; return }
      Write-Host "$(Get-Text 'Opening') $(Get-ClipBaseUrl)"
      if (-not $env:CLIP_TEST) { try { Start-Process (Get-ClipBaseUrl) | Out-Null } catch { } } # tests only check what is printed
      return
    }
    'backup' { $r = Invoke-Pc -Arguments @('db:backup') -TimeoutSec 120; if ($r.ExitCode -eq 0) { Write-Say 'Backup saved (Paperclip keeps it in its data folder).' } else { Write-Host "$(Get-Text "Paperclip's own backup failed"): $(Get-Last ([string]$r.Output) 1)" }; return }
    { $_ -in 'agents', 'pause', 'resume', 'wake' } {
      $co = Get-TerminalCompany; if (-not $co) { return }
      if ($Cmd -eq 'agents') {
        $all = @(Get-PcAgents -CompanyId $co.Id)
        if ($all.Count -eq 0) { Write-Say 'There are no agents yet.'; return }
        foreach ($a in $all) { $st = '?'; if ($a.status) { $st = [string]$a.status }; Write-Host "  $($a.name) ($($a.adapterType), $st)" }
        return
      }
      if ($Cmd -eq 'wake' -and $Arg -eq 'all') { Write-Say 'Wake one agent at a time: wake <name>.'; return }
      foreach ($a in @(Select-TerminalAgents -Co $co -Name $Arg)) {
        if ($Cmd -eq 'wake') { $t = Test-PcAgent -CompanyId $co.Id -AgentId ([string]$a.id); if ($t.Ok) { Write-Host "  + $($a.name): $(Get-Text 'woke OK')" } else { Write-Host "  x $($a.name): $($t.Reason)" } }
        elseif (Set-PcAgentPaused -Id ([string]$a.id) -Paused ($Cmd -eq 'pause')) { $w = 'resumed'; if ($Cmd -eq 'pause') { $w = 'paused' }; Write-Host "  $($a.name): $(Get-Text $w)" }
        else { Write-Host "  x $($a.name): $(Get-Text 'Paperclip refused')" }
      }
      return
    }
    default { Write-Host "$(Get-Text 'Unknown command'): $Cmd. $(Get-Text 'Type help for the list.')" }
  }
}

function Invoke-TerminalFlow {
  Write-Say 'Type a command and press Enter. Type help for the list, exit to close.'
  Show-TerminalHelp
  for ($i = 0; $i -lt 10000; $i++) {
    Write-Host 'paperclip> ' -NoNewline
    $line = [Console]::In.ReadLine()
    if ($null -eq $line) { return 0 } # input ended
    $line = $line.Trim()
    if (-not $line) { continue }
    $parts = $line -split '\s+', 2
    $c = $parts[0].ToLower(); $a = ''; if ($parts.Count -gt 1) { $a = $parts[1] }
    if ($c -in 'exit', 'quit') { return 0 }
    Invoke-TerminalCommand -Cmd $c -Arg $a
  }
  return 0
}
