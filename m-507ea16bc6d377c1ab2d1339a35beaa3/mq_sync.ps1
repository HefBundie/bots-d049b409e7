# MenthorQ level sync for MT5 on this PC.
# Downloads MQ_XAUUSD.txt, MQ_USTEC.txt and MQ_BTC.txt every 5 minutes
# into every detected MetaTrader 5 MQL5\Files folder.
# Usage:
#   mq_sync.ps1 -Once      # one download, then exit
#   mq_sync.ps1 -Install   # copy to LocalAppData, register a logon/5-minute task, run once
#   mq_sync.ps1            # keep running and refresh every 5 minutes

[CmdletBinding()]
param(
    [switch]$Once,
    [switch]$Install,
    [string]$BaseUrl = "https://hefbundie.github.io/bots-d049b409e7/m-507ea16bc6d377c1ab2d1339a35beaa3",
    [string[]]$Dest,
    [int]$IntervalMinutes = 5
)

$ErrorActionPreference = "Stop"
$Files = @("MQ_XAUUSD.txt", "MQ_USTEC.txt", "MQ_BTC.txt")
$AppDir = Join-Path $env:LOCALAPPDATA "MenthorQ"
$LogFile = Join-Path $AppDir "mq_sync.log"
$TaskName = "MenthorQ-Levels-Sync"
$TaskLogon = "MenthorQ-Levels-Sync-Logon"

function Write-Log {
    param([string]$Message)
    $line = "{0}  {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $Message
    try {
        if (-not (Test-Path $AppDir)) {
            New-Item -ItemType Directory -Path $AppDir -Force | Out-Null
        }
        Add-Content -Path $LogFile -Value $line -Encoding UTF8
        $all = Get-Content -Path $LogFile -ErrorAction SilentlyContinue
        if ($all -and $all.Count -gt 400) {
            $all | Select-Object -Last 200 | Set-Content -Path $LogFile -Encoding UTF8
        }
    } catch { }
    Write-Host $line
}

function Get-Destinations {
    $list = New-Object System.Collections.Generic.List[string]
    if ($Dest) {
        foreach ($d in $Dest) {
            if ($d) { $list.Add($d) }
        }
    }
    if ($env:MQ_MT5_FILES) {
        foreach ($d in ($env:MQ_MT5_FILES -split ";")) {
            $t = $d.Trim()
            if ($t) { $list.Add($t) }
        }
    }
    $cfg = Join-Path $AppDir "mq_sync_paths.txt"
    if (Test-Path $cfg) {
        foreach ($line in Get-Content $cfg) {
            $t = $line.Trim()
            if ($t -and -not $t.StartsWith("#")) { $list.Add($t) }
        }
    }
    $root = Join-Path $env:APPDATA "MetaQuotes\Terminal"
    if (Test-Path $root) {
        Get-ChildItem -Path $root -Directory -ErrorAction SilentlyContinue | ForEach-Object {
            $mql = Join-Path $_.FullName "MQL5"
            if (Test-Path $mql) {
                $list.Add((Join-Path $mql "Files"))
            }
        }
    }
    $uniq = @()
    foreach ($d in $list) {
        if ($uniq -notcontains $d) { $uniq += $d }
    }
    return $uniq
}

function Sync-Once {
    $base = $BaseUrl.TrimEnd("/")
    $dests = Get-Destinations
    if ($dests.Count -eq 0) {
        $fallback = Join-Path $AppDir "Files"
        $dests = @($fallback)
        Write-Log "No MT5 MQL5\Files folder found. Saving to $fallback (set MQ_MT5_FILES or add a line in $AppDir\mq_sync_paths.txt)"
    }

    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    foreach ($dest in $dests) {
        if (-not (Test-Path $dest)) {
            New-Item -ItemType Directory -Path $dest -Force | Out-Null
        }
        foreach ($name in $Files) {
            $url = "$base/$name"
            $tmp = Join-Path $dest ($name + ".tmp")
            $out = Join-Path $dest $name
            Invoke-WebRequest -Uri $url -OutFile $tmp -UseBasicParsing -TimeoutSec 60
            $text = [System.IO.File]::ReadAllText($tmp)
            if ($text.Trim().Length -lt 10) {
                throw "Downloaded $name is empty"
            }
            Move-Item -LiteralPath $tmp -Destination $out -Force
        }
        Write-Log "Updated $dest"
    }
}

function Install-Task {
    if (-not (Test-Path $AppDir)) {
        New-Item -ItemType Directory -Path $AppDir -Force | Out-Null
    }
    $installed = Join-Path $AppDir "mq_sync.ps1"
    Copy-Item -LiteralPath $PSCommandPath -Destination $installed -Force

    $ps = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"
    $tr = "`"$ps`" -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$installed`" -Once"
    schtasks.exe /Create /TN $TaskName /SC MINUTE /MO $IntervalMinutes /RL LIMITED /F /TR $tr | Out-Host
    schtasks.exe /Create /TN $TaskLogon /SC ONLOGON /RL LIMITED /F /TR $tr | Out-Host
    Write-Log "Installed scheduled tasks '$TaskName' (every $IntervalMinutes min) and '$TaskLogon' (at logon)"
    Write-Log "Script location: $installed"
}

try {
    if ($Install) {
        Install-Task
        Sync-Once
        Write-Log "First sync done. MenthorQ files will refresh every $IntervalMinutes minutes."
        exit 0
    }
    if ($Once) {
        Sync-Once
        exit 0
    }
    Write-Log "Starting loop, every $IntervalMinutes minutes. Base $BaseUrl"
    while ($true) {
        try { Sync-Once } catch { Write-Log "ERROR: $_" }
        Start-Sleep -Seconds ($IntervalMinutes * 60)
    }
} catch {
    Write-Log "ERROR: $_"
    exit 1
}
