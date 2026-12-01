# QuickClip: add one agent to your Paperclip company, for example:
#   .\clip-add-agent.ps1 -Type claude -Name Writer
param([string]$Type, [string]$Name, [string]$Role, [string]$Title, [string]$Command, [string]$Url, [string]$Cwd, [string]$Model, [string]$Lang = '')
$ErrorActionPreference = 'Stop'
$env:CLIP_ROOT = $PSScriptRoot
foreach ($f in 'Ui', 'Paperclip', 'Adapters', 'Preflight', 'Simple', 'Customize', 'AddAgent') { . (Join-Path (Join-Path $PSScriptRoot 'lib') "$f.ps1") }
if ($Lang) { $env:CLIP_LANG = $Lang }
$preset = @{}
foreach ($k in 'Type', 'Name', 'Role', 'Title', 'Command', 'Url', 'Cwd', 'Model') { if ($PSBoundParameters.ContainsKey($k)) { $preset[$k.ToLower()] = [string]$PSBoundParameters[$k] } }
Assert-Terminal
Show-Banner 'ADD AN AGENT'
$code = @(Invoke-AddAgentFlow -Preset $preset)[-1]
exit ([int]$code)
