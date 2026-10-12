# distribute.ps1 — build delivery APK + send via App Distribution (no WhatsApp, no cable)
# Usage: pwsh -File ./distribute.ps1 -Notes "what changed"
param([string]$Notes = "update")

$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $MyInvocation.MyCommand.Path)

flutter build apk
if ($LASTEXITCODE -ne 0) { throw "Build failed, old APK NOT uploaded." }
firebase appdistribution:distribute build/app/outputs/flutter-apk/app-release.apk --app 1:5992653612:android:db3c5d2072f685c6064289 --testers "rasheedrah6@gmail.com" --release-notes $Notes
