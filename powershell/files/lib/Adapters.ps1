# The agent types Paperclip can run (see docs/paperclip-api.md) and what each one needs before it is offered.
function New-Adapter { param([string]$Key, [string]$Label, [string]$Type, [string]$Kind, [string]$Exe = '') return [pscustomobject]@{ Key = $Key; Label = $Label; Type = $Type; Kind = $Kind; Exe = $Exe } }
$script:Adapters = @(
  (New-Adapter 'claude' 'Claude Code' 'claude_local' 'local' 'claude'), (New-Adapter 'codex' 'Codex' 'codex_local' 'local' 'codex'),
  (New-Adapter 'gemini' 'Gemini CLI' 'gemini_local' 'local' 'gemini'), (New-Adapter 'cursor' 'Cursor Agent' 'cursor' 'local' 'cursor-agent'),
  (New-Adapter 'opencode' 'OpenCode' 'opencode_local' 'local' 'opencode'), (New-Adapter 'pi' 'Pi' 'pi_local' 'local' 'pi'),
  (New-Adapter 'hermes' 'Hermes Agent' 'hermes_local' 'local' 'hermes'), (New-Adapter 'grok' 'Grok Build' 'grok_local' 'local' 'grok'),
  (New-Adapter 'kimi' 'Kimi Code' 'kimi_local' 'local' 'kimi'), (New-Adapter 'openclaw' 'OpenClaw (remote gateway)' 'openclaw_gateway' 'ws'),
  (New-Adapter 'process' 'Custom command' 'process' 'process'), (New-Adapter 'http' 'Webhook (HTTP)' 'http' 'http'))
function Get-AdapterByKey { param([string]$Key) return ($script:Adapters | Where-Object { $_.Key -eq $Key } | Select-Object -First 1) }

# -> @{ Available; Why }. Local agents need their program installed; the other kinds need nothing on this PC.
function Test-AdapterAvailable {
  param($A)
  if ($A.Kind -ne 'local' -or (Get-Exe $A.Exe)) { return [pscustomobject]@{ Available = $true; Why = '' } }
  return [pscustomobject]@{ Available = $false; Why = (Get-Text "$($A.Label) is not installed (the command `"$($A.Exe)`" was not found). Install it, then run QuickClip again.") }
}
# Turns the answers into Paperclip's adapterConfig. -> @{ Config; Error }
# assumption: config keys are cwd/model (local), command/args (process) and url (http, gateway); unknown keys would be
# rejected by Paperclip's own validation, which New-PcAgent reports.
# Windows: Paperclip's default engine for local agents (ACP) failed to start them in a real test with "ACP agent exited before
# initialize completed (exit=1)" (Paperclip issues #9941 and #5932). Its docs: engine "cli" is "always the classic Claude CLI" /
# "classic Codex CLI" and skips ACP. Documented for claude_local and codex_local only, so only those get it. This edition is Windows-only.
function Test-WantsCliEngine { param([string]$Type) return ($Type -in 'claude_local', 'codex_local') }
# Moves an existing Claude Code / Codex agent to the "cli" engine. Sends its current settings plus engine, so nothing else changes; an
# agent whose settings are not readable is left alone. -> $true when changed
function Set-PcAgentCliEngine {
  param($Agent)
  # Also cleans up hand-made fixes that break on updates (seen on a real PC): agentCommand (an ACP-only override) is dropped, and a
  # command pointing into a version-numbered folder (e.g. VS Code's ...\claude-code-2.1.325\claude.exe) goes back to the plain name.
  $cfg = $Agent.adapterConfig
  if (-not (Test-WantsCliEngine ([string]$Agent.adapterType)) -or -not $cfg -or -not $cfg.cwd) { return $false }
  $new = [ordered]@{}; $changed = ($cfg.engine -ne 'cli')
  foreach ($p in $cfg.PSObject.Properties) {
    if ($p.Name -eq 'agentCommand') { $changed = $true; continue }
    $new[$p.Name] = $p.Value
  }
  $new['engine'] = 'cli'
  if ($new.Contains('command') -and ([string]$new['command']) -match '[\\/][^\\/]*\d+\.\d+\.\d+[^\\/]*[\\/]') {
    $new['command'] = 'claude'; if ($Agent.adapterType -eq 'codex_local') { $new['command'] = 'codex' }; $changed = $true
  }
  if (-not $changed) { return $false }
  $r = Invoke-Pc -Arguments @('agent', 'update', [string]$Agent.id, '--payload-json', (@{ adapterConfig = $new } | ConvertTo-Json -Compress -Depth 8), '--json') -TimeoutSec 60
  return ($r.ExitCode -eq 0)
}
# Tries to fix a Claude Code / Codex agent whose test failed, before QuickClip shows the error: Paperclip's CLI engine without
# broken paths, then the newest program. `claude update` updates an installed Claude Code; npm installs or updates the rest
# (official packages: @anthropic-ai/claude-code, @openai/codex). -> list of what was done (empty when nothing applied)
function Repair-PcAgent {
  param([string]$CompanyId, [string]$AgentId)
  $a = Get-PcAgents -CompanyId $CompanyId | Where-Object { [string]$_.id -eq $AgentId } | Select-Object -First 1
  $pkg = @{ claude_local = @('claude', '@anthropic-ai/claude-code'); codex_local = @('codex', '@openai/codex') }[[string]$a.adapterType]
  if (-not $pkg) { return @() }
  $done = @()
  if (Set-PcAgentCliEngine $a) { $done += (Get-Text "switched to Paperclip's CLI engine") }
  $exe = $pkg[0]; $claude = Get-Exe 'claude'; $npm = Get-Exe 'npm'
  if ($exe -eq 'claude' -and $claude) { $r = Invoke-Capture -Exe $claude -Arguments @('update') -TimeoutSec 300 }
  elseif ($npm) { $r = Invoke-Capture -Exe $npm -Arguments @('install', '-g', "$($pkg[1])@latest") -TimeoutSec 600 }
  else { return @($done + "$(Get-Text 'could not update') ${exe}: $(Get-Text 'npm was not found')") }
  if ($r.ExitCode -eq 0) { $done += "$(Get-Text 'updated') $exe" } else { $done += "$(Get-Text 'could not update') ${exe}: $(Get-Last ([string]$r.Output) 1)" }
  return $done
}
function New-AdapterConfig {
  param($A, [hashtable]$Answers = @{})
  function Fail([string]$m) { return [pscustomobject]@{ Config = $null; Error = (Get-Text $m) } }
  function Ok($c) { return [pscustomobject]@{ Config = $c; Error = $null } }
  function Ans([string]$k) { if ($Answers.ContainsKey($k) -and $null -ne $Answers[$k]) { return ([string]$Answers[$k]).Trim() } else { return '' } }
  if (Get-UnsafeText $Answers) { return (Fail 'That text is not allowed (it contains one of & | % < > ^ or a backtick).') }
  if ($A.Kind -eq 'local') {
    $cwd = Ans 'cwd'; $model = Ans 'model'
    if (-not $cwd) { return (Fail 'Choose a work folder for this agent.') }
    if (-not [IO.Path]::IsPathRooted($cwd)) { return (Fail 'Give the full path of the folder (for example C:\Users\you\work).') }
    $c = @{ cwd = $cwd }; if ($model) { $c['model'] = $model }
    if (Test-WantsCliEngine $A.Type) { $c['engine'] = 'cli' }
    return (Ok $c)
  }
  if ($A.Kind -eq 'process') {
    $t = @((Ans 'command') -split '\s+' | Where-Object { $_ })
    if ($t.Count -eq 0) { return (Fail 'Type the command to run.') }
    return (Ok @{ command = $t[0]; args = @($t | Select-Object -Skip 1) })
  }
  $url = Ans 'url'
  if ($A.Kind -eq 'ws') { if ($url -notmatch '^(?i)wss?://\S+$') { return (Fail 'The address must start with ws:// or wss://.') } }
  elseif ($url -notmatch '^(?i)https?://\S+$') { return (Fail 'The address must start with http:// or https://.') }
  return (Ok @{ url = $url })
}
