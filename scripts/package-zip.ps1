param(
  [Parameter(Mandatory = $true)]
  [ValidateSet('backup', 'portable')]
  [string]$Mode
)

$ErrorActionPreference = 'Stop'

$projRoot = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $projRoot 'dist'
New-Item -ItemType Directory -Force -Path $dist | Out-Null

$ts = Get-Date -Format 'yyyy-MM-dd_HHmmss'
$prefix = if ($Mode -eq 'backup') { 'curriculum-goal-automation-backup' } else { 'curriculum-goal-automation-portable' }
$zipName = "$prefix-$ts.zip"
$zipPath = Join-Path $dist $zipName

$temp = Join-Path $dist "tmp-pack-$ts"
$inner = Join-Path $temp 'curriculum-goal-automation'

if (Test-Path $temp) {
  Remove-Item -LiteralPath $temp -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $inner | Out-Null

function Should-Skip {
  param([string]$Name)
  if ($Name -eq 'node_modules') { return $true }
  if ($Name -eq 'playwright-report') { return $true }
  if ($Name -eq 'test-results') { return $true }
  if ($Name -eq 'dist') { return $true }
  if ($Name -match '\.log$') { return $true }
  if ($Mode -eq 'portable') {
    if ($Name -eq 'storageState.json') { return $true }
    if ($Name -match '^\.env') { return $true }
    if ($Name -eq '.git') { return $true }
  }
  return $false
}

Get-ChildItem -LiteralPath $projRoot -Force | ForEach-Object {
  if (Should-Skip -Name $_.Name) { return }
  $dest = Join-Path $inner $_.Name
  Copy-Item -LiteralPath $_.FullName -Destination $dest -Recurse -Force
}

if (-not (Test-Path (Join-Path $inner 'package.json'))) {
  throw "package.json missing from pack root — check paths."
}

Compress-Archive -Path $inner -DestinationPath $zipPath -Force
Remove-Item -LiteralPath $temp -Recurse -Force

Write-Host ""
Write-Host "Created: $zipPath"
Write-Host ""
