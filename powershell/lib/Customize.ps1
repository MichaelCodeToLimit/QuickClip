# Customise: add, remove and re-test agents of a company that is already set up.
# Paperclip must be running, ours to talk to, and signed in. -> boolean
function Confirm-PcReady {
  if (-not (Test-ServerUp)) {
    Write-Say 'Starting Paperclip...'
    if (-not (Start-PcServer)) { Write-Say 'Paperclip did not start. Try: npx paperclipai run'; return $false }
  }
  if (-not (Test-IsPaperclip)) { Write-Host "Something else is using port $(Get-ClipPort), not Paperclip. Nothing was changed."; return $false }
  if (-not (Test-PcSignedIn)) { Write-Say 'QuickClip could not sign in to Paperclip on its own (it needs the local mode). Nothing was changed.'; return $false }
  return $true
}
function Find-Company {
  $id = Get-ConfFrom (Get-MainConfPath) 'COMPANY_ID'
  if ($id) { return [pscustomobject]@{ Id = $id; Name = (Get-ConfFrom (Get-MainConfPath) 'COMPANY') } }
  $r = Invoke-PcJson -Arguments @('company', 'list', '--json') -TimeoutSec 60
  $list = @($r.Data | Where-Object { $_ -and $_.id })
  if ($list.Count -eq 0) { return $null }
  $c = $list[0]
  if ($list.Count -gt 1) { $c = $list[(Read-Menu (Get-Text 'Which company?') @($list | ForEach-Object { if ($_.name) { [string]$_.name } else { [string]$_.id } })) - 1] }
  return [pscustomobject]@{ Id = [string]$c.id; Name = [string]$c.name }
}

function Invoke-CustomizeFlow {
  if (-not (Confirm-PcReady)) { return 1 }
  $co = Find-Company
  if (-not $co) { Write-Say 'No Paperclip company was found. Run the setup first.'; return 1 }
  $title = $co.Name; if (-not $title) { $title = $co.Id }
  Write-Host "$(Get-Text 'Company'): $title"
  for ($round = 0; $round -lt 50; $round++) {
    $c = Read-Menu (Get-Text 'What do you want to do?') @((Get-Text 'List the agents'), (Get-Text 'Add an agent'), (Get-Text 'Remove an agent'), (Get-Text 'Test the agents again'), (Get-Text 'Quit'))
    $agents = @(Get-PcAgents -CompanyId $co.Id)
    if ($c -eq 5) { return 0 }
    if ($c -eq 1) {
      if ($agents.Count -eq 0) { Write-Say 'There are no agents yet.' }
      foreach ($a in $agents) { $st = '?'; if ($a.status) { $st = [string]$a.status }; Write-Host "  $($a.name) ($($a.adapterType), $st)" }
    } elseif ($c -eq 2) {
      $ag = Read-Agent -Taken @($agents | ForEach-Object { ([string]$_.name).ToLower() }) -Advanced
      if (-not $ag) { continue }
      if ($ag.Adapter.Kind -eq 'local') { New-Item -ItemType Directory -Force $ag.Config.cwd | Out-Null }
      $r = New-PcAgent -CompanyId $co.Id -Name $ag.Name -Role $ag.Role -AdapterType $ag.Adapter.Type -AdapterConfig $ag.Config -Reason "$($ag.Role) (added by QuickClip)"
      if (-not $r.Ok) { Write-Say 'Could not create the agent:'; Write-Host (Get-Last $r.Out 4); continue }
      Save-AgentConf $ag $r.Id $co.Id 'customize'
      Show-Proof -CompanyId $co.Id -Created @([pscustomobject]@{ Ag = $ag; Id = $r.Id; Pending = $r.Pending }) | Out-Null
    } elseif ($c -eq 3) {
      if ($agents.Count -eq 0) { Write-Say 'There are no agents to remove.'; continue }
      $i = Read-Menu (Get-Text 'Which agent?') (@($agents | ForEach-Object { [string]$_.name }) + @((Get-Text 'Cancel')))
      if ($i -gt $agents.Count) { continue }
      $a = $agents[$i - 1]
      if (-not (Read-YesNo "$(Get-Text 'Remove') $($a.name)? $(Get-Text 'This cannot be undone.')" 'n')) { Write-Say 'Nothing was removed.'; continue }
      $bk = Invoke-Pc -Arguments @('db:backup') -TimeoutSec 120
      if ($bk.ExitCode -ne 0) {
        # Seen on a real Paperclip (2026.1117.0): db:backup can fail with ECONNREFUSED on the database port.
        Write-Host "$(Get-Text "Paperclip's own backup failed"): $(Get-Last ([string]$bk.Output) 1)"
        if (-not (Read-YesNo (Get-Text 'Make a QuickClip copy of the data instead? Paperclip stops for a moment.') 'y')) { Write-Say 'Nothing was removed.'; continue }
        if (-not (Stop-PcServer)) { Write-Say 'Paperclip did not stop, so nothing was removed.'; continue }
        Write-Host "$(Get-Text 'A backup copy was saved to') $(Backup-Instance)"
        if (-not (Confirm-PcReady)) { return 1 }
      }
      if (Remove-PcAgent -Id ([string]$a.id)) { Remove-Item -LiteralPath (Get-AgentConfPath ([string]$a.name)) -Force -ErrorAction SilentlyContinue; Write-Host "$(Get-Text 'Removed'): $($a.name)" }
      else { Write-Say 'Paperclip refused to remove it (an agent with cost history is kept). You can terminate it from Paperclip instead.' }
    } elseif ($c -eq 4) {
      if ($agents.Count -eq 0) { Write-Say 'There are no agents to test.'; continue }
      Show-Proof -CompanyId $co.Id -Created @($agents | ForEach-Object { [pscustomobject]@{ Ag = [pscustomobject]@{ Name = [string]$_.name; Type = [string]$_.adapterType }; Id = [string]$_.id; Pending = ([string]$_.status -match 'pending') } }) | Out-Null
    }
  }
  return 0
}
