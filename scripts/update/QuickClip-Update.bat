<# : batch part (PowerShell reads this whole file; cmd runs only the next lines)
@echo off
set "QC_HERE=%~dp0"
set "QC_SELF=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "iex ([IO.File]::ReadAllText($env:QC_SELF))" & echo. & pause & exit /b
#>
# Updates a QuickClip folder to the latest release: downloads that edition's zip from GitHub and copies its files
# over the old ones. Your settings, agents and Paperclip itself live in your user folder, not here, so they stay.
# Put this file in your QuickClip folder and double-click it (or double-click it anywhere and drag the folder in).
# CLIP_UPDATE_ZIP=<path to a zip> uses that zip instead of downloading (for tests).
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
  while (-not $zipName) {
    Write-Host 'This is not a QuickClip folder. Drag your QuickClip folder (the one with Setup.bat or clip-setup.bat) into this window and press Enter,'
    $dir = ([string](Read-Host 'or press Enter alone to stop')).Trim().Trim('"').TrimEnd('\')
    if (-not $dir) { Write-Host 'Nothing was changed.'; return }
    $zipName = Get-Edition $dir
  }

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
    # shortcut: files a newer version no longer has stay in the folder; nothing loads them.
    Copy-Item -Path (Join-Path $new '*') -Destination $dir -Recurse -Force
    Write-Host "QuickClip in $dir is now $tag. Your settings and agents were not touched."
  } catch {
    Write-Host "The update did not finish, and your folder may be partly updated: $($_.Exception.Message)"
    Write-Host "Download the zip yourself from $repo/releases/latest and unzip it over this folder."
  } finally {
    Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }
}
Update-QuickClip
