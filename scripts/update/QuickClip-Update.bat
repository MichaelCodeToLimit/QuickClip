<# : batch part (PowerShell reads this whole file; cmd runs only the next lines)
@echo off
set "QC_HERE=%~dp0"
set "QC_SELF=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "iex ([IO.File]::ReadAllText($env:QC_SELF))" & echo. & pause & exit /b
#>
# Installs or updates QuickClip from the latest release on GitHub. Unzipping here is much faster than in Windows
# Explorer, and the files are not marked as downloaded, so Windows does not warn about each one.
# - In a QuickClip folder: downloads that edition's zip and copies it over the old files. Your settings, agents and
#   Paperclip itself live in your user folder, not here, so they stay.
# - Anywhere else: installs the PowerShell edition in a new "QuickClip" folder next to this file (or updates
#   another folder you drag in).
# CLIP_UPDATE_ZIP=<path to a zip> uses that zip instead of downloading (for tests); CLIP_TEST=1 skips starting setup.
function Get-Edition([string]$Dir) {
  if (Test-Path -LiteralPath (Join-Path $Dir 'files\clip-setup.ps1')) { return 'quickclip-powershell.zip' }
  if (Test-Path -LiteralPath (Join-Path $Dir 'bin\quickclip.mjs')) { return 'quickclip-node.zip' }
  return $null
}

function Update-QuickClip {
  $ErrorActionPreference = 'Stop'
  $repo = 'https://github.com/MichaelCodeToLimit/QuickClip'
  $dir = ($env:QC_HERE).TrimEnd('\')
  $zipName = Get-Edition $dir
  $install = $false
  if (-not $zipName) {
    $target = Join-Path $dir 'QuickClip'
    if (Get-Edition $target) { $dir = $target; $zipName = Get-Edition $dir }
    else {
      Write-Host 'There is no QuickClip here.'
      Write-Host "  1) Install QuickClip in $target"
      Write-Host '  2) Update a QuickClip folder somewhere else'
      if (([string](Read-Host 'Choose 1 or 2 (Enter = 1)')).Trim() -eq '2') {
        while (-not $zipName) {
          Write-Host 'Drag your QuickClip folder (the one with Setup.bat or clip-setup.bat) into this window and press Enter,'
          $dir = ([string](Read-Host 'or press Enter alone to stop')).Trim().Trim('"').TrimEnd('\')
          if (-not $dir) { Write-Host 'Nothing was changed.'; return }
          $zipName = Get-Edition $dir
          if (-not $zipName) { Write-Host 'That is not a QuickClip folder.' }
        }
      } else {
        if ((Test-Path -LiteralPath $target) -and (Get-ChildItem -LiteralPath $target -Force | Select-Object -First 1)) {
          Write-Host "There is already a folder named QuickClip here, and it is not QuickClip. Nothing was changed."; return
        }
        $dir = $target; $zipName = 'quickclip-powershell.zip'; $install = $true
      }
    }
  }
  $verb = if ($install) { 'install' } else { 'update' }

  $tmp = Join-Path ([IO.Path]::GetTempPath()) ('quickclip-update-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tmp | Out-Null
  try {
    $zip = Join-Path $tmp $zipName
    if ($env:CLIP_UPDATE_ZIP) {
      Copy-Item -LiteralPath $env:CLIP_UPDATE_ZIP -Destination $zip
      $tag = 'the test zip'
    } else {
      [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
      # The "latest" link redirects to the newest release's file; the redirect also names its version.
      $req = [Net.HttpWebRequest]::Create("$repo/releases/latest/download/$zipName")
      $req.AllowAutoRedirect = $false
      $res = $req.GetResponse(); $url = $res.Headers['Location']; $res.Close()
      if (-not $url) { throw 'GitHub did not say where the latest release is.' }
      $tag = ([regex]::Match($url, '/download/([^/]+)/')).Groups[1].Value
      Write-Host "Downloading QuickClip $tag ($zipName)..."
      $ProgressPreference = 'SilentlyContinue'
      Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing
    }
    $new = Join-Path $tmp 'new'
    # Not Expand-Archive: started from a PowerShell 7 window, Windows PowerShell loads 7's copy of it, which fails.
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [IO.Compression.ZipFile]::ExtractToDirectory($zip, $new)
    if ((Get-Edition $new) -ne $zipName) { throw 'the download is not the expected QuickClip edition' }
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    # shortcut: files a newer version no longer has stay in the folder; nothing loads them.
    Copy-Item -Path (Join-Path $new '*') -Destination $dir -Recurse -Force
    if ($zipName -eq 'quickclip-powershell.zip') { attrib +h (Join-Path $dir 'files') } # the support scripts; only the launchers should show
  } catch {
    Write-Host "The $verb did not finish, and the folder may be partly written: $($_.Exception.Message)"
    Write-Host "Download the zip yourself from $repo/releases/latest and unzip it there."
    return
  } finally {
    Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }
  if (-not $install) { Write-Host "QuickClip in $dir is now $tag. Your settings and agents were not touched."; return }
  Write-Host "QuickClip $tag is installed in $dir. Next time, start it with Setup.bat in that folder."
  if ($env:CLIP_TEST -eq '1') { return }
  if (([string](Read-Host 'Start setup now? [Y/n]')).Trim() -match '^[Nn]') { return }
  Push-Location -LiteralPath $dir
  try { & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $dir 'files\clip-setup.ps1') } finally { Pop-Location }
}
Update-QuickClip
