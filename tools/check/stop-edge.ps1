<#
  Stop ONLY the audit headless Edge instances (their --user-data-dir lives
  under the repo's .edge-audit\ folder). The user's normal Edge browser uses
  the default profile directory and is never touched.

  History: start-edge.ps1 and ad-hoc cleanups used to run
  "Get-Process msedge | Stop-Process -Force", which killed every Edge process
  on the machine -- including the site owner's own browsing session
  (reported 2026-11-08: the site owner's own Edge kept getting closed). Match on
  the command line
  instead of the process name.

  NOTE: keep this file ASCII-only (same reason as start-edge.ps1).
#>
$ErrorActionPreference = 'SilentlyContinue'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$auditDir = (Join-Path $root '.edge-audit').ToLower()

$procs = Get-CimInstance Win32_Process -Filter "Name = 'msedge.exe'" |
  Where-Object { $_.CommandLine -and $_.CommandLine.ToLower().Contains($auditDir) }

foreach ($p in $procs) {
  Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
}

if ($procs) {
  Write-Output ("stopped " + @($procs).Count + " audit edge process(es)")
} else {
  Write-Output "no audit edge running"
}

# Reclaim disk. Every audit run gets a fresh profile (~250-500 MB) under
# .edge-audit\, and nothing used to delete them -- the folder had grown to
# 72 dirs / 13 GB by 2026-11-08. Keep only the newest one, drop the rest
# (was 3 until 2026-11-09: three idle profiles still cost ~500 MB and nothing
# ever reads an old profile -- cdp.js only needs the port file of the run that
# is starting).
# Deliberately here and not in start-edge.ps1: at this point no Edge holds these
# directories, and starting an audit stays fast. Locked leftovers are skipped.
$auditRoot = Join-Path $root '.edge-audit'
$prune = Get-ChildItem $auditRoot -Directory -ErrorAction SilentlyContinue |
  Sort-Object Name -Descending |
  Select-Object -Skip 1
foreach ($d in $prune) {
  Remove-Item $d.FullName -Recurse -Force -ErrorAction SilentlyContinue
}
if ($prune) { Write-Output ("pruned " + @($prune).Count + " old profile(s)") }
