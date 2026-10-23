# dev-frontend.ps1
# Switch frontend to local development (localhost backend)
# Usage: .\dev-frontend.ps1

$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$frontendDir = Join-Path $scriptDir "restaurant-app-react-frontend-master"

Write-Host "==> Switching to local dev env..." -ForegroundColor Cyan
# LAN IP so phones on the same Wi-Fi reach the API too.
# Laptop keeps working (it can open the LAN address as well).
$lanIp = ""
try {
    $ips = foreach ($ni in [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
        if ($ni.OperationalStatus -ne "Up") { continue }
        foreach ($ua in $ni.GetIPProperties().UnicastAddresses) {
            if ($ua.Address.AddressFamily.ToString() -eq "InterNetwork") { $ua.Address.IPAddressToString }
        }
    }
    $ips = @($ips | Where-Object { $_ -ne "127.0.0.1" } | Select-Object -Unique)
    $lanIp = ($ips | Where-Object { $_ -like "192.168.*" } | Select-Object -First 1)
    if (-not $lanIp) { $lanIp = ($ips | Select-Object -First 1) }
} catch { $lanIp = "" }
if (-not $lanIp) { $lanIp = "localhost" }
Write-Host "==> LAN address: ${lanIp}:5173 (phones use this)" -ForegroundColor Green
@"
VITE_API_BASE_URL=http://${lanIp}:8000/api/v1
VITE_WS_BASE_URL=ws://${lanIp}:8000
VITE_ROOT_DOMAIN=${lanIp}:5173
VITE_APP_DOMAIN=${lanIp}:5173
VITE_FIREBASE_API_KEY=AIzaSyBiZqy1AxiVqkkCcD-r5f1M178kC7lmNzc
VITE_FIREBASE_AUTH_DOMAIN=sopzy-9abe4.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=sopzy-9abe4
VITE_FIREBASE_APP_ID=1:5992653612:web:522cdd234d3a5b86064289
VITE_VOICE_WIDGET_URL=http://15.207.137.4:8000/widget.js
VITE_VOICE_WS_HOST=ws://15.207.137.4:8000
VITE_VOICE_TENANT_ID=ac09a7fd-5b69-4b1e-86d0-6f908aa9a93f
VITE_VOICE_API_KEY=sk_live_709136d309a1b5b0c5929bd5ae8223ed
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
npm run dev -- --host 0.0.0.0
