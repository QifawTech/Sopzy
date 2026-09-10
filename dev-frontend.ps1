# dev-frontend.ps1
# Switch frontend to local development (localhost backend)
# Usage: .\dev-frontend.ps1

$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$frontendDir = Join-Path $scriptDir "restaurant-app-react-frontend-master"

Write-Host "==> Switching to local dev env..." -ForegroundColor Cyan
@"
VITE_API_BASE_URL=http://localhost:8000/api/v1
VITE_WS_BASE_URL=ws://localhost:8000
VITE_ROOT_DOMAIN=localhost:5173
VITE_APP_DOMAIN=localhost:5173
"@ | Set-Content (Join-Path $frontendDir ".env") -NoNewline

Write-Host "==> Checking tools..." -ForegroundColor Cyan
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw "'npm' not found on PATH. Install Node.js LTS first." }

Write-Host "==> Starting dev server..." -ForegroundColor Cyan
Set-Location $frontendDir
if (-not (Test-Path "node_modules")) {
    Write-Host "==> node_modules missing, installing..." -ForegroundColor Cyan
    npm install
    if ($LASTEXITCODE -ne 0) { throw "npm install failed" }
}
npm run dev
