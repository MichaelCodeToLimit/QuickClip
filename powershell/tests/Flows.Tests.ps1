BeforeAll {
  . "$PSScriptRoot\TestHelpers.ps1"
  foreach ($f in 'Ui', 'Paperclip') { . (Join-Path (Join-Path $script:Root 'lib') "$f.ps1") }
}

Describe 'PowerShell flows' {
  BeforeEach {
    $script:Tmp = Join-Path ([IO.Path]::GetTempPath()) ('clip-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Force $script:Tmp | Out-Null
    $script:H = New-TestEnv -Tmp $script:Tmp
    # company, agent 1 (Claude Code, name), add another, agent 2 (custom command, name, command), no more, confirm. Role = a menu, Enter keeps the default.
    $script:Happy = "Acme Corp`n1`nBoss`n`ny`n11`nWorker`n`nnode worker.js`nn`ny`n"
    # Advanced: reach (this computer), version, background service?, board approval? | company | agent 1 also asks folder and model
    $script:AdvRest = "Acme Corp`n1`nBoss`n`n`n`ny`n11`nWorker`n`nnode worker.js`nn`ny`n"
    function script:Setup { param([string]$A, [string]$Mode = 'simple') Invoke-Wizard -ScriptName 'clip-setup.ps1' -Answers $A -ExtraArgs @('-Mode', $Mode) }
    function script:Cust { param([string]$A) Invoke-Wizard -ScriptName 'clip-customize.ps1' -Answers $A }
    function script:Uninst { param([string]$A) Invoke-Wizard -ScriptName 'clip-uninstall.ps1' -Answers $A }
    function script:Inst { Join-Path $script:H '.paperclip\instances\default' }
  }
  AfterEach { Stop-FakePaperclip; Restore-TestEnv; Remove-Item -Recurse -Force $script:Tmp -ErrorAction SilentlyContinue }

  Context 'Simple' {
    It 'installs, creates the company and two agents, and proves each one' {
      $r = Setup $script:Happy
      $r.Code | Should -Be 0
      $s = Get-FakeState $script:H
      $s.companies[0].name | Should -Be 'Acme Corp'
      (($s.agents | ForEach-Object { "$($_.name):$($_.adapterType)" }) -join ',') | Should -Be 'Boss:claude_local,Worker:process'
      $r.Out | Should -Match 'Boss: woke OK'
      $r.Out | Should -Match "http://localhost:$($env:CLIP_PORT)"
      Test-Path "$env:CLIP_HOME\agents\Boss.conf" | Should -BeTrue
    }
    It 'saying yes to the automatic start writes the sign-in start entry; saying no writes nothing' {
      $r = Setup ($script:Happy + "y`n")
      $r.Code | Should -Be 0
      $f = Join-Path $env:CLIP_AUTOSTART_DIR 'QuickClip Paperclip.cmd'
      Test-Path $f | Should -BeTrue
      (Get-Content -Raw $f) | Should -Match ' run'
      $r.Out | Should -Match 'start by itself'
      Remove-Item -Recurse -Force (Join-Path $script:H '.paperclip'), $env:CLIP_AUTOSTART_DIR -ErrorAction SilentlyContinue
      Stop-FakePaperclip
      (Setup ($script:Happy + "n`n")).Code | Should -Be 0
      Test-Path $f | Should -BeFalse
    }
    It 'choosing Cancel in the agent menu after "Add another agent?" adds nothing more and carries on' {
      $r = Setup "Acme Corp`n1`nBoss`n`ny`n13`ny`nn`n"
      $r.Code | Should -Be 0
      (@((Get-FakeState $script:H).agents | ForEach-Object { $_.name }) -join ',') | Should -Be 'Boss'
      $r.Out | Should -Match 'No more agents were added'
    }
    It "the role is a menu of Paperclip's own roles (Enter keeps ceo / engineer), and a picked role is used" {
      $r = Setup $script:Happy
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'ceo \(recommended\)'
      (@((Get-FakeState $script:H).agents | ForEach-Object { $_.role }) -join ',') | Should -Be 'ceo,engineer'
      Remove-Item -Recurse -Force (Join-Path $script:H '.paperclip'), $env:CLIP_AUTOSTART_DIR -ErrorAction SilentlyContinue
      Stop-FakePaperclip
      (Setup "Acme Corp`n1`nBoss`n2`nn`ny`nn`n").Code | Should -Be 0
      (@((Get-FakeState $script:H).agents)[0]).role | Should -Be 'cto'
    }
    It "Custom in the role menu asks for your own title, saved as Paperclip's free-text title with the general role" {
      $r = Setup "Acme Corp`n1`nBoss`n13`nHead of Growth`nn`ny`nn`n"
      $r.Code | Should -Be 0
      $a = @((Get-FakeState $script:H).agents)[0]
      $a.role | Should -Be 'general'
      $a.title | Should -Be 'Head of Growth'
      $r.Out | Should -Match 'Head of Growth \[general\]'
    }
    It 'a stale saved sign-in token (auth.json from an earlier login) is set aside, not a reason to fail' {
      $dir = Join-Path $script:H '.paperclip'; New-Item -ItemType Directory -Force $dir | Out-Null
      $saved = Join-Path $dir 'auth.json'; $url = "http://localhost:$($env:CLIP_PORT)"
      Set-Content -Path $saved -NoNewline -Value ('{"version":1,"credentials":{"' + $url + '":{"apiBase":"' + $url + '","token":"pcp_stale","createdAt":"2026-12-01T17:51:59.804Z"},"http://localhost:1":{"apiBase":"x","token":"keep","createdAt":"2026-12-01T17:51:59.804Z"}}}')
      $r = Setup $script:Happy
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'old saved sign-in'
      $after = Get-Content -Raw $saved
      $after | Should -Not -Match 'pcp_stale'
      $after | Should -Match 'localhost:1'
      $after | Should -Match '2026-12-01T17:51:59.804Z'
      Test-Path "$saved.quickclip-old" | Should -BeTrue
      @((Get-FakeState $script:H).agents).Count | Should -Be 2
    }
    It 'the start script starts Paperclip and says where it is' {
      (Setup $script:Happy).Code | Should -Be 0
      Stop-FakePaperclip
      $r = Invoke-Wizard -ScriptName 'clip-start.ps1' -Answers ''
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'Paperclip is running'
    }
    It 'a foreign program on the port stops the wizard before anything is installed' {
      $p = Start-Process node -ArgumentList '-e', "`"require('http').createServer((q,r)=>r.end('hello')).listen($env:CLIP_PORT,'127.0.0.1');setTimeout(()=>process.exit(),60000)`"" -WindowStyle Hidden -PassThru
      try {
        for ($i = 0; $i -lt 50 -and -not (Test-ServerUp); $i++) { Start-Sleep -Milliseconds 100 }
        $r = Setup $script:Happy
        $r.Code | Should -Be 1
        $r.Out | Should -Match 'something else'
        Get-FakeState $script:H | Should -BeNullOrEmpty
      } finally { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }
    }
    It 'existing Paperclip data is backed up first and kept' {
      New-Item -ItemType Directory -Force (Inst) | Out-Null
      Set-Content -Path (Join-Path (Inst) 'config.json') -Value '{"keep":true}' -NoNewline
      $r = Setup $script:Happy
      $r.Code | Should -Be 0
      $b = (Get-ChildItem $env:CLIP_BACKUP_ROOT | Select-Object -First 1).FullName
      (Get-Content -Raw (Join-Path $b 'instance\config.json')) | Should -Be '{"keep":true}'
      (Get-Content -Raw (Join-Path (Inst) 'config.json')) | Should -Be '{"keep":true}'
    }
    It 'an E404 from a private registry is retried with the public one' {
      $env:STUB_E404 = '1'
      $r = Setup $script:Happy
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'registry\.npmjs\.org'
    }
    It 'an agent waiting for board approval is reported pending, not OK' {
      $env:STUB_PENDING = '1'
      $r = Setup $script:Happy
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'Boss: waiting for approval'
      $r.Out | Should -Not -Match 'woke OK'
    }
    It 'a failed wake is reported with its reason and exits 1' {
      $env:STUB_WAKE_FAIL = '1'
      $r = Setup $script:Happy
      $r.Code | Should -Be 1
      $r.Out | Should -Match 'not logged in'
      $r.Out | Should -Match 'need attention'
    }
    It 'a failed Claude Code test is repaired first (claude update) and passes on the second try' {
      $env:STUB_WAKE_FAIL_ONCE = '1'
      $r = Setup $script:Happy
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'Boss: the test failed, trying to fix it'
      $r.Out | Should -Match 'updated claude'
      $r.Out | Should -Match 'Boss: woke OK'
      (Get-Content -Raw $env:STUB_LOG) | Should -Match '(?m)^claude update\r?$'
    }
    It 'a local agent whose wake takes Paperclip down is reported as stopped, not OK, and exits 1' {
      $env:STUB_CRASH_ON_WAKE = '1'
      $r = Setup $script:Happy
      $r.Code | Should -Be 1
      $r.Out | Should -Match 'Boss: Paperclip stopped right after the wake'
      $r.Out | Should -Not -Match 'Boss: woke OK'
      $r.Out | Should -Match 'Worker: woke OK'
      $r.Out | Should -Match 'need attention'
      $r.Out | Should -Match 'Paperclip is not running now'
      $r.Out | Should -Not -Match 'Open Paperclip'
    }
    It 'when sign-in to Paperclip fails, the fresh install is rolled back' {
      $env:STUB_AUTH_FAIL = '1'
      $r = Setup $script:Happy
      $r.Code | Should -Be 1
      $r.Out | Should -Match 'previous'
      Test-Path (Inst) | Should -BeFalse
    }
    It 'a Paperclip that is already running is stopped for the backup, then setup carries on' {
      Invoke-PcOnboard | Out-Null; Start-PcServer -WaitSec 20 | Out-Null
      $r = Setup ("y`n" + $script:Happy)
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'already running'
      @((Get-FakeState $script:H).agents).Count | Should -Be 2
    }
    It 'declining to stop a running Paperclip changes nothing' {
      Invoke-PcOnboard | Out-Null; Start-PcServer -WaitSec 20 | Out-Null
      $r = Setup ("n`n" + $script:Happy)
      $r.Code | Should -Be 1
      $r.Out | Should -Match 'Nothing was changed'
      Get-FakeState $script:H | Should -BeNullOrEmpty
    }
    It 'company text with a shell character is refused and asked again' {
      $r = Setup ("R&D`nAcme`n" + $script:Happy.Substring($script:Happy.IndexOf("`n") + 1))
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'not allowed'
      (Get-FakeState $script:H).companies[0].name | Should -Be 'Acme'
    }
  }

  Context 'Advanced' {
    It 'asks the extra questions, installs without a background service and creates agents directly' {
      $r = Setup ("1`n`nn`n" + $script:AdvRest) 'advanced'
      $r.Code | Should -Be 0
      @((Get-FakeState $script:H).agents).Count | Should -Be 2
      $log = Get-StubLog -Tmp $script:Tmp
      $log | Should -Match 'onboard --yes --no-install-service'
      $log | Should -Match 'agent create'
    }
    It 'choosing the network option explains why it is not available and asks again' {
      $r = Setup ("2`n1`n`nn`n" + $script:AdvRest) 'advanced'
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'needs a browser sign-in'
    }
    It 'board approval reaches Paperclip, and the background service is not offered on Windows' {
      $r = Setup ("1`n`ny`n" + $script:AdvRest) 'advanced'
      $r.Code | Should -Be 0
      $log = Get-StubLog -Tmp $script:Tmp
      $log | Should -Match 'agent hire'
      $log | Should -Match 'onboard --yes --no-install-service'
      $r.Out | Should -Match 'cannot run as a background service on Windows'
    }
    It 'a version that is not latest/canary/x.y.z is refused and asked again' {
      $r = Setup ("1`nx; rm -rf`n`nn`n" + $script:AdvRest) 'advanced'
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'latest'
    }
  }

  Context 'Customise' {
    It 'lists, adds and tests agents of the company' {
      (Setup $script:Happy).Code | Should -Be 0
      $r = Cust "1`n2`n11`nExtra`n`nnode x.js`n4`n9`n"
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'Boss'
      $r.Out | Should -Match 'Extra: woke OK'
      @((Get-FakeState $script:H).agents).Count | Should -Be 3
      Test-Path "$env:CLIP_HOME\agents\Extra.conf" | Should -BeTrue
    }
    It "testing again moves an existing Claude Code agent to Paperclip's CLI engine and keeps its other settings" {
      (Setup $script:Happy).Code | Should -Be 0
      (@((Get-FakeState $script:H).agents) | Where-Object { $_.name -eq 'Boss' }).adapterConfig.engine | Should -Be 'cli' # new agents get it
      # an agent made before this change: no engine in its settings
      $sf = Join-Path $script:H '.paperclip\fake-state.json'
      $s = Get-Content -Raw $sf | ConvertFrom-Json
      ($s.agents | Where-Object { $_.name -eq 'Boss' }).adapterConfig.PSObject.Properties.Remove('engine')
      [IO.File]::WriteAllText($sf, ($s | ConvertTo-Json -Depth 10))
      $r = Cust "4`n9`n"
      $r.Code | Should -Be 0
      $r.Out | Should -Match "Boss: switched to Paperclip's CLI engine"
      $boss = @((Get-FakeState $script:H).agents) | Where-Object { $_.name -eq 'Boss' }
      $boss.adapterConfig.engine | Should -Be 'cli'
      $boss.adapterConfig.cwd | Should -Not -BeNullOrEmpty
    }
    It 'testing again also removes hand-made version-numbered paths (VS Code Claude, ACP helper) so updates do not break the agent' {
      (Setup $script:Happy).Code | Should -Be 0
      $sf = Join-Path $script:H '.paperclip\fake-state.json'
      $s = Get-Content -Raw $sf | ConvertFrom-Json
      $boss = $s.agents | Where-Object { $_.name -eq 'Boss' }
      $boss.adapterConfig | Add-Member -NotePropertyName command -NotePropertyValue 'C:\Users\x\.vscode\extensions\anthropic.claude-code-2.1.325-win32-x64\resources\native-binary\claude.exe' -Force
      $boss.adapterConfig | Add-Member -NotePropertyName agentCommand -NotePropertyValue 'node C:\Users\x\node_modules\claude-agent-acp\0.31.0\dist\index.js' -Force
      [IO.File]::WriteAllText($sf, ($s | ConvertTo-Json -Depth 10))
      (Cust "4`n9`n").Code | Should -Be 0
      $cfg = (@((Get-FakeState $script:H).agents) | Where-Object { $_.name -eq 'Boss' }).adapterConfig
      $cfg.command | Should -Be 'claude'
      $cfg.engine | Should -Be 'cli'
      $cfg.PSObject.Properties.Name | Should -Not -Contain 'agentCommand'
      $cfg.cwd | Should -Not -BeNullOrEmpty
    }
    It 'removing an agent backs up the database first and needs a yes' {
      (Setup $script:Happy).Code | Should -Be 0
      (Cust "3`n1`nn`n9`n").Code | Should -Be 0
      @((Get-FakeState $script:H).agents).Count | Should -Be 2
      $r = Cust "3`n1`ny`n9`n"
      $r.Code | Should -Be 0
      @((Get-FakeState $script:H).agents).Count | Should -Be 1
      Get-StubLog -Tmp $script:Tmp | Should -Match 'db:backup'
      Test-Path "$env:CLIP_HOME\agents\Boss.conf" | Should -BeFalse
    }
    It "when Paperclip's own backup fails, QuickClip offers its own copy and then removes" {
      (Setup $script:Happy).Code | Should -Be 0
      $env:STUB_DB_BACKUP_FAIL = '1'
      $r = Cust "3`n1`ny`ny`n9`n"
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'own backup failed'
      @((Get-FakeState $script:H).agents).Count | Should -Be 1
      $b = (Get-ChildItem $env:CLIP_BACKUP_ROOT | Select-Object -Last 1).FullName
      Test-Path (Join-Path $b 'instance\config.json') | Should -BeTrue
    }
    It 'testing again reports a refusal with its reason' {
      (Setup $script:Happy).Code | Should -Be 0
      $env:STUB_WAKE_FAIL = '1'
      (Cust "4`n9`n").Out | Should -Match 'Boss: .*not logged in'
    }
    It "owner login switches to login mode and shows Paperclip's board-claim link (owner of the existing company), then connects QuickClip" {
      (Setup $script:Happy).Code | Should -Be 0
      $r = Cust "5`ny`n`n9`n"
      $r.Code | Should -Be 0
      ((Get-Content -Raw (Join-Path (Inst) 'config.json')) | ConvertFrom-Json).server.deploymentMode | Should -Be 'authenticated'
      $r.Out | Should -Match 'board-claim/FAKETOKEN\?code=FAKECODE'
      $r.Out | Should -Match 'owner of your Paperclip organisation'
      $r.Out | Should -Match 'Copy this link first'
      $r.Out | Should -Match 'open a NEW browser tab'
      $log = Get-StubLog -Tmp $script:Tmp
      $log | Should -Not -Match 'bootstrap-ceo'
      $log | Should -Match 'auth login'
    }
    It 'without a claim link from Paperclip it falls back to the invite link' {
      (Setup $script:Happy).Code | Should -Be 0
      $env:STUB_NO_CLAIM = '1'
      $r = Cust "5`ny`n`n9`n"
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'invite/FAKETOKEN'
      Get-StubLog -Tmp $script:Tmp | Should -Match 'auth bootstrap-ceo --force'
    }
    It 'when the new account cannot see the company, the claim link is shown as one more step' {
      (Setup $script:Happy).Code | Should -Be 0
      $env:STUB_NOT_OWNER = '1'
      $r = Cust "5`ny`n`n`n9`n"
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'not the owner of your company yet'
      $r.Out | Should -Match 'open this link:\s+http://\S+/board-claim/FAKETOKEN\?code=FAKECODE'
      $r.Out | Should -Match 'still cannot see the company'
    }
    It 'an account that already owns the company gets no extra claim step' {
      (Setup $script:Happy).Code | Should -Be 0
      $r = Cust "5`ny`n`n9`n"
      $r.Code | Should -Be 0
      $r.Out | Should -Not -Match 'not the owner of your company yet'
    }
    It 'Render hosting prints the account steps and Paperclip settings, and keeps the secrets off the screen' {
      (Setup $script:Happy).Code | Should -Be 0
      $r = Cust "6`n`n9`n"
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'https://render\.com'
      $r.Out | Should -Match 'ghcr\.io/paperclipai/paperclip:latest'
      $r.Out | Should -Match 'mount path /paperclip'
      $r.Out | Should -Match 'Claim this instance'
      $body = Get-Content -Raw (Join-Path $env:CLIP_HOME 'render-paperclip.env.txt')
      $body | Should -Match '(?m)^BETTER_AUTH_SECRET=[0-9a-f]{64}\s*$'
      $secret = [regex]::Match($body, 'BETTER_AUTH_SECRET=([0-9a-f]{64})').Groups[1].Value
      $r.Out.Contains($secret) | Should -BeFalse
    }
    It 'with Paperclip in login mode it asks for the one-time approval and carries on' {
      (Setup $script:Happy).Code | Should -Be 0
      $cfg = Join-Path (Inst) 'config.json'
      [IO.File]::WriteAllText($cfg, ([IO.File]::ReadAllText($cfg) -replace '"deploymentMode"\s*:\s*"[^"]*"', '"deploymentMode": "authenticated"'))
      $r = Cust "1`n9`n"
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'login mode, so QuickClip needs a one-time approval'
      $r.Out | Should -Match 'Boss'
      Get-StubLog -Tmp $script:Tmp | Should -Match 'auth login'
    }
    It "Tailscale finds this computer's name, allows it, saves the setting, restarts and prints the one link" {
      (Setup $script:Happy).Code | Should -Be 0
      $cfg = Join-Path (Inst) 'config.json'
      [IO.File]::WriteAllText($cfg, ([IO.File]::ReadAllText($cfg) -replace '"deploymentMode"\s*:\s*"[^"]*"', '"deploymentMode": "authenticated"'))
      $sf = Join-Path $script:H '.paperclip\fake-state.json'
      $s = Get-Content -Raw $sf | ConvertFrom-Json; $s | Add-Member -NotePropertyName loggedIn -NotePropertyValue $true -Force
      [IO.File]::WriteAllText($sf, ($s | ConvertTo-Json -Depth 10))
      $r = Cust "7`ny`n9`n"
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'This computer on Tailscale: my-pc\.tail1234\.ts\.net'
      $r.Out | Should -Match "http://my-pc\.tail1234\.ts\.net:$($env:CLIP_PORT)"
      $r.Out | Should -Not -Match 'PAPERCLIP_BIND'
      $log = Get-StubLog -Tmp $script:Tmp
      $log | Should -Match 'run bind=tailnet hosts=my-pc\.tail1234\.ts\.net,my-pc'
      $log | Should -Not -Match 'allowed-hostname'
      (Get-Content -Raw (Join-Path $env:CLIP_HOME 'quickclip.conf')) | Should -Match '(?m)^BIND=tailnet'
    }
    It 'Tailscale without login mode sets up the login first; declining that changes nothing' {
      (Setup $script:Happy).Code | Should -Be 0
      $r = Cust "7`nn`n9`n"
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'Login was not turned on'
      Get-StubLog -Tmp $script:Tmp | Should -Not -Match 'run bind='
    }
    It 'Oracle Cloud prints the free-server steps and keeps the secrets off the screen' {
      (Setup $script:Happy).Code | Should -Be 0
      $r = Cust "8`n`n9`n"
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'https://www\.oracle\.com/cloud/free/'
      $r.Out | Should -Match 'VM\.Standard\.A1\.Flex'
      $r.Out | Should -Match 'ghcr\.io/paperclipai/paperclip:latest'
      $r.Out | Should -Match 'Claim this instance'
      $body = Get-Content -Raw (Join-Path $env:CLIP_HOME 'oracle-paperclip.env.txt')
      $secret = [regex]::Match($body, 'BETTER_AUTH_SECRET=([0-9a-f]{64})').Groups[1].Value
      $secret | Should -Not -BeNullOrEmpty
      $r.Out.Contains($secret) | Should -BeFalse
    }
    It 'turning the login off goes back to the local mode, clears the Tailscale settings and backs up first; no changes nothing' {
      (Setup $script:Happy).Code | Should -Be 0
      $cfg = Join-Path (Inst) 'config.json'
      [IO.File]::WriteAllText($cfg, ([IO.File]::ReadAllText($cfg) -replace '"deploymentMode"\s*:\s*"[^"]*"', '"deploymentMode": "authenticated"'))
      $sf = Join-Path $script:H '.paperclip\fake-state.json'
      $s = Get-Content -Raw $sf | ConvertFrom-Json; $s | Add-Member -NotePropertyName loggedIn -NotePropertyValue $true -Force
      [IO.File]::WriteAllText($sf, ($s | ConvertTo-Json -Depth 10))
      Add-Content -Path (Join-Path $env:CLIP_HOME 'quickclip.conf') -Value "BIND=tailnet`nHOSTS=my-pc.tail1234.ts.net,my-pc"
      $no = Cust "5`n2`nn`n9`n"
      $no.Out | Should -Match 'Owner login: show the link again, or turn the login off'
      $no.Out | Should -Match 'Nothing was changed'
      ((Get-Content -Raw $cfg) | ConvertFrom-Json).server.deploymentMode | Should -Be 'authenticated'
      $r = Cust "5`n2`ny`n9`n"
      $r.Code | Should -Be 0
      ((Get-Content -Raw $cfg) | ConvertFrom-Json).server.deploymentMode | Should -Be 'local_trusted'
      $conf = Get-Content -Raw (Join-Path $env:CLIP_HOME 'quickclip.conf')
      $conf | Should -Match '(?m)^BIND=\s*$'
      $conf | Should -Match '(?m)^HOSTS=\s*$'
      $r.Out | Should -Match 'The login is off'
      @(Get-ChildItem $env:CLIP_BACKUP_ROOT).Count | Should -BeGreaterThan 0
    }
    It 'a 403 "no access to this company" from a saved sign-in in local mode is cleared and the add goes through' {
      (Setup $script:Happy).Code | Should -Be 0
      $saved = Join-Path $script:H '.paperclip\auth.json'; $url = "http://localhost:$($env:CLIP_PORT)"
      Set-Content -Path $saved -NoNewline -Value ('{"version":1,"credentials":{"' + $url + '":{"apiBase":"' + $url + '","token":"pcp_old_login"}}}')
      $env:STUB_SAVED_USER_NO_ACCESS = '1'
      $r = Cust "1`n2`n11`nExtra`n`nnode x.js`n9`n"
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'old saved sign-in .* was set aside'
      $r.Out | Should -Match 'Extra: woke OK'
      (Get-Content -Raw $saved) | Should -Not -Match 'pcp_old_login'
      Test-Path "$saved.quickclip-old" | Should -BeTrue
    }
    It 'declining the owner login changes nothing' {
      (Setup $script:Happy).Code | Should -Be 0
      $r = Cust "5`nn`n9`n"
      ((Get-Content -Raw (Join-Path (Inst) 'config.json')) | ConvertFrom-Json).server.deploymentMode | Should -Be 'local_trusted'
      Get-StubLog -Tmp $script:Tmp | Should -Not -Match 'bootstrap-ceo'
      $r.Out | Should -Match 'Nothing was changed'
    }
    It 'with no company set up it says so and exits 1' {
      $r = Cust ''
      $r.Code | Should -Be 1
      $r.Out | Should -Match 'run the setup first'
    }
  }

  Context 'Add agent' {
    BeforeEach { function script:AddAgent { param([string[]]$A, [string]$Ans = '') Invoke-Wizard -ScriptName 'clip-add-agent.ps1' -Answers $Ans -ExtraArgs $A } }
    It 'adds an agent from flags without asking anything' {
      (Setup $script:Happy).Code | Should -Be 0
      $r = AddAgent @('-Type', 'process', '-Name', 'Extra', '-Command', '"node x.js"', '-Role', 'qa')
      $r.Code | Should -Be 0
      $agents = @((Get-FakeState $script:H).agents)
      $agents.Count | Should -Be 3
      ($agents | Where-Object { $_.name -eq 'Extra' }).role | Should -Be 'qa'
      $r.Out | Should -Match 'Extra: woke OK'
      $r.Out | Should -Not -Match 'What kind of agent'
    }
    It 'refuses a role Paperclip does not accept, up front, with the list' {
      (Setup $script:Happy).Code | Should -Be 0
      $r = AddAgent @('-Type', 'process', '-Name', 'Extra', '-Command', '"node x.js"', '-Role', 'helper')
      $r.Code | Should -Be 1
      $r.Out | Should -Match 'Role must be one of: ceo, cto, cmo, cfo, security, engineer, designer, pm, qa, devops, researcher, general'
      @((Get-FakeState $script:H).agents).Count | Should -Be 2
    }
    It 'asks only for what is missing' {
      (Setup $script:Happy).Code | Should -Be 0
      $r = AddAgent @('-Type', 'process', '-Name', 'Extra') "node x.js`n"
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'Command to run'
      $r.Out | Should -Not -Match 'Name this agent'
    }
    It 'an unknown type lists the valid ones and creates nothing' {
      (Setup $script:Happy).Code | Should -Be 0
      $r = AddAgent @('-Type', 'nope', '-Name', 'X')
      $r.Code | Should -Be 1
      $r.Out | Should -Match 'Unknown agent type "nope"'
      $r.Out | Should -Match 'claude, codex, gemini'
      @((Get-FakeState $script:H).agents).Count | Should -Be 2
    }
    It 'a name that is already used is refused, not asked again' {
      (Setup $script:Happy).Code | Should -Be 0
      $r = AddAgent @('-Type', 'process', '-Name', 'Boss', '-Command', '"node x.js"')
      $r.Code | Should -Be 1
      $r.Out | Should -Match 'already have an agent'
      @((Get-FakeState $script:H).agents).Count | Should -Be 2
    }
    It 'a command with a shell character is refused and nothing is created' {
      (Setup $script:Happy).Code | Should -Be 0
      $r = AddAgent @('-Type', 'process', '-Name', 'Extra', '-Command', '"node a.js & calc"')
      $r.Code | Should -Be 1
      $r.Out | Should -Match 'not allowed'
      @((Get-FakeState $script:H).agents).Count | Should -Be 2
    }
    It 'with no company set up it says so and exits 1' {
      $r = AddAgent @('-Type', 'process', '-Name', 'X', '-Command', '"node x.js"')
      $r.Code | Should -Be 1
      $r.Out | Should -Match 'run the setup first'
    }
  }

  Context 'Terminal' {
    It 'status, agents, pause/resume (one or all), wake, stop, start and restart' {
      (Setup $script:Happy).Code | Should -Be 0
      $r = Invoke-Wizard -ScriptName 'clip-terminal.ps1' -Answers "start`nstatus`nagents`npause boss`nagents`nresume all`nwake Boss`nstop`nstatus`nstart`nrestart`nexit`n"
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'Paperclip is running: http://localhost:\d+'
      $r.Out | Should -Match 'Boss: paused'
      $r.Out | Should -Match 'Boss \(claude_local, paused\)'
      $r.Out | Should -Match 'Boss: resumed'
      $r.Out | Should -Match 'Boss: woke OK'
      $r.Out | Should -Match 'Paperclip stopped'
      $r.Out | Should -Match 'Paperclip is not running'
      $log = Get-StubLog -Tmp $script:Tmp
      $log | Should -Match 'agent pause '
      $log | Should -Match 'agent resume '
    }
    It 'explains an unknown command and an unknown agent, and ends when input ends' {
      (Setup $script:Happy).Code | Should -Be 0
      $r = Invoke-Wizard -ScriptName 'clip-terminal.ps1' -Answers "start`nhelp`ndance`npause nobody`n"
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'pause <name\|all>'
      $r.Out | Should -Match 'Unknown command: dance'
      $r.Out | Should -Match 'No agent called nobody'
    }
  }

  Context 'Uninstall' {
    It 'stopping Paperclip and its service keeps all the data' {
      (Setup $script:Happy).Code | Should -Be 0
      $r = Uninst "2`n"
      $r.Code | Should -Be 0
      Get-StubLog -Tmp $script:Tmp | Should -Match 'service uninstall'
      Test-Path (Join-Path (Inst) 'config.json') | Should -BeTrue
      $r.Out | Should -Match 'kept'
    }
    It 'answering no to remove everything deletes nothing' {
      (Setup $script:Happy).Code | Should -Be 0
      $r = Uninst "1`nn`n"
      $r.Code | Should -Be 0
      $r.Out | Should -Match 'Nothing was changed'
      Test-Path (Inst) | Should -BeTrue
    }
    It 'removing everything backs up first, deletes the instance and QuickClip files, and says what it removed' {
      (Setup $script:Happy).Code | Should -Be 0
      $r = Uninst "1`ny`n"
      $r.Code | Should -Be 0
      Test-Path (Inst) | Should -BeFalse
      $b = (Get-ChildItem $env:CLIP_BACKUP_ROOT | Select-Object -Last 1).FullName
      Test-Path (Join-Path $b 'instance\secrets\master.key') | Should -BeTrue
      Test-Path "$env:CLIP_HOME\agents\Boss.conf" | Should -BeFalse
      $r.Out | Should -Match 'Removed'
      $r.Out | Should -Match 'backup'
    }
    It 'setup adds Start-menu and Desktop shortcuts with the icons; removing everything removes them' {
      # Happy, then: start at sign-in yes, Start menu yes, Desktop yes
      (Setup ($script:Happy + "y`ny`ny`n")).Code | Should -Be 0
      $menu = $env:CLIP_SHORTCUT_DIR; $desk = $env:CLIP_DESKTOP_DIR
      @(Get-ChildItem $menu -Filter '*.lnk').Count | Should -Be 6
      Test-Path (Join-Path $desk 'QuickClip Setup.lnk') | Should -BeTrue
      $sh = New-Object -ComObject WScript.Shell
      $lnk = $sh.CreateShortcut((Join-Path $menu 'Paperclip Terminal.lnk'))
      $lnk.TargetPath | Should -Match 'Paperclip Terminal\.bat$'
      $lnk.IconLocation | Should -Match 'icons\\terminal\.ico,0$'
      $r = Uninst "1`ny`n"
      $r.Code | Should -Be 0
      Test-Path $menu | Should -BeFalse
      Test-Path (Join-Path $desk 'QuickClip Setup.lnk') | Should -BeFalse
      $r.Out | Should -Match 'Removed the QuickClip shortcuts'
    }
    It 'removing everything also removes the automatic start entry' {
      (Setup ($script:Happy + "y`n")).Code | Should -Be 0
      $f = Join-Path $env:CLIP_AUTOSTART_DIR 'QuickClip Paperclip.cmd'
      Test-Path $f | Should -BeTrue
      $r = Uninst "1`ny`n"
      $r.Code | Should -Be 0
      Test-Path $f | Should -BeFalse
      $r.Out | Should -Match 'automatic start'
    }
    It 'cancel changes nothing, and with nothing installed it says so' {
      (Setup $script:Happy).Code | Should -Be 0
      $r = Uninst "3`n"
      $r.Code | Should -Be 0
      Test-Path (Inst) | Should -BeTrue
      Get-StubLog -Tmp $script:Tmp | Should -Not -Match 'service uninstall'
      Stop-PcServer | Out-Null
      Remove-Item -Recurse -Force (Join-Path $script:H '.paperclip')
      (Uninst "2`n").Out | Should -Match 'Nothing to remove'
    }
  }
}
