# QuickClip: stop Paperclip, or reset it completely (with a backup first).
param([string]$Lang = '')
$ErrorActionPreference = 'Stop'
$env:CLIP_ROOT = $PSScriptRoot
foreach ($f in 'Ui', 'Paperclip', 'Adapters', 'Preflight', 'Simple', 'Uninstall') { . (Join-Path (Join-Path $PSScriptRoot 'lib') "$f.ps1") }
if ($Lang) { $env:CLIP_LANG = $Lang }
Assert-Terminal
Show-Banner 'REMOVE PAPERCLIP'
$code = @(Invoke-UninstallFlow)[-1]
exit ([int]$code)
