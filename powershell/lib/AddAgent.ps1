# Add one agent from the command line (flags), for scripts and quick use. Questions are only asked for what the flags leave out.
function Invoke-AddAgentFlow {
  param([hashtable]$Preset = @{})
  if (-not (Confirm-PcReady)) { return 1 }
  $co = Find-Company
  if (-not $co) { Write-Say 'No Paperclip company was found. Run the setup first.'; return 1 }
  $agents = @(Get-PcAgents -CompanyId $co.Id)
  $ag = Read-Agent -Taken @($agents | ForEach-Object { ([string]$_.name).ToLower() }) -Advanced:($Preset.Count -eq 0) -Preset $Preset
  if (-not $ag) { return 1 }
  if ($ag.Adapter.Kind -eq 'local') { New-Item -ItemType Directory -Force $ag.Config.cwd | Out-Null }
  $r = New-PcAgent -CompanyId $co.Id -Name $ag.Name -Role $ag.Role -AdapterType $ag.Adapter.Type -AdapterConfig $ag.Config -Reason "$($ag.Role) (added by QuickClip)"
  if (-not $r.Ok) { Write-Say 'Could not create the agent:'; Write-Host (Get-Last $r.Out 4); return 1 }
  Save-AgentConf $ag $r.Id $co.Id 'add-agent'
  $p = Show-Proof -CompanyId $co.Id -Created @([pscustomobject]@{ Ag = $ag; Id = $r.Id; Pending = $r.Pending })
  if ($p -is [array]) { $p = $p[-1] }
  if ([int]$p -gt 0) { return 1 } # Show-Proof returns how many agents failed
  return 0
}
