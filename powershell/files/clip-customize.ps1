# QuickClip: add, remove and re-test the agents of your Paperclip company.
param([string]$Lang = '')
$ErrorActionPreference = 'Stop'
$env:CLIP_ROOT = $PSScriptRoot
foreach ($f in 'Ui', 'Paperclip', 'Adapters', 'Preflight', 'Simple', 'Customize') { . (Join-Path (Join-Path $PSScriptRoot 'lib') "$f.ps1") }
if ($Lang) { $env:CLIP_LANG = $Lang }
Assert-Terminal
Show-Banner 'CUSTOMISE YOUR COMPANY'
$code = @(Invoke-CustomizeFlow)[-1]
exit ([int]$code)
