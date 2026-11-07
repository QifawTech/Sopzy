# distribute.ps1 -- build customer APK + send via App Distribution (no WhatsApp, no cable)
# Usage: pwsh -File ./distribute.ps1 -Notes "what changed"
#        pwsh -File ./distribute.ps1 -DryRun     (check the values, build nothing)
#
# The 5 voice values come from voice.prod.env -- THIS app's own file, gitignored,
# never committed. The build no longer reaches into the website repo for them.
# Nothing secret is written into this script, and no key is ever printed.
param([string]$Notes = "update", [switch]$DryRun)

$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $MyInvocation.MyCommand.Path)

$envFile = "voice.prod.env"
if (-not (Test-Path $envFile)) {
  throw "Missing $envFile - NOT building. Copy the 5 VOICE_ key names from voice.env and fill in the real values."
}

$v = @{}
foreach ($line in Get-Content $envFile) {
  if ($line -match '^\s*#') { continue }
  if ($line -match '^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$') { $v[$matches[1]] = $matches[2].Trim() }
}

# All five must be real. A missing discovery pair used to build happily and ship
# an APK with no Home-screen voice button, which is only noticed on the phone.
$required = @(
  'VOICE_BASE_URL',
  'VOICE_TENANT_ID',
  'VOICE_API_KEY',
  'VOICE_DISCOVERY_TENANT_ID',
  'VOICE_DISCOVERY_API_KEY'
)
$missing = @()
$dummy = @()
foreach ($k in $required) {
  $val = $v[$k]
  if ([string]::IsNullOrWhiteSpace($val)) { $missing += $k; continue }
  if ($val -match 'dummy|example|changeme|placeholder') { $dummy += $k }
}
if ($missing.Count -gt 0) {
  throw "Empty or missing in ${envFile}: $($missing -join ', ') - NOT building."
}
if ($dummy.Count -gt 0) {
  throw "Still dummy values in ${envFile}: $($dummy -join ', ') - NOT building (the APK would have no working voice)."
}

# A LAN or localhost address works on your desk and nowhere else. Shipping one
# means voice is dead on every tester's phone.
if ($v['VOICE_BASE_URL'] -match 'localhost|127\.0\.0\.1|192\.168\.|10\.0\.|172\.(1[6-9]|2[0-9]|3[01])\.') {
  throw "VOICE_BASE_URL is a local address ($($v['VOICE_BASE_URL'])) - NOT building. Use the public voice host."
}

# Drift check only: the website is not the source of these values any more, but
# if its voice host has moved, this APK would talk to a dead address. Reads one
# non-secret line, warns, never fails the build.
$webEnv = Join-Path ".." "restaurant-app-react-frontend-master/.env.production"
if (Test-Path $webEnv) {
  $webHost = $null
  foreach ($line in Get-Content $webEnv) {
    if ($line -match '^\s*VITE_VOICE_WS_HOST\s*=\s*(.*)$') { $webHost = $matches[1].Trim() }
  }
  if ($webHost) {
    if ($webHost -ne $v['VOICE_BASE_URL']) {
      Write-Host "[distribute] WARNING: voice host does not match the website."
      Write-Host "[distribute]   this APK : $($v['VOICE_BASE_URL'])"
      Write-Host "[distribute]   website  : $webHost"
      Write-Host "[distribute] If the website moved, fix voice.prod.env first or voice will fail on the phones."
    }
  }
}

Write-Host "[distribute] Voice ON: in-store + discovery. Host=$($v['VOICE_BASE_URL'])  (tenant ids and keys loaded, not shown)"

if ($DryRun) {
  Write-Host "[distribute] DryRun OK: all 5 voice values present and real. Nothing built, nothing uploaded."
  exit 0
}

flutter build apk --dart-define-from-file=$envFile
if ($LASTEXITCODE -ne 0) { throw "Build failed, old APK NOT uploaded." }
firebase appdistribution:distribute build/app/outputs/flutter-apk/app-release.apk --app 1:5992653612:android:4c34935b06ea03fa064289 --testers "rasheedrah6@gmail.com" --release-notes $Notes
