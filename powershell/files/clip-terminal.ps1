# QuickClip: a small Paperclip terminal (start, stop, restart, pause and resume agents, ...).
param([string]$Lang = '')
$ErrorActionPreference = 'Stop'
$env:CLIP_ROOT = $PSScriptRoot
foreach ($f in 'Ui', 'Paperclip', 'Adapters', 'Preflight', 'Simple', 'Customize', 'Terminal') { . (Join-Path (Join-Path $PSScriptRoot 'lib') "$f.ps1") }
if ($Lang) { $env:CLIP_LANG = $Lang }
Show-Banner 'PAPERCLIP TERMINAL'
$code = @(Invoke-TerminalFlow)[-1]
exit ([int]$code)
