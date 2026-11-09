<#
  Start a headless Edge for CDP audits; write the DevTools port to
  .edge-audit/port.txt so tools/check/cdp.js can attach.

  Why PowerShell and not Node spawn:
    Under the DSH workspace-write sandbox a child process spawned from Node
    cannot create mojo platform channels (Access denied -> Edge FATAL at
    startup, DevTools port never listens). Starting Edge from PowerShell uses
    a different path and works.

  Three traps this script works around:
    1) The Edge profile must live INSIDE the repo. Under %TEMP% the network
       sandbox cannot get the ACL and Edge dies at startup. The DSH sandbox
       only guarantees the workspace is writable.
    2) Re-using the same profile directory makes startup flaky (stale lock /
       singleton state). Every run gets a fresh timestamped profile.
    3) If an Edge instance is already running, a new process forwards
       --remote-debugging-port to that instance, which has no such port, so
       the CDP endpoint looks dead. Kill leftovers first.

  NOTE: keep this file ASCII-only. Windows PowerShell 5.1 reads .ps1 files
  without a BOM as ANSI and mangles non-ASCII characters into a parse error.
#>
param(
  [string]$Profile = "review",
  [int]$Width = 1600,
  [int]$Height = 1200
)

$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
$edgeProfile = Join-Path $root ".edge-audit\$Profile-$stamp"
New-Item -ItemType Directory -Force -Path $edgeProfile | Out-Null

$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
if (-not (Test-Path $edge)) { $edge = 'C:\Program Files\Microsoft\Edge\Application\msedge.exe' }
if (-not (Test-Path $edge)) { throw 'msedge.exe not found' }

# Kill only leftover AUDIT instances (profiles under .edge-audit\), never the
# user's own Edge browser. See stop-edge.ps1 for the history: a blanket
# "Stop-Process msedge" used to close the site owner's real browser too
# (reported 2026-11-08).
& (Join-Path $PSScriptRoot 'stop-edge.ps1') | Out-Null
Start-Sleep -Seconds 2

function Start-Edge([int]$p) {
  $a = @(
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-crash-reporter',
    '--disable-breakpad',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--remote-allow-origins=*',
    "--user-data-dir=$edgeProfile",
    "--remote-debugging-port=$p",
    "--window-size=$Width,$Height",
    'about:blank'
  )
  Start-Process -FilePath $edge -ArgumentList $a -WindowStyle Hidden | Out-Null
}

$port = Get-Random -Minimum 9600 -Maximum 9899
Start-Edge $port

$ok = $false
for ($i = 0; $i -lt 40; $i++) {
  Start-Sleep -Milliseconds 600
  try {
    $r = Invoke-WebRequest -Uri "http://127.0.0.1:$port/json/version" -UseBasicParsing -TimeoutSec 4
    if ($r.StatusCode -eq 200) { $ok = $true; break }
  } catch { }
  if ($i -eq 12 -or $i -eq 24) {
    & (Join-Path $PSScriptRoot 'stop-edge.ps1') | Out-Null
    Start-Sleep -Seconds 2
    $port = Get-Random -Minimum 9600 -Maximum 9899
    Start-Edge $port
  }
}

if (-not $ok) {
  Write-Output "EDGE_FAIL port=$port"
  exit 1
}

# Trust the listening socket, not the argument (2026-11-09). If a leftover
# instance swallowed the flag, the requested port answers nothing while a
# different one is live -- the audit is still usable, so resolve from the
# real process instead of handing out a dead port.
$real = $port
try {
  $p = Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -and $_.CommandLine.Contains($edgeProfile) } |
    Select-Object -First 1
  if ($p -and ($p.CommandLine -match 'remote-debugging-port=(\d+)')) {
    $cand = [int]$matches[1]
    if (Get-NetTCPConnection -LocalPort $cand -State Listen -ErrorAction SilentlyContinue) {
      $real = $cand
    }
  }
} catch { }
$port = $real

# Two copies on purpose: port.txt is the shared pointer cdp.js reads first,
# the per-profile one survives a port.txt that cannot be written (the repo
# root file once came back "Access denied" and left a stale port behind).
# A failure here is NOT fatal -- tools/check/cdp.js re-resolves by itself.
$portFile = Join-Path $root '.edge-audit\port.txt'
$localPortFile = Join-Path $edgeProfile 'cdp-port.txt'
foreach ($f in @($portFile, $localPortFile)) {
  try { Set-Content -Path $f -Value $port -Encoding ASCII -ErrorAction Stop }
  catch { Write-Output ("PORT_FILE_FAIL " + $f + " :: " + $_.Exception.Message) }
}

# NOTE: old profile directories are pruned by stop-edge.ps1 (called at the end
# of an audit, and again at the top of this script). Do not delete them here --
# that would put a multi-hundred-MB delete in front of every audit start.

Write-Output $port
