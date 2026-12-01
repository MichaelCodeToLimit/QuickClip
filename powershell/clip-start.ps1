# QuickClip: start Paperclip (use it when its page says "Paperclip is offline").
param([string]$Lang = '')
$ErrorActionPreference = 'Stop'
$env:CLIP_ROOT = $PSScriptRoot
foreach ($f in 'Ui', 'Paperclip') { . (Join-Path (Join-Path $PSScriptRoot 'lib') "$f.ps1") }
if ($Lang) { $env:CLIP_LANG = $Lang }
Write-Say 'Starting Paperclip...'
if (Start-PcServer) { Write-Host "$(Get-Text 'Paperclip is running'): $(Get-ClipBaseUrl)"; exit 0 }
Write-Say 'Paperclip did not start. Try: npx paperclipai run'
exit 1
