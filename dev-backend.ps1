# dev-backend.ps1
# Run backend locally (requires Python 3.12+ and uv)
# Usage: .\dev-backend.ps1

$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendDir = Join-Path $scriptDir "restaurant-app-backend-new-master"

# Create local .env if missing
$envFile = Join-Path $backendDir ".env"
if (-not (Test-Path $envFile)) {
    @"
MONGODB_STRING=mongodb://localhost:27017
DATABASE_NAME=stores_saas_app_v1
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
FRONTEND_APP_URL=http://localhost:5173
JWT_SECRET=local-dev-secret-change-in-production
REFRESH_TOKEN_EXPIRE_DAYS=7
VOICE_AGENT_API_TOKEN=local-dev-voice-agent-token
"@ | Set-Content $envFile
}

# PhonePe / QR return trips must land on the phone: LAN address, not localhost.
# Only rewrites this one line. All other keys (incl. PHONEPE_*) stay untouched.
try {
    $lanIpBk = ""
    $ipsBk = foreach ($ni in [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
        if ($ni.OperationalStatus -ne "Up") { continue }
        foreach ($ua in $ni.GetIPProperties().UnicastAddresses) {
            if ($ua.Address.AddressFamily.ToString() -eq "InterNetwork") { $ua.Address.IPAddressToString }
        }
    }
    $ipsBk = @($ipsBk | Where-Object { $_ -ne "127.0.0.1" } | Select-Object -Unique)
    $lanIpBk = ($ipsBk | Where-Object { $_ -like "192.168.*" } | Select-Object -First 1)
    if (-not $lanIpBk) { $lanIpBk = ($ipsBk | Select-Object -First 1) }
    if ($lanIpBk) {
        $envText = Get-Content $envFile -Raw
        $lanUrl = "http://${lanIpBk}:5173"
        if ($envText -match "(?m)^FRONTEND_APP_URL=.*$") {
            $envText = $envText -replace "(?m)^FRONTEND_APP_URL=.*$", "FRONTEND_APP_URL=$lanUrl"
        } else {
            $envText = $envText.TrimEnd() + "`nFRONTEND_APP_URL=$lanUrl`n"
        }
        Set-Content $envFile $envText -NoNewline
        Write-Host "==> FRONTEND_APP_URL=${lanUrl} (phones use this)" -ForegroundColor Green
    }
} catch { Write-Host "==> LAN detect skipped, localhost kept." -ForegroundColor Yellow
}

# Push signing key for FCM. Auto-loads so order pushes work locally
# without manual env setup every terminal.
if (-not $env:GOOGLE_APPLICATION_CREDENTIALS) {
    $keyPath = Join-Path $HOME ".sopzy/firebase-service-account.json"
    if (Test-Path $keyPath) {
        $env:GOOGLE_APPLICATION_CREDENTIALS = $keyPath
        Write-Host "==> Push key loaded from ~/.sopzy." -ForegroundColor Cyan
    } else {
        Write-Host "==> No push key at ~/.sopzy. Pushes stay silent." -ForegroundColor Yellow
    }
}

Set-Location $backendDir

Write-Host "==> Preflight checks..." -ForegroundColor Cyan
if (-not (Get-Command uv -ErrorAction SilentlyContinue)) { throw "'uv' not found on PATH. Install uv (https://docs.astral.sh/uv/) with Python 3.12+ first." }
$mongoOk = $false
try {
    $tcp = New-Object System.Net.Sockets.TcpClient
    $iar = $tcp.BeginConnect("127.0.0.1", 27017, $null, $null)
    if ($iar.AsyncWaitHandle.WaitOne(2000)) { $mongoOk = $tcp.Connected }
    $tcp.Close()
} catch { $mongoOk = $false }
if (-not $mongoOk) { throw "MongoDB is not reachable on 127.0.0.1:27017. Start mongod (or your Mongo container) first, then re-run." }
$portBusy = $false
try {
    $tcp2 = New-Object System.Net.Sockets.TcpClient
    $iar2 = $tcp2.BeginConnect("127.0.0.1", 8000, $null, $null)
    if ($iar2.AsyncWaitHandle.WaitOne(1000)) { $portBusy = $tcp2.Connected }
    $tcp2.Close()
} catch { $portBusy = $false }
if ($portBusy) { throw "Port 8000 is already in use - another backend is still running. Stop it first (Stop-Process -Name python -Force), then re-run. Running two backends at once is not supported." }

function Install-BackendDeps {
    uv venv .venv
    # Cross-platform venv python (Windows: .venv\Scripts, macOS/Linux: .venv/bin).
    # --python pins installs to the venv explicitly, no shell activation needed.
    $sep = [System.IO.Path]::DirectorySeparatorChar
    $venvPython = if ($sep -eq '\') { Join-Path $backendDir ".venv/Scripts/python.exe" } else { Join-Path $backendDir ".venv/bin/python" }
    uv pip install --python $venvPython fastapi uvicorn websockets "motor>=3.6,<3.7" "beanie>=1.27,<2.0" pydantic pydantic-settings python-jose bcrypt cryptography python-multipart python-dotenv "qrcode[pil]" pillow pandas openpyxl slowapi email-validator "setuptools<81" bleach boto3 httpx "google-auth>=2.30" requests
}

Write-Host "==> Installing dependencies..." -ForegroundColor Cyan
if (-not (Test-Path ".venv")) {
    Install-BackendDeps
}

Write-Host "==> Verifying dependencies..." -ForegroundColor Cyan
$oldPref = $ErrorActionPreference
$ErrorActionPreference = "Continue"
uv run --no-sync python -c "import motor, beanie, fastapi, uvicorn" 2>$null
$verifyCode = $LASTEXITCODE
$ErrorActionPreference = $oldPref
if ($verifyCode -ne 0) {
    Write-Host "    Incomplete venv detected (partial install). Rebuilding..." -ForegroundColor Yellow
    Remove-Item ".venv" -Recurse -Force -ErrorAction SilentlyContinue
    Install-BackendDeps
}

Write-Host "==> Starting FastAPI on http://localhost:8000" -ForegroundColor Cyan
# --no-sync: deps are installed above on first run; re-syncing every start
# touches site-packages and fails when a stale process holds a .pyd lock.
uv run --no-sync uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
