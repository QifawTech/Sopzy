# deploy-frontend.ps1
# Build and deploy frontend to S3 + invalidate CloudFront
# Usage: .\deploy-frontend.ps1

$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$frontendDir = Join-Path $scriptDir "restaurant-app-react-frontend-master"
$awsFound = Get-Command aws -ErrorAction SilentlyContinue
$winAws = "C:\Program Files\Amazon\AWSCLIV2\aws.exe"
if ($awsFound) { $aws = $awsFound.Source }
elseif (Test-Path $winAws) { $aws = $winAws }
else { throw "AWS CLI not found. Install it (brew install awscli) and run 'aws configure' first." }
$bucket = "s3://restaurant-app-frontend-new/"
$cloudfrontId = "E2IKTKE55IIYPW"
$region = "ap-south-2"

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
if (-not (Test-Path "dist/index.html")) { throw "Build produced no dist/index.html. Aborting before S3 upload." }
$leak = Get-ChildItem "dist/assets" -Filter "*.js" -ErrorAction SilentlyContinue | Select-String -Pattern "localhost:8000" -SimpleMatch -ErrorAction SilentlyContinue | Select-Object -First 1
if ($leak) { throw "Build contains localhost:8000 ($($leak.Path)). Wrong .env was baked in. Aborting before S3 upload." }

Write-Host "==> Uploading to S3 ($bucket)..." -ForegroundColor Cyan
& $aws s3 sync "dist/" $bucket --delete --region $region | Out-Null

Write-Host "==> Invalidating CloudFront ($cloudfrontId)..." -ForegroundColor Cyan
& $aws cloudfront create-invalidation --distribution-id $cloudfrontId --paths "/*" --region us-east-1 | Out-Null

Write-Host "`n==> Frontend deployed!" -ForegroundColor Green
Write-Host "    URL: https://www.sopzy.in" -ForegroundColor Green
Write-Host "    CloudFront invalidation takes ~5-10 min to fully propagate." -ForegroundColor Yellow

Set-Location $scriptDir
