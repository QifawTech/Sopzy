# deploy-backend.ps1
# Build and deploy backend Docker image to ECS Fargate via CodeBuild.
# Usage: .\deploy-backend.ps1
#
# One-shot flow (fixed after the Sep 2026 deployment incidents):
#   1. Generate a deterministic IMAGE_TAG locally (UTC timestamp).
#   2. Zip the CURRENT backend source and upload to S3 as build.zip.
#      (CodeBuild source IS that S3 zip, so skipping this deploys stale code.)
#   3. Trigger CodeBuild with IMAGE_TAG override; buildspec builds `docker build .`
#      from the zip root and pushes $TAG + latest to ECR.
#   4. Verify the exact tag exists in ECR before touching ECS (fail fast).
#   5. Register a task definition pointing at that exact tag, update the service,
#      wait for rollout COMPLETED, then verify the API responds.

$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendDir = Join-Path $scriptDir "restaurant-app-backend-new-master"
# Cross-platform: prefer `aws` on PATH (Mac/Linux), fall back to Windows path.
$awsFound = Get-Command aws -ErrorAction SilentlyContinue
$winAws = "C:\Program Files\Amazon\AWSCLIV2\aws.exe"
if ($awsFound) { $aws = $awsFound.Source }
elseif (Test-Path $winAws) { $aws = $winAws }
else { throw "AWS CLI not found. Install it (brew install awscli) and run 'aws configure' first." }
# Cross-platform temp dir ($env:TEMP is empty on macOS).
$tempBase = if ($env:TEMP) { $env:TEMP } else { [System.IO.Path]::GetTempPath().TrimEnd([IO.Path]::DirectorySeparatorChar) }
$region = "ap-south-2"
$accountId = "359238618631"
$ecrRepo = "restaurant-app-backend"
$s3Bucket = "restaurant-app-build-artifacts-$accountId"
$ecrUri = "$accountId.dkr.ecr.$region.amazonaws.com/$ecrRepo"
$ecsCluster = "restaurant-app-cluster"
$ecsService = "restaurant-app-task-service-1"
$taskFamily = "restaurant-app-task"
$apiBase = "https://api.sopzy.in"

# Deterministic tag shared by CodeBuild (via override) and the task definition.
$imageTag = (Get-Date).ToUniversalTime().ToString("yyyyMMddHHmmss")
$rand = Get-Random -Minimum 1 -Maximum 10000
$buildDir = Join-Path $tempBase "backend-build-$rand"
$zipPath = "$buildDir.zip"

Write-Host "==> Image tag for this deploy: $imageTag" -ForegroundColor Cyan

Write-Host "==> Validating backend source..." -ForegroundColor Cyan
if (-not (Test-Path (Join-Path $backendDir "Dockerfile"))) { throw "Missing Dockerfile in $backendDir" }
if (-not (Test-Path (Join-Path $backendDir "buildspec.yml"))) { throw "Missing buildspec.yml in $backendDir" }
if (-not (Test-Path (Join-Path $backendDir "app/main.py"))) { throw "Missing app/main.py in $backendDir" }

Write-Host "==> Preflight checks (seconds, not minutes)..." -ForegroundColor Cyan
& $aws sts get-caller-identity --output json 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) { throw "AWS auth failed. Fix credentials (aws configure / sso login), then re-run." }
$dockerText = Get-Content (Join-Path $backendDir "Dockerfile") -Raw
if ($dockerText -notmatch "WORKDIR /code" -or $dockerText -notmatch "app\.main:app") { throw "Dockerfile sanity check failed (expected WORKDIR /code + app.main:app). Fix it before deploying." }
$specText = Get-Content (Join-Path $backendDir "buildspec.yml") -Raw
if ($specText -notmatch "IMAGE_TAG") { throw "buildspec.yml sanity check failed (IMAGE_TAG override support missing). Fix it before deploying." }

Write-Host "==> Preparing build directory..." -ForegroundColor Cyan
if (Test-Path $buildDir) { Remove-Item $buildDir -Recurse -Force }
New-Item -ItemType Directory -Path $buildDir | Out-Null

Write-Host "==> Copying backend source..." -ForegroundColor Cyan
$files = @("app", "pyproject.toml", "uv.lock", "Dockerfile", "README.md", "buildspec.yml")
foreach ($f in $files) {
    $src = Join-Path $backendDir $f
    if (Test-Path $src) {
        Copy-Item $src (Join-Path $buildDir $f) -Recurse:($f -eq "app")
    }
}

Write-Host "==> Removing __pycache__..." -ForegroundColor Cyan
Get-ChildItem $buildDir -Recurse -Directory -Filter "__pycache__" -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue

Write-Host "==> Zipping source and uploading to S3 (CodeBuild source)..." -ForegroundColor Cyan
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
Compress-Archive -Path (Join-Path $buildDir "*") -DestinationPath $zipPath -CompressionLevel Fastest -Force

# Compress-Archive stores entry names with Windows backslashes (app\main.py).
# Linux extractors keep them literally, so CodeBuild would see files named
# "app\main.py" in the root and NO app/ directory -> `COPY app` fails.
# Rewrite the zip with forward-slash names.
Write-Host "==> Normalizing zip paths for Linux extraction..." -ForegroundColor Cyan
Add-Type -AssemblyName System.IO.Compression.FileSystem
$normZip = "$zipPath.norm"
if (Test-Path $normZip) { Remove-Item $normZip -Force }
$srcZip = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
$dstZip = [System.IO.Compression.ZipFile]::Open($normZip, [System.IO.Compression.ZipArchiveMode]::Create)
foreach ($entry in $srcZip.Entries) {
    $fwd = $entry.FullName -replace '\\', '/'
    if ($fwd.EndsWith('/')) { continue }
    $newEntry = $dstZip.CreateEntry($fwd)
    $inStream = $entry.Open()
    $outStream = $newEntry.Open()
    try { $inStream.CopyTo($outStream) } finally { $outStream.Close(); $inStream.Close() }
}
$srcZip.Dispose()
$dstZip.Dispose()
Move-Item $normZip $zipPath -Force

Write-Host "==> Verifying zip contents..." -ForegroundColor Cyan
$chkZip = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
$zipNames = @($chkZip.Entries | ForEach-Object { $_.FullName })
$chkZip.Dispose()
foreach ($need in @('app/main.py', 'Dockerfile', 'buildspec.yml')) {
    if (-not ($zipNames -contains $need)) { throw "Build zip sanity check failed: '$need' missing. Aborting before upload." }
}
Write-Host "    Zip OK (app/main.py, Dockerfile, buildspec.yml present)." -ForegroundColor Green
Write-Host "==> Uploading to S3 (CodeBuild source, up to 3 attempts)..." -ForegroundColor Cyan
$oldPrefUpload = $ErrorActionPreference
$ErrorActionPreference = "Continue"
$uploaded = $false
for ($u = 1; $u -le 3 -and -not $uploaded; $u++) {
    if ($u -gt 1) { Write-Host "    Retry $u/3 in 10s..." -ForegroundColor Yellow; Start-Sleep -Seconds 10 }
    $upOut = & $aws s3 cp $zipPath "s3://$s3Bucket/build.zip" --region $region 2>&1
    if ($LASTEXITCODE -eq 0) { $uploaded = $true } else { Write-Host "    Attempt $u failed: $upOut" -ForegroundColor Yellow }
}
$ErrorActionPreference = $oldPrefUpload
if (-not $uploaded) { throw "S3 upload of build.zip failed after 3 attempts. Check network/AWS credentials and re-run." }

Write-Host "==> Triggering CodeBuild with IMAGE_TAG=$imageTag ..." -ForegroundColor Cyan
$buildId = (& $aws codebuild start-build --project-name "$ecrRepo-build" --region $region --environment-variables-override "name=IMAGE_TAG,value=$imageTag,type=PLAINTEXT" --query "build.id" --output text).Trim()
Write-Host "    Build ID: $buildId" -ForegroundColor Yellow

Write-Host "`n==> Waiting for build to complete (3-5 minutes)..." -ForegroundColor Cyan
Start-Sleep -Seconds 15
for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 10
    $build = & $aws codebuild batch-get-builds --ids $buildId --region $region --query "builds[0]" --output json | ConvertFrom-Json
    $status = $build.buildStatus
    $phase = $build.currentPhase
    Write-Host "    [$phase] Status: $status" -ForegroundColor Gray
    if ($status -eq "SUCCEEDED") { break }
    if ($status -eq "FAILED") {
        $badPhase = $build.phases | Where-Object { $_.phaseStatus -eq "FAILED" } | Select-Object -First 1
        if ($badPhase) {
            Write-Host "    Failed phase: $($badPhase.phaseType)" -ForegroundColor Red
            $badPhase.contexts | ForEach-Object { Write-Host "    $($_.statusCode): $($_.message)" -ForegroundColor Red }
        }
        throw "CodeBuild FAILED. Logs: https://ap-south-2.console.aws.amazon.com/codesuite/codebuild/projects/$ecrRepo-build"
    }
    if ($i -ge 29) { throw "CodeBuild timed out after ~5 minutes. Build ID: $buildId" }
}
Write-Host "    Build succeeded!" -ForegroundColor Green

Write-Host "`n==> Verifying image $imageTag exists in ECR..." -ForegroundColor Cyan
$found = $false
for ($r = 0; $r -lt 12; $r++) {
    & $aws ecr describe-images --repository-name $ecrRepo --image-ids "imageTag=$imageTag" --region $region --output json 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { $found = $true; break }
    Write-Host "    Not visible yet, retrying... ($r)" -ForegroundColor Gray
    Start-Sleep -Seconds 10
}
if (-not $found) { throw "Image $imageTag not found in ECR after build. Check CodeBuild post_build push step. Build ID: $buildId" }
Write-Host "    Image confirmed in ECR." -ForegroundColor Green

Write-Host "`n==> Registering new task definition..." -ForegroundColor Cyan
$td = & $aws ecs describe-task-definition --task-definition $taskFamily --region $region --output json | ConvertFrom-Json
$tdJson = $td.taskDefinition
$container = $tdJson.containerDefinitions[0]
$container.image = "$ecrUri`:$imageTag"
$container.name = "restaurant-app"

$newTd = @{
    family                   = $tdJson.family
    networkMode             = $tdJson.networkMode
    taskRoleArn             = $tdJson.taskRoleArn
    executionRoleArn        = $tdJson.executionRoleArn
    memory                  = $tdJson.memory
    cpu                     = $tdJson.cpu
    requiresCompatibilities = $tdJson.requiresCompatibilities
    containerDefinitions     = @($container)
}

$tdFile = Join-Path $tempBase "td-register.json"
$utf8 = New-Object System.Text.UTF8Encoding $false
[System.IO.File]::WriteAllText($tdFile, ($newTd | ConvertTo-Json -Depth 10), $utf8)
$absPath = (Resolve-Path $tdFile).Path

$result = & $aws ecs register-task-definition --cli-input-json "file://$absPath" --region $region --output json 2>&1
$revision = ($result | ConvertFrom-Json).taskDefinition.revision
Write-Host "    New task definition: $taskFamily`:$revision" -ForegroundColor Green

Write-Host "`n==> Updating ECS service (rolling deploy)..." -ForegroundColor Cyan
& $aws ecs update-service --cluster $ecsCluster --service $ecsService --task-definition "$taskFamily`:$revision" --force-new-deployment --region $region 2>&1 | Out-Null

Write-Host "`n==> Waiting for rollout to complete (up to ~10 minutes)..." -ForegroundColor Cyan
$deadline = (Get-Date).AddMinutes(10)
while ($true) {
    Start-Sleep -Seconds 15
    $svc = & $aws ecs describe-services --cluster $ecsCluster --services $ecsService --region $region --output json | ConvertFrom-Json
    $s = $svc.services[0]
    $rollout = $s.deployments[0].rolloutState
    Write-Host "    desired=$($s.desiredCount) running=$($s.runningCount) pending=$($s.pendingCount) rollout=$rollout failed=$($s.deployments[0].failedTasks)" -ForegroundColor Gray
    if ($rollout -eq "COMPLETED" -and $s.runningCount -eq $s.desiredCount) { break }
    if ($rollout -eq "FAILED") { throw "ECS deployment FAILED (circuit breaker). Check CloudWatch log group /ecs/restaurant-app-backend for the container error, then fix and re-run." }
    if ((Get-Date) -gt $deadline) { throw "ECS rollout timed out. Check the service events in the ECS console." }
}
Write-Host "    Rollout COMPLETED." -ForegroundColor Green

Write-Host "`n==> Verifying API health..." -ForegroundColor Cyan
$health = Invoke-WebRequest -Uri "$apiBase/" -UseBasicParsing -TimeoutSec 20
if ($health.StatusCode -ne 200) { throw "API health check returned $($health.StatusCode)" }
Write-Host "    API is responding." -ForegroundColor Green

Write-Host "`n==> Cleaning up..." -ForegroundColor Gray
if (Test-Path $buildDir) { Remove-Item $buildDir -Recurse -Force -ErrorAction SilentlyContinue }
if (Test-Path $zipPath) { Remove-Item $zipPath -Force -ErrorAction SilentlyContinue }

Write-Host "`n==> Backend deployed!" -ForegroundColor Green
Write-Host "    Image: $ecrUri`:$imageTag" -ForegroundColor Cyan
Write-Host "    Task definition: $taskFamily`:$revision" -ForegroundColor Cyan
Write-Host "    Monitor: https://ap-south-2.console.aws.amazon.com/ecs/v2/clusters/$ecsCluster/services" -ForegroundColor Cyan
Write-Host "    Backend API: $apiBase/" -ForegroundColor Cyan
