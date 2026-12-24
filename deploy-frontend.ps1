# deploy-frontend.ps1
# Build and deploy frontend to AWS Amplify Hosting (www.sopzy.in)
# Usage: .\deploy-frontend.ps1
#
# Flow: build locally with production .env -> zip dist/ (forward-slash entries)
# -> Amplify create-deployment (gets upload URL + job ID) -> upload zip ->
# start-deployment -> wait until job SUCCEED. Amplify handles the CDN/cache.

$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$frontendDir = Join-Path $scriptDir "restaurant-app-react-frontend-master"
$awsFound = Get-Command aws -ErrorAction SilentlyContinue
$winAws = "C:\Program Files\Amazon\AWSCLIV2\aws.exe"
if ($awsFound) { $aws = $awsFound.Source }
elseif (Test-Path $winAws) { $aws = $winAws }
else { throw "AWS CLI not found. Install it (brew install awscli) and run 'aws configure' first." }
$tempBase = if ($env:TEMP) { $env:TEMP } else { [System.IO.Path]::GetTempPath().TrimEnd([IO.Path]::DirectorySeparatorChar) }
$region = "ap-south-1"
$accountId = "053672718028"
$amplifyAppId = "d2t455m585li5s"
$branchName = "main"

$identJson = & $aws sts get-caller-identity --output json 2>$null
if ($LASTEXITCODE -ne 0 -or -not $identJson) { throw "AWS auth failed. Fix credentials (aws configure / sso login), then re-run." }
$ident = $identJson | ConvertFrom-Json
if ($ident.Account -ne $accountId) { throw "AWS credentials are for account $($ident.Account), expected $accountId. Fix your default AWS profile (aws configure), then re-run." }

Write-Host "==> Switching to production env..." -ForegroundColor Cyan
Copy-Item (Join-Path $frontendDir ".env.production") (Join-Path $frontendDir ".env") -Force
$envContent = Get-Content (Join-Path $frontendDir ".env") -Raw
if ($envContent -notmatch "https://api\.sopzy\.in/api/v1") { throw "Production .env was not applied correctly. Aborting before build." }

Write-Host "==> Installing dependencies (if needed)..." -ForegroundColor Cyan
Set-Location $frontendDir
if (-not (Test-Path "node_modules")) {
    npm install
}

Write-Host "==> Building frontend..." -ForegroundColor Cyan
npm run build
if ($LASTEXITCODE -ne 0) { throw "Build failed" }

Write-Host "==> Verifying production build (fail fast if localhost leaked in)..." -ForegroundColor Cyan
if (-not (Test-Path "dist/index.html")) { throw "Build produced no dist/index.html. Aborting before upload." }
$leak = Get-ChildItem "dist/assets" -Filter "*.js" -ErrorAction SilentlyContinue | Select-String -Pattern "localhost:8000" -SimpleMatch -ErrorAction SilentlyContinue | Select-Object -First 1
if ($leak) { throw "Build contains localhost:8000 ($($leak.Path)). Wrong .env was baked in. Aborting before upload." }

Write-Host "==> Zipping dist/ for Amplify..." -ForegroundColor Cyan
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$distDir = (Resolve-Path "dist").Path
$zipPath = Join-Path $tempBase "amplify-deploy-frontend.zip"
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
$zip = [System.IO.Compression.ZipFile]::Open($zipPath, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    Get-ChildItem $distDir -Recurse -File | ForEach-Object {
        $rel = $_.FullName.Substring($distDir.Length + 1) -replace '\\', '/'
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $rel) | Out-Null
    }
} finally { $zip.Dispose() }
$chkZip = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
$zipNames = @($chkZip.Entries | ForEach-Object { $_.FullName })
$chkZip.Dispose()
if (-not ($zipNames -contains "index.html")) { throw "Deploy zip sanity check failed: index.html not at zip root." }
Write-Host "    Zip OK ($($zipNames.Count) files, index.html at root)." -ForegroundColor Green

Write-Host "==> Creating Amplify deployment..." -ForegroundColor Cyan
$depJson = & $aws amplify create-deployment --app-id $amplifyAppId --branch-name $branchName --region $region --output json 2>&1
if ($LASTEXITCODE -ne 0) { throw "Amplify create-deployment failed: $depJson" }
$dep = $depJson | ConvertFrom-Json
$jobId = $dep.jobId
$uploadUrl = $dep.zipUploadUrl
if (-not $jobId -or -not $uploadUrl) { throw "Amplify create-deployment returned no jobId/zipUploadUrl." }
Write-Host "    Job ID: $jobId" -ForegroundColor Yellow

Write-Host "==> Uploading zip to Amplify..." -ForegroundColor Cyan
$curlCmd = Get-Command curl.exe -ErrorAction SilentlyContinue
if ($curlCmd) {
    & $curlCmd.Source -sS -X PUT --upload-file $zipPath $uploadUrl
    if ($LASTEXITCODE -ne 0) { throw "Uploading build zip failed (curl exit $LASTEXITCODE)." }
} else {
    Invoke-WebRequest -Uri $uploadUrl -Method Put -InFile $zipPath -UseBasicParsing -TimeoutSec 300 | Out-Null
}
if (Test-Path $zipPath) { Remove-Item $zipPath -Force -ErrorAction SilentlyContinue }

Write-Host "==> Starting Amplify deployment..." -ForegroundColor Cyan
& $aws amplify start-deployment --app-id $amplifyAppId --branch-name $branchName --job-id $jobId --region $region --output json 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Amplify start-deployment failed." }

Write-Host "`n==> Waiting for Amplify job to finish..." -ForegroundColor Cyan
$deadline = (Get-Date).AddMinutes(10)
while ($true) {
    Start-Sleep -Seconds 5
    $st = (& $aws amplify get-job --app-id $amplifyAppId --branch-name $branchName --job-id $jobId --region $region --query "job.summary.status" --output text 2>$null).Trim()
    Write-Host "    Status: $st" -ForegroundColor Gray
    if ($st -eq "SUCCEED") { break }
    if ($st -in @("FAILED", "CANCELLED")) { throw "Amplify deployment $st. Check AWS Amplify console (app $amplifyAppId, branch $branchName)." }
    if ((Get-Date) -gt $deadline) { throw "Amplify deployment timed out." }
}

Write-Host "`n==> Frontend deployed!" -ForegroundColor Green
Write-Host "    URL: https://www.sopzy.in" -ForegroundColor Green
Write-Host "    Amplify app: $amplifyAppId (branch $branchName, region $region)" -ForegroundColor Cyan

Set-Location $scriptDir
