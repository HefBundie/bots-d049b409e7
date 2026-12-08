# MenthorQ levels for MT5. Safe under Smart App Control:
# run as  irm https://.../install.ps1 | iex
# Does not save a .ps1 to disk. Scheduled tasks run powershell.exe
# with an inline -EncodedCommand that downloads the three files.

& {
  $ErrorActionPreference = 'Stop'
  $BaseUrl = 'https://hefbundie.github.io/bots-d049b409e7/m-507ea16bc6d377c1ab2d1339a35beaa3'.TrimEnd('/')
  $TaskName = 'MenthorQ-Levels-Sync'
  $TaskLogon = 'MenthorQ-Levels-Sync-Logon'
  $who = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
  $psExe = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'

  $SyncScript = @"
`$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
`$base = '$BaseUrl'
`$names = @('MQ_XAUUSD.txt','MQ_USTEC.txt','MQ_BTC.txt')
`$gcNames = @('MQ_GC.txt')
`$gcDir = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'KrisLevelBot'
`$app = Join-Path `$env:LOCALAPPDATA 'MenthorQ'
`$log = Join-Path `$app 'mq_sync.log'
function Write-MqLog([string]`$m) {
  try {
    if (-not (Test-Path `$app)) { New-Item -ItemType Directory -Path `$app -Force | Out-Null }
    `$line = '{0}  {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), `$m
    Add-Content -Path `$log -Value `$line -Encoding UTF8
  } catch {}
}
`$dirs = New-Object System.Collections.Generic.List[string]
if (`$env:MQ_MT5_FILES) {
  foreach (`$d in (`$env:MQ_MT5_FILES -split ';')) { `$t = `$d.Trim(); if (`$t) { `$dirs.Add(`$t) } }
}
`$cfg = Join-Path `$app 'mq_sync_paths.txt'
if (Test-Path `$cfg) {
  foreach (`$line in Get-Content `$cfg) {
    `$t = `$line.Trim()
    if (`$t -and -not `$t.StartsWith('#')) { `$dirs.Add(`$t) }
  }
}
`$root = Join-Path `$env:APPDATA 'MetaQuotes\Terminal'
if (Test-Path `$root) {
  Get-ChildItem -Path `$root -Directory -ErrorAction SilentlyContinue | ForEach-Object {
    `$mql = Join-Path `$_.FullName 'MQL5'
    if (Test-Path `$mql) { `$dirs.Add((Join-Path `$mql 'Files')) }
  }
}
`$uniq = @()
foreach (`$d in `$dirs) { if (`$d -and (`$uniq -notcontains `$d)) { `$uniq += `$d } }
if (`$uniq.Count -eq 0) {
  `$fallback = Join-Path `$app 'Files'
  `$uniq = @(`$fallback)
  Write-MqLog "No MT5 MQL5\Files folder found. Saving to `$fallback"
}
foreach (`$d in `$uniq) {
  if (-not (Test-Path `$d)) { New-Item -ItemType Directory -Path `$d -Force | Out-Null }
  foreach (`$n in `$names) {
    `$tmp = Join-Path `$d (`$n + '.tmp')
    `$out = Join-Path `$d `$n
    Invoke-WebRequest -Uri (`$base + '/' + `$n) -OutFile `$tmp -UseBasicParsing -TimeoutSec 60
    if (-not (Test-Path -LiteralPath `$tmp) -or ((Get-Item -LiteralPath `$tmp).Length -lt 10)) {
      throw "Downloaded `$n is empty"
    }
    Move-Item -LiteralPath `$tmp -Destination `$out -Force
  }
  Write-MqLog "Updated `$d"
}
# ATAS Level Bot: GC levels (futures prices) go to Documents\KrisLevelBot only
if (-not (Test-Path `$gcDir)) { New-Item -ItemType Directory -Path `$gcDir -Force | Out-Null }
foreach (`$n in `$gcNames) {
  `$tmp = Join-Path `$gcDir (`$n + '.tmp')
  `$out = Join-Path `$gcDir `$n
  Invoke-WebRequest -Uri (`$base + '/' + `$n) -OutFile `$tmp -UseBasicParsing -TimeoutSec 60
  if (-not (Test-Path -LiteralPath `$tmp) -or ((Get-Item -LiteralPath `$tmp).Length -lt 10)) { throw "Downloaded `$n is empty" }
  Move-Item -LiteralPath `$tmp -Destination `$out -Force
}
Write-MqLog "Updated GC levels in `$gcDir"
"@

  function Remove-MqTask([string]$name) {
    try { Unregister-ScheduledTask -TaskName $name -Confirm:$false -ErrorAction SilentlyContinue } catch {}
    # PS 5.1 turns schtasks stderr (task does not exist yet) into a terminating error under 'Stop': that aborted every install before. Ignore it.
    try { $ErrorActionPreference = 'Continue'; & schtasks.exe /Delete /TN $name /F 2>&1 | Out-Null } catch {}
  }

  function Register-MqTaskXml([string]$name, [string]$triggerXml, [string]$arg) {
    $dir = Join-Path $env:TEMP 'MenthorQ'
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
    $safe = ($name -replace '[^A-Za-z0-9._-]', '_')
    $path = Join-Path $dir ($safe + '.xml')
    $start = (Get-Date).AddMinutes(5).ToString('s')
    $xml = @"
<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo>
    <Description>MenthorQ MT5 level files, every 5 minutes</Description>
  </RegistrationInfo>
  <Triggers>
    $triggerXml
  </Triggers>
  <Principals>
    <Principal id="Author">
      <UserId>$who</UserId>
      <LogonType>InteractiveToken</LogonType>
      <RunLevel>LeastPrivilege</RunLevel>
    </Principal>
  </Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <StartWhenAvailable>true</StartWhenAvailable>
    <Hidden>true</Hidden>
    <RunOnlyIfNetworkAvailable>false</RunOnlyIfNetworkAvailable>
    <IdleSettings>
      <StopOnIdleEnd>false</StopOnIdleEnd>
      <RestartOnIdle>false</RestartOnIdle>
    </IdleSettings>
    <AllowStartOnDemand>true</AllowStartOnDemand>
    <Enabled>true</Enabled>
    <ExecutionTimeLimit>PT3M</ExecutionTimeLimit>
    <Priority>7</Priority>
  </Settings>
  <Actions Context="Author">
    <Exec>
      <Command>$psExe</Command>
      <Arguments>$arg</Arguments>
    </Exec>
  </Actions>
</Task>
"@
    $xml = $xml.Replace('START_BOUNDARY', $start)
    [System.IO.File]::WriteAllText($path, $xml, [System.Text.Encoding]::Unicode)
    $out = & schtasks.exe /Create /TN $name /XML $path /F 2>&1
    Remove-Item -LiteralPath $path -Force -ErrorAction SilentlyContinue
    if ($LASTEXITCODE -ne 0) { throw "schtasks /XML failed for $name : $out" }
  }

  Write-Host ""
  Write-Host "MenthorQ-levels voor je eigen MT5"
  Write-Host ""

  try {
    Invoke-Expression $SyncScript
    Write-Host "Bestanden zijn zojuist gezet."
  } catch {
    Write-Host "Eerste sync lukte niet: $_"
    throw
  }

  $enc = [Convert]::ToBase64String([System.Text.Encoding]::Unicode.GetBytes($SyncScript))
  $arg = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -EncodedCommand $enc"

  Remove-MqTask $TaskName
  Remove-MqTask $TaskLogon

  $registered = $false
  if (Get-Command Register-ScheduledTask -ErrorAction SilentlyContinue) {
    try {
      $action = New-ScheduledTaskAction -Execute $psExe -Argument $arg
      $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 3) -MultipleInstances IgnoreNew
      try { $settings.Hidden = $true } catch {}
      $principal = New-ScheduledTaskPrincipal -UserId $who -LogonType Interactive -RunLevel Limited
      $rep = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(5) -RepetitionInterval (New-TimeSpan -Minutes 5) -RepetitionDuration (New-TimeSpan -Days 3650)
      $logon = New-ScheduledTaskTrigger -AtLogOn -User $who
      Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $rep -Settings $settings -Principal $principal -Force | Out-Null
      Register-ScheduledTask -TaskName $TaskLogon -Action $action -Trigger $logon -Settings $settings -Principal $principal -Force | Out-Null
      $registered = $true
    } catch {
      Write-Host "Standaardtaak lukte niet, ik probeer een andere manier..."
    }
  }

  if (-not $registered) {
    $repXml = '<TimeTrigger><Repetition><Interval>PT5M</Interval><Duration>P3650D</Duration><StopAtDurationEnd>false</StopAtDurationEnd></Repetition><StartBoundary>START_BOUNDARY</StartBoundary><Enabled>true</Enabled></TimeTrigger>'
    $logonXml = "<LogonTrigger><Enabled>true</Enabled><UserId>$who</UserId></LogonTrigger>"
    Register-MqTaskXml $TaskName $repXml $arg
    Register-MqTaskXml $TaskLogon $logonXml $arg
  }

  Write-Host "Klaar. De levels staan in je MT5-map MQL5\Files en worden elke 5 minuten ververst, en opnieuw als je inlogt."
  Write-Host "Controleren: in MT5 kies je Bestand, Open Data Folder, en open daarna de map MQL5\Files."
  Write-Host "Daar moeten MQ_XAUUSD.txt, MQ_USTEC.txt en MQ_BTC.txt staan."
  Write-Host ""
  Write-Host "In de officiele indicator MenthorQ MT5 zet je File Name op:"
  Write-Host "  BTCUSD  -  MQ_BTC.txt"
  Write-Host "  XAUUSD  -  MQ_XAUUSD.txt"
  Write-Host "  USTEC   -  MQ_USTEC.txt"
  Write-Host "De ticker vooraan in het bestand moet precies zo heten als het symbool op je chart."
  Write-Host ""
}
