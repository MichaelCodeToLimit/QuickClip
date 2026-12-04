# UI, text and conf helpers. Prompts go to the host; answers are returned.
function Get-UserHome { if ($env:USERPROFILE) { return $env:USERPROFILE } else { return $env:HOME } }
function Get-ClipRoot { if ($env:CLIP_ROOT) { return $env:CLIP_ROOT } else { return (Split-Path -Parent $PSScriptRoot) } }

# No -Lang given: use the computer's display language (not in test mode, so tests always see English).
function Get-ClipLang {
  if ($env:CLIP_LANG) { return $env:CLIP_LANG }
  if ($env:CLIP_TEST -eq '1') { return 'en' }
  return (Get-UICulture).TwoLetterISOLanguageName
}
function Get-Text {
  param([string]$En)
  $lang = Get-ClipLang
  if ($lang -and $lang -ne 'en') {
    # Windows terminals draw left to right only, so Arabic and Hebrew use a copy already in display order (tools/lang-visual.mjs).
    if ($env:CLIP_RTL) { $visual = $env:CLIP_RTL -eq 'visual' } else { $visual = -not ($IsLinux -or $IsMacOS) }
    $f = Join-Path (Join-Path (Get-ClipRoot) 'lang') "$lang.visual.txt"
    if (-not ($visual -and (Test-Path -LiteralPath $f))) { $f = Join-Path (Join-Path (Get-ClipRoot) 'lang') "$lang.txt" }
    if (Test-Path -LiteralPath $f) {
      # Windows PowerShell 5.1 consoles print non-Latin letters as ? unless the output is UTF-8.
      if (-not $script:Utf8Out) { $script:Utf8Out = $true; try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch { } }
      foreach ($line in [IO.File]::ReadAllLines($f)) {
        $parts = $line -split "`t", 2
        if ($parts.Count -eq 2 -and $parts[0] -eq $En) { return $parts[1] }
      }
    }
  }
  return $En
}
function Write-Say { param([string]$En) Write-Host (Get-Text $En) }
function Write-Tip { param([string]$En) Write-Host ('Tip: ' + (Get-Text $En)) }

# ---- style (interactive terminals only; plain mode stays unstyled)
# Non-ASCII glyphs are built from code points so the file survives Windows PowerShell 5.1.
$script:Esc = [string][char]27
# Some older Windows consoles cannot draw the bullet, so fall back to a plain asterisk there.
$script:Bullet = [string][char]0x2A
if ($env:WT_SESSION -or ($PSVersionTable.PSEdition -eq 'Core' -and -not $IsWindows)) { $script:Bullet = [string][char]0x2022 }
$script:G = @{ Diamond = $script:Bullet; Bar = [string][char]0x2502; On = $script:Bullet; Off = [string][char]0x00B7; End = [string][char]0x2514; Block = [string][char]0x2588 }
function Enable-Vt {
  if ($script:VtDone) { return }
  $script:VtDone = $true
  try {
    Add-Type -Namespace QuickClip -Name Vt -MemberDefinition '[DllImport("kernel32.dll")] public static extern IntPtr GetStdHandle(int h); [DllImport("kernel32.dll")] public static extern bool GetConsoleMode(IntPtr h, out int m); [DllImport("kernel32.dll")] public static extern bool SetConsoleMode(IntPtr h, int m);' -ErrorAction Stop
    $h = [QuickClip.Vt]::GetStdHandle(-11); $m = 0
    if ([QuickClip.Vt]::GetConsoleMode($h, [ref]$m)) { [void][QuickClip.Vt]::SetConsoleMode($h, ($m -bor 4)) }
  } catch { }
}
function Format-Col { param([int]$N, [string]$T) return "$($script:Esc)[38;5;${N}m$T$($script:Esc)[0m" }
function Format-Green { param([string]$T) return (Format-Col 46 $T) }
function Format-Dim { param([string]$T) return "$($script:Esc)[2m$T$($script:Esc)[0m" }
function Format-Bold { param([string]$T) return "$($script:Esc)[1m$T$($script:Esc)[0m" }

function Show-Banner {
  param([string]$Subtitle = 'PAPERCLIP SETUP WIZARD')
  if (Test-PlainMode) { return }
  Enable-Vt
  $font = @{
    C = @(' ####', '#    ', '#    ', '#    ', ' ####'); L = @('#    ', '#    ', '#    ', '#    ', '#####')
    A = @(' ### ', '#   #', '#####', '#   #', '#   #'); W = @('#   #', '#   #', '# # #', '## ##', '#   #')
    Q = @(' ### ', '#   #', '# # #', '#  # ', ' ## #'); U = @('#   #', '#   #', '#   #', '#   #', ' ### ')
    P = @('#### ', '#   #', '#### ', '#    ', '#    ')
    I = @('#####', '  #  ', '  #  ', '  #  ', '#####'); K = @('#   #', '#  # ', '###  ', '#  # ', '#   #')
  }
  $greens = 22, 28, 34, 40, 46
  [Console]::Write("`n")
  for ($r = 0; $r -lt 5; $r++) {
    $row = foreach ($ch in 'QUICKCLIP'.ToCharArray()) { Format-Col $greens[$r] ($font[[string]$ch][$r].Replace('#', $script:G.Block)) }
    [Console]::Write(' ' + ($row -join '  ') + "`n")
  }
  [Console]::Write("`n   " + (Format-Dim (($Subtitle.ToCharArray()) -join ' ')) + "`n`n")
}

function Test-PlainMode { return (($env:CLIP_TEST -eq '1') -or [Console]::IsInputRedirected) }
function Assert-Terminal {
  if (($env:CLIP_TEST -eq '1') -or (-not [Console]::IsInputRedirected)) { return }
  Write-Host (Get-Text 'This wizard needs a terminal. Run it from a terminal window.')
  exit 2
}
function Read-Line {
  $l = [Console]::In.ReadLine()
  if ($null -eq $l) { return '' }
  return $l
}

# Read-Menu "prompt" @("a","b") -> 1-based number
function Read-Menu {
  param([string]$Prompt, [string[]]$Options)
  $n = $Options.Count
  if (Test-PlainMode) {
    Write-Host $Prompt
    for ($j = 1; $j -le $n; $j++) { Write-Host ("  $j) " + $Options[$j - 1]) }
    $v = 0
    if (-not [int]::TryParse((Read-Line), [ref]$v) -or $v -lt 1 -or $v -gt $n) { $v = 1 }
    return $v
  }
  Enable-Vt
  $e = $script:Esc; $g = $script:G
  $sel = 1; $first = $true
  [Console]::Write("$e[?25l" + (Format-Green "$($g.Diamond) ") + (Format-Bold $Prompt) + "`n")
  try {
    while ($true) {
      if (-not $first) { [Console]::Write("$e[$($n + 1)A") }
      $first = $false
      for ($i = 1; $i -le $n; $i++) {
        if ($i -eq $sel) { $line = (Format-Green "$($g.On) ") + (Format-Bold $Options[$i - 1]) } else { $line = Format-Dim "$($g.Off) $($Options[$i - 1])" }
        [Console]::Write("$e[2K" + (Format-Green "$($g.Bar) ") + $line + "`n")
      }
      [Console]::Write("$e[2K" + (Format-Green $g.End) + "`n")
      $k = [Console]::ReadKey($true)
      if ($k.Key -eq 'UpArrow') { if ($sel -gt 1) { $sel-- } }
      elseif ($k.Key -eq 'DownArrow') { if ($sel -lt $n) { $sel++ } }
      elseif ($k.Key -eq 'Enter') { return $sel }
      elseif ($k.KeyChar -ge '1' -and $k.KeyChar -le '9' -and ([int][string]$k.KeyChar) -le $n) { $sel = [int][string]$k.KeyChar }
    }
  } finally { [Console]::Write("$e[?25h") }
}

function Read-YesNo {
  param([string]$Prompt, [string]$Default = 'y')
  $hint = '[Y/n]'; if ($Default -eq 'n') { $hint = '[y/N]' }
  if (Test-PlainMode) { Write-Host "$Prompt $hint " -NoNewline } else { Enable-Vt; [Console]::Write((Format-Green "$($script:G.Diamond) ") + (Format-Bold $Prompt) + ' ' + (Format-Dim $hint) + ' ') }
  $a = Read-Line
  if ($a -eq '') { $a = $Default }
  return ($a -match '^[Yy]')
}

function Read-Text {
  param([string]$Prompt, [string]$Default = '')
  if (Test-PlainMode) {
    if ($Default -ne '') { Write-Host "$Prompt [$Default]: " -NoNewline } else { Write-Host "${Prompt}: " -NoNewline }
  } else {
    Enable-Vt
    $d = ''; if ($Default -ne '') { $d = ' ' + (Format-Dim "[$Default]") }
    [Console]::Write((Format-Green "$($script:G.Diamond) ") + (Format-Bold $Prompt) + $d + ': ')
  }
  $a = Read-Line
  if ($a -eq '') { return $Default }
  return $a
}

$script:Utf8 = New-Object System.Text.UTF8Encoding($false)
function Set-Conf {
  param([string]$Key, [string]$Value)
  $f = $env:CLIP_CONF
  if (-not $f) { throw 'CLIP_CONF not set' }
  New-Item -ItemType Directory -Force (Split-Path -Parent $f) | Out-Null
  $lines = @()
  if (Test-Path -LiteralPath $f) { $lines = @([IO.File]::ReadAllLines($f) | Where-Object { -not $_.StartsWith("$Key=") }) }
  $lines += "$Key=$Value"
  $tmp = "$f.tmp.$PID"
  [IO.File]::WriteAllText($tmp, (($lines -join "`n") + "`n"), $script:Utf8)
  Move-Item -LiteralPath $tmp -Destination $f -Force
}
function Get-Conf {
  param([string]$Key)
  $f = $env:CLIP_CONF
  if (-not $f -or -not (Test-Path -LiteralPath $f)) { return '' }
  $hit = @([IO.File]::ReadAllLines($f) | Where-Object { $_.StartsWith("$Key=") })
  if ($hit.Count -eq 0) { return '' }
  return $hit[-1].Substring($Key.Length + 1)
}
# ---- Plain, numbered help for every "cannot continue" moment (same wording as the Node edition) ----
$script:NeedPlan = 'You need a paid Claude plan (Pro or Max). A free Claude account cannot run Claude Code. See plans: https://claude.com/pricing'
