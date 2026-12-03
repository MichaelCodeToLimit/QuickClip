BeforeAll {
  . "$PSScriptRoot\TestHelpers.ps1"
  foreach ($f in 'Ui', 'Paperclip', 'Adapters', 'Preflight') { . (Join-Path (Join-Path $script:Root 'lib') "$f.ps1") }
}

Describe 'Paperclip library' {
  BeforeEach {
    $script:Tmp = Join-Path ([IO.Path]::GetTempPath()) ('clip-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Force $script:Tmp | Out-Null
    $script:H = New-TestEnv -Tmp $script:Tmp
  }
  AfterEach { Stop-PcServer | Out-Null; Stop-FakePaperclip; Restore-TestEnv; Remove-Item -Recurse -Force $script:Tmp -ErrorAction SilentlyContinue }

  It 'Test-SafeArg allows quotes and backslashes but rejects cmd metacharacters' {
    Test-SafeArg '{"a":"C:\\x y"}' | Should -BeTrue
    foreach ($bad in 'a&b', 'a|b', 'a%b', 'a<b', 'a>b', 'a^b', ('a' + [char]96 + 'b')) { Test-SafeArg $bad | Should -BeFalse }
  }
  It 'Test-ServerUp is false when nothing listens and Test-IsPaperclip is false for a foreign server' {
    Test-ServerUp | Should -BeFalse
    $p = Start-Process node -ArgumentList '-e', "`"require('http').createServer((q,r)=>r.end('hello')).listen($env:CLIP_PORT,'127.0.0.1');setTimeout(()=>process.exit(),20000)`"" -WindowStyle Hidden -PassThru
    try {
      for ($i = 0; $i -lt 50 -and -not (Test-ServerUp); $i++) { Start-Sleep -Milliseconds 100 }
      Test-ServerUp | Should -BeTrue
      Test-IsPaperclip | Should -BeFalse
    } finally { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }
  }
  It 'onboard starts the server, Test-IsPaperclip is true, Stop-PcServer stops it' {
    (Invoke-PcOnboard).Ok | Should -BeTrue
    Start-PcServer -WaitSec 20 | Should -BeTrue
    Test-IsPaperclip | Should -BeTrue
    Stop-PcServer | Should -BeTrue
    Test-ServerUp | Should -BeFalse
  }
  It 'onboard returns as soon as the server answers when onboard itself never exits (real Paperclip does this)' {
    $env:STUB_ONBOARD_BLOCKS = '1'
    $sw = [Diagnostics.Stopwatch]::StartNew()
    $r = Invoke-PcOnboard
    $r.Ok | Should -BeTrue
    $sw.Elapsed.TotalSeconds | Should -BeLessThan 20
    Test-IsPaperclip | Should -BeTrue
  }
  It 'Watch-PcServer is true while the server keeps answering and false once it goes away' {
    (Invoke-PcOnboard).Ok | Should -BeTrue
    Start-PcServer -WaitSec 20 | Should -BeTrue
    Watch-PcServer -Sec 2 | Should -BeTrue
    Stop-PcServer | Should -BeTrue
    $sw = [Diagnostics.Stopwatch]::StartNew()
    Watch-PcServer -Sec 10 | Should -BeFalse
    $sw.Elapsed.TotalSeconds | Should -BeLessThan 6
  }
  It 'onboard reports E404 without a registry and succeeds with the public one' {
    $env:STUB_E404 = '1'
    $bad = Invoke-PcOnboard
    $bad.Ok | Should -BeFalse; $bad.E404 | Should -BeTrue
    (Invoke-PcOnboard -Registry 'https://registry.npmjs.org').Ok | Should -BeTrue
  }
  It 'New-PcCompany round-trips a name with quotes and a backslash' {
    $name = 'Acme "Co" \ Ltd'
    $c = New-PcCompany -Name $name
    $c.Ok | Should -BeTrue
    $c.Id | Should -Match '^co-'
    (Get-FakeState $script:H).companies[0].name | Should -Be $name
  }
  It 'New-PcCompany refuses text with cmd metacharacters' {
    $c = New-PcCompany -Name 'R&D'
    $c.Ok | Should -BeFalse
    $c.Out | Should -Match 'not allowed'
  }
  It 'New-PcAgent creates an active agent and a governed hire is reported pending' {
    $c = New-PcCompany -Name 'Acme'
    $a = New-PcAgent -CompanyId $c.Id -Name 'Dev' -Role 'engineer' -AdapterType 'process' -AdapterConfig @{ command = 'node'; args = @() }
    $a.Ok | Should -BeTrue; $a.Pending | Should -BeFalse
    $env:STUB_PENDING = '1'
    $g = New-PcAgent -CompanyId $c.Id -Name 'CTO' -Role 'cto' -AdapterType 'claude_local' -AdapterConfig @{} -Governed
    $g.Ok | Should -BeTrue; $g.Pending | Should -BeTrue
  }
  It 'Test-PcAgent passes, and fails with the reason when the wake is refused' {
    (Test-PcAgent -CompanyId 'co-1' -AgentId 'ag-1').Ok | Should -BeTrue
    $env:STUB_WAKE_FAIL = '1'
    $r = Test-PcAgent -CompanyId 'co-1' -AgentId 'ag-1'
    $r.Ok | Should -BeFalse; $r.Reason | Should -Match 'not logged in'
  }
  It 'Backup-Instance copies the instance and Restore-Instance puts it back, or removes a new one' {
    Invoke-PcOnboard | Out-Null
    $cfg = Join-Path (Get-InstanceDir) 'config.json'
    Set-Content -Path $cfg -Value '{"keep":true}' -NoNewline
    $dir = Backup-Instance
    Set-Content -Path $cfg -Value '{"keep":false}' -NoNewline
    Restore-Instance $dir
    (Get-Content -Raw $cfg) | Should -Be '{"keep":true}'
    Test-Path (Join-Path $dir 'instance\secrets\master.key') | Should -BeTrue
    Remove-Item -Recurse -Force (Get-InstanceDir)
    $none = Backup-Instance
    Invoke-PcOnboard | Out-Null
    Restore-Instance $none
    Test-Path (Get-InstanceDir) | Should -BeFalse
  }
}

Describe 'Adapters and preflight' {
  BeforeEach {
    $script:Tmp = Join-Path ([IO.Path]::GetTempPath()) ('clip-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Force $script:Tmp | Out-Null
    $script:H = New-TestEnv -Tmp $script:Tmp
  }
  AfterEach { Restore-TestEnv; Remove-Item -Recurse -Force $script:Tmp -ErrorAction SilentlyContinue }

  It 'has exactly the 12 Paperclip adapter types' {
    ($script:Adapters | ForEach-Object { $_.Type } | Sort-Object) -join ',' | Should -Be ((@('claude_local', 'codex_local', 'cursor', 'gemini_local', 'grok_local', 'hermes_local', 'http', 'kimi_local', 'opencode_local', 'openclaw_gateway', 'pi_local', 'process') | Sort-Object) -join ',')
    (Get-AdapterByKey 'claude').Type | Should -Be 'claude_local'
  }
  It 'Test-AdapterAvailable: installed is available, missing says how, remote kinds always available' {
    (Test-AdapterAvailable (Get-AdapterByKey 'claude')).Available | Should -BeTrue
    $c = Test-AdapterAvailable (Get-AdapterByKey 'cursor')
    $c.Available | Should -BeFalse; $c.Why | Should -Match 'cursor-agent'
    foreach ($k in 'process', 'http', 'openclaw') { (Test-AdapterAvailable (Get-AdapterByKey $k)).Available | Should -BeTrue }
  }
  It 'New-AdapterConfig validates folders, commands and addresses' {
    (New-AdapterConfig (Get-AdapterByKey 'codex') @{ cwd = 'relative\dir' }).Error | Should -Match 'full path'
    (New-AdapterConfig (Get-AdapterByKey 'codex') @{}).Error | Should -Match 'folder'
    $ok = New-AdapterConfig (Get-AdapterByKey 'codex') @{ cwd = 'C:\work\a'; model = 'o4-mini' }
    $ok.Config.cwd | Should -Be 'C:\work\a'; $ok.Config.model | Should -Be 'o4-mini'
    $ok.Config.engine | Should -Be 'cli' # Codex on Windows: Paperclip's CLI engine (its default ACP engine failed to start agents)
    (New-AdapterConfig (Get-AdapterByKey 'gemini') @{ cwd = 'C:\work\g' }).Config.ContainsKey('engine') | Should -BeFalse
    $p = New-AdapterConfig (Get-AdapterByKey 'process') @{ command = 'node script.js --fast' }
    $p.Config.command | Should -Be 'node'; ($p.Config.args -join ' ') | Should -Be 'script.js --fast'
    (New-AdapterConfig (Get-AdapterByKey 'process') @{ command = 'node a.js & calc' }).Error | Should -Match 'not allowed'
    (New-AdapterConfig (Get-AdapterByKey 'process') @{ command = '  ' }).Error | Should -Match 'command'
    (New-AdapterConfig (Get-AdapterByKey 'http') @{ url = 'ftp://example.com' }).Error | Should -Match 'http'
    (New-AdapterConfig (Get-AdapterByKey 'openclaw') @{ url = 'http://x' }).Error | Should -Match 'ws'
    (New-AdapterConfig (Get-AdapterByKey 'openclaw') @{ url = 'ws://127.0.0.1:18789' }).Config.url | Should -Be 'ws://127.0.0.1:18789'
  }
  It 'Test-NodeVersion needs 24.11 or newer and explains the upgrade' {
    (Test-NodeVersion '24.11.0').Ok | Should -BeTrue
    (Test-NodeVersion '24.22.1').Ok | Should -BeTrue
    (Test-NodeVersion '25.0.0').Ok | Should -BeTrue
    (Test-NodeVersion '24.10.9').Ok | Should -BeFalse
    $old = Test-NodeVersion '22.1.0'
    $old.Ok | Should -BeFalse; $old.Msg | Should -Match '24\.11'; $old.Msg | Should -Match 'nodejs\.org'
  }
  It 'Test-PublicRegistry recognises npmjs and flags anything else' {
    Test-PublicRegistry 'https://registry.npmjs.org/' | Should -BeTrue
    Test-PublicRegistry 'https://npm.pkg.github.com/' | Should -BeFalse
    Test-PublicRegistry '' | Should -BeTrue
  }
}
