# Customise: add, remove and re-test agents of a company that is already set up.
# Paperclip must be running, ours to talk to, and signed in. -> boolean
function Confirm-PcReady {
  if (-not (Test-ServerUp)) {
    Write-Say 'Starting Paperclip...'
    if (-not (Start-PcServer)) { Write-Say 'Paperclip did not start. Try: npx paperclipai run'; return $false }
  }
  if (-not (Test-IsPaperclip)) { Write-Host "Something else is using port $(Get-ClipPort), not Paperclip. Nothing was changed."; return $false }
  if (-not (Confirm-PcSignedIn)) { Write-Say 'QuickClip could not sign in to Paperclip. If it is in login mode, approve QuickClip in your browser (run: npx paperclipai auth login), then run this again. Nothing was changed.'; return $false }
  return $true
}
function Find-Company {
  $id = Get-ConfFrom (Get-MainConfPath) 'COMPANY_ID'
  if ($id) { return [pscustomobject]@{ Id = $id; Name = (Get-ConfFrom (Get-MainConfPath) 'COMPANY') } }
  $r = Invoke-PcJson -Arguments @('company', 'list', '--json') -TimeoutSec 60
  $list = @($r.Data | Where-Object { $_ -and $_.id })
  if ($list.Count -eq 0) { return $null }
  $c = $list[0]
  if ($list.Count -gt 1) { $c = $list[(Read-Menu (Get-Text 'Which company?') @($list | ForEach-Object { if ($_.name) { [string]$_.name } else { [string]$_.id } })) - 1] }
  return [pscustomobject]@{ Id = [string]$c.id; Name = [string]$c.name }
}

# Optional: login for Paperclip with an owner account (the person types their own email and password in the browser).
function Invoke-AccountFlow {
  $log = Get-ServerLogPath
  $claimUrl = ''
  if ((Get-DeploymentMode) -eq 'authenticated') {
    Write-Say 'Paperclip is already in login mode. To show your owner link, Paperclip restarts for a moment.'
    if (-not (Read-YesNo (Get-Text 'Restart Paperclip now?') 'y')) { Write-Say 'Nothing was changed.'; return }
    if (-not (Stop-PcServer)) { Write-Say 'Paperclip did not stop, so nothing was changed. Stop it yourself, then try again.'; return }
    if (-not (Start-PcServer -Log $log)) { Write-Say 'Paperclip did not start. Start it with: npx paperclipai run'; return }
    $claimUrl = Read-BoardClaimUrl -Log $log
  } else {
    Write-Say 'This turns on login for Paperclip. Paperclip restarts for a moment and QuickClip backs up its data first. Then you create the owner account yourself, with your own email and a password. From then on QuickClip also needs a one-time approval in your browser.'
    if (-not (Read-YesNo (Get-Text 'Switch Paperclip to login mode?') 'n')) { Write-Say 'Nothing was changed.'; return }
    if (-not (Stop-PcServer)) { Write-Say 'Paperclip did not stop, so nothing was changed. Stop it yourself, then try again.'; return }
    $backup = Backup-Instance
    Write-Host "$(Get-Text 'A backup copy was saved to') $backup"
    $ok = $false; try { $ok = [bool](Set-DeploymentMode 'authenticated') } catch { }
    if (-not $ok) { Restore-Instance $backup | Out-Null; Write-Say 'Could not change the setting, so nothing was changed.'; Start-PcServer | Out-Null; return }
    if (-not (Start-PcServer -Log $log)) {
      Stop-PcServer | Out-Null; Restore-Instance $backup | Out-Null
      Write-Say 'Paperclip did not start in login mode, so the old settings were put back. Start it with: npx paperclipai run'
      Start-PcServer | Out-Null; return
    }
    $claimUrl = Read-BoardClaimUrl -Log $log
  }
  if ($claimUrl) {
    # The claim link is Paperclip's own way to hand an existing company to a new owner: after you sign in, "Claim" makes your
    # account the instance admin and an active owner of every existing company.
    Write-Host ''
    Write-Host "$(Get-Text 'Copy this link first (select it and copy it)'):"
    Write-Host "  $claimUrl"
    Write-Host ''
    Write-Host (Get-Text 'Then:')
    Write-Host "  1. $(Get-Text 'Open Paperclip in your browser') ($(Get-ClipBaseUrl)) $(Get-Text 'and create your account with your own email and a password.')"
    Write-Host "  2. $(Get-Text 'After the account is created, open a NEW browser tab and paste the link you copied.')"
    Write-Host "  3. $(Get-Text 'Press Claim (accept the invitation). That makes your account the owner of your Paperclip organisation.')"
    Write-Host (Get-Text 'The link works once. QuickClip never sees your password.')
    Write-Host ''
  } else {
    Write-Say 'Paperclip did not offer an owner-claim link (an owner may already exist). QuickClip makes an invite link instead.'
    $inv = New-OwnerInvite -Hours 24
    if (-not $inv.Ok) { Write-Say 'Could not get an owner invite link from Paperclip:'; Write-Host (Get-Last $inv.Out 3); return }
    Write-Host ''
    Write-Host "$(Get-Text 'Copy this link first (select it and copy it)'):"
    Write-Host "  $($inv.Url)"
    Write-Host ''
    Write-Host (Get-Text 'Then:')
    Write-Host "  1. $(Get-Text 'Open Paperclip in your browser') ($(Get-ClipBaseUrl)) $(Get-Text 'and create your account with your own email and a password.')"
    Write-Host "  2. $(Get-Text 'After the account is created, open a NEW browser tab and paste the link you copied.')"
    Write-Host "  3. $(Get-Text 'Accept the invitation there.')"
    Write-Host (Get-Text 'The link works once and expires in 24 hours.')
    Write-Say 'If Paperclip then says "No organization access", the account is not yet an owner of your company. Run this item again after restarting Paperclip, or add the account as a member in Paperclip.'
    Write-Host ''
  }
  Read-Text (Get-Text 'Press Enter after you have created the account') '' | Out-Null
  if (Test-PcSignedIn) { Write-Say 'QuickClip is already connected to your login.' }
  else {
    Write-Say 'Now QuickClip asks Paperclip to approve it. Follow the link it prints:'
    if ((Invoke-PcAuthLogin) -and (Test-PcSignedIn)) { Write-Say 'Done. QuickClip is connected to your login.' }
    else { Write-Say 'QuickClip is not connected to your login yet. Run: npx paperclipai auth login   (then this tool works again)' }
  }
  Write-Host "$(Get-Text 'Sign in at') $(Get-ClipBaseUrl)"
}

# Optional: guided steps to host Paperclip on Render. QuickClip never touches the person's Render account, password or API key:
# it prints what to click, and writes the two secrets Paperclip needs to a private file (not to the screen).
# Settings come from Paperclip's Docker docs (image, port 3100, data folder /paperclip, secrets, claim in the browser).
# Render's own screens and prices were not checked here, so the steps say to follow Render's pages where they differ.
function New-HexSecret { $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); return (($b | ForEach-Object { $_.ToString('x2') }) -join '') }
function Invoke-RenderFlow {
  Write-Say 'This guides you through running Paperclip on Render, so it is online all the time. It costs money: Render needs a paid service with a disk, because Paperclip keeps its data in one folder that must survive restarts. Check the price on https://render.com/pricing before you start. QuickClip does not touch your Render account.'
  Write-Host ''
  Write-Host (Get-Text 'Step 1: create your Render account (skip this if you have one)')
  Write-Host "  1. Open https://render.com and choose Get Started (or Sign Up).`n  2. Sign up with GitHub, Google, GitLab or your email, and confirm your email if Render asks.`n  3. Add a payment method in Account Settings > Billing, because a disk needs a paid service.`n  (These are the usual steps. If Render's pages look different, follow Render's.)"
  Read-Text (Get-Text 'Press Enter when your Render account is ready') '' | Out-Null
  $f = Join-Path (Split-Path (Get-MainConfPath)) 'render-paperclip.env.txt'
  New-Item -ItemType Directory -Force (Split-Path $f) | Out-Null
  [IO.File]::WriteAllText($f, "BETTER_AUTH_SECRET=$(New-HexSecret)`nPAPERCLIP_TOOL_ACTION_SIGNING_SECRET=$(New-HexSecret)`n")
  Write-Host ''
  Write-Host (Get-Text 'Step 2: create the service')
  Write-Host "  In the Render dashboard choose New > Web Service, then deploy an existing image (a Docker image from a registry).`n  Image:               ghcr.io/paperclipai/paperclip:latest`n  Instance type:       a paid one (Free cannot keep a disk). The image is large; if it will not start, pick a bigger size.`n  Environment variables (add all of these):`n    BETTER_AUTH_SECRET                     copy from $f`n    PAPERCLIP_TOOL_ACTION_SIGNING_SECRET   copy from $f`n    PAPERCLIP_PUBLIC_URL                   https://<your service name>.onrender.com`n    PORT                                   3100`n  Disk:                add a disk, mount path /paperclip, size 10 GB or more`n  Health check path:   /api/health`n  Keep $f private and keep the same values every time you redeploy. Do not share or commit it."
  Write-Host ''
  Write-Host (Get-Text 'Step 3: claim it')
  Write-Host '  When Render shows the service as live, open its address, choose Sign in / Create account, then Create one, then Claim this instance. The first person to claim it becomes the admin, so do this before you share the address. Paperclip then asks for an organisation, a first agent and a model connection.'
  Write-Say "Not checked by QuickClip: the exact Render screen names, the right instance size, and the price. QuickClip's own tools (setup, add agent, customise) still work only with the Paperclip on this computer."
}

function Invoke-CustomizeFlow {
  if (-not (Confirm-PcReady)) { return 1 }
  $co = Find-Company
  if (-not $co) { Write-Say 'No Paperclip company was found. Run the setup first.'; return 1 }
  $title = $co.Name; if (-not $title) { $title = $co.Id }
  Write-Host "$(Get-Text 'Company'): $title"
  for ($round = 0; $round -lt 50; $round++) {
    $c = Read-Menu (Get-Text 'What do you want to do?') @((Get-Text 'List the agents'), (Get-Text 'Add an agent'), (Get-Text 'Remove an agent'), (Get-Text 'Test the agents again'), (Get-Text 'Create an owner login (email and password)'), (Get-Text 'Host Paperclip on Render (guided, costs money)'), (Get-Text 'Quit'))
    $agents = @(Get-PcAgents -CompanyId $co.Id)
    if ($c -eq 7) { return 0 }
    if ($c -eq 6) { Invoke-RenderFlow; continue }
    if ($c -eq 5) { Invoke-AccountFlow; continue }
    if ($c -eq 1) {
      if ($agents.Count -eq 0) { Write-Say 'There are no agents yet.' }
      foreach ($a in $agents) { $st = '?'; if ($a.status) { $st = [string]$a.status }; Write-Host "  $($a.name) ($($a.adapterType), $st)" }
    } elseif ($c -eq 2) {
      $ag = Read-Agent -Taken @($agents | ForEach-Object { ([string]$_.name).ToLower() }) -AllowCancel
      if (-not $ag -or $ag -is [string]) { continue }
      if ($ag.Adapter.Kind -eq 'local') { New-Item -ItemType Directory -Force $ag.Config.cwd | Out-Null }
      $r = New-PcAgent -CompanyId $co.Id -Name $ag.Name -Role $ag.Role -AdapterType $ag.Adapter.Type -AdapterConfig $ag.Config -Reason "$($ag.Role) (added by QuickClip)" -Title $ag.Title
      if (-not $r.Ok) { Write-Say 'Could not create the agent:'; Write-Host (Get-Last $r.Out 4); continue }
      Save-AgentConf $ag $r.Id $co.Id 'customize'
      Show-Proof -CompanyId $co.Id -Created @([pscustomobject]@{ Ag = $ag; Id = $r.Id; Pending = $r.Pending }) | Out-Null
    } elseif ($c -eq 3) {
      if ($agents.Count -eq 0) { Write-Say 'There are no agents to remove.'; continue }
      $i = Read-Menu (Get-Text 'Which agent?') (@($agents | ForEach-Object { [string]$_.name }) + @((Get-Text 'Cancel')))
      if ($i -gt $agents.Count) { continue }
      $a = $agents[$i - 1]
      if (-not (Read-YesNo "$(Get-Text 'Remove') $($a.name)? $(Get-Text 'This cannot be undone.')" 'n')) { Write-Say 'Nothing was removed.'; continue }
      $bk = Invoke-Pc -Arguments @('db:backup') -TimeoutSec 120
      if ($bk.ExitCode -ne 0) {
        # Seen on a real Paperclip (2026.1117.0): db:backup can fail with ECONNREFUSED on the database port.
        Write-Host "$(Get-Text "Paperclip's own backup failed"): $(Get-Last ([string]$bk.Output) 1)"
        if (-not (Read-YesNo (Get-Text 'Make a QuickClip copy of the data instead? Paperclip stops for a moment.') 'y')) { Write-Say 'Nothing was removed.'; continue }
        if (-not (Stop-PcServer)) { Write-Say 'Paperclip did not stop, so nothing was removed.'; continue }
        Write-Host "$(Get-Text 'A backup copy was saved to') $(Backup-Instance)"
        if (-not (Confirm-PcReady)) { return 1 }
      }
      if (Remove-PcAgent -Id ([string]$a.id)) { Remove-Item -LiteralPath (Get-AgentConfPath ([string]$a.name)) -Force -ErrorAction SilentlyContinue; Write-Host "$(Get-Text 'Removed'): $($a.name)" }
      else { Write-Say 'Paperclip refused to remove it (an agent with cost history is kept). You can terminate it from Paperclip instead.' }
    } elseif ($c -eq 4) {
      if ($agents.Count -eq 0) { Write-Say 'There are no agents to test.'; continue }
      Show-Proof -CompanyId $co.Id -Created @($agents | ForEach-Object { [pscustomobject]@{ Ag = [pscustomobject]@{ Name = [string]$_.name; Type = [string]$_.adapterType }; Id = [string]$_.id; Pending = ([string]$_.status -match 'pending') } }) | Out-Null
    }
  }
  return 0
}
