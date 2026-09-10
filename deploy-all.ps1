# deploy-all.ps1
# Deploy both frontend and backend
# Usage: .\deploy-all.ps1

$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "`n========== FRONTEND ==========" -ForegroundColor Magenta
& (Join-Path $scriptDir "deploy-frontend.ps1")
if ($LASTEXITCODE -ne 0) { throw "Frontend deploy failed" }

Write-Host "`n========== BACKEND ==========" -ForegroundColor Magenta
& (Join-Path $scriptDir "deploy-backend.ps1")
if ($LASTEXITCODE -ne 0) { throw "Backend deploy failed" }

Write-Host "`n==> ALL DEPLOYED!" -ForegroundColor Green
Write-Host "    Frontend: https://www.sopzy.in" -ForegroundColor Green
Write-Host "    Backend:  https://api.sopzy.in" -ForegroundColor Green
