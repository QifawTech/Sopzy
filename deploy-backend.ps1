# deploy-backend.ps1
# Build and deploy backend Docker image to ECS Fargate.
# Usage: .\deploy-backend.ps1
#
# Flow (new AWS account 053672718028, no CodeBuild project):
#   1. Generate a deterministic IMAGE_TAG locally (UTC timestamp).
#   2. Build the Docker image locally from the CURRENT backend source.
#   3. Login to ECR, push TAG + latest.
#   4. Verify the exact tag exists in ECR before touching ECS (fail fast).
#   5. Register a task definition pointing at that exact tag (keeps existing
#      container name + env vars), update the service, wait for rollout
#      COMPLETED, then verify the API responds.

# Native tools (docker/aws) write progress to stderr; Windows PowerShell 5.1
# turns that into a terminating error when EAP is Stop. Explicit exit-code
# checks below still fail the script on any real error.
$ErrorActionPreference = "Continue"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendDir = Join-Path $scriptDir "restaurant-app-backend-new-master"
# Cross-platform: prefer `aws` on PATH (Mac/Linux), fall back to Windows path.
$awsFound = Get-Command aws -ErrorAction SilentlyContinue
$winAws = "C:\Program Files\Amazon\AWSCLIV2\aws.exe"
if ($awsFound) { $aws = $awsFound.Source }
elseif (Test-Path $winAws) { $aws = $winAws }
else { throw "AWS CLI not found. Install it (brew install awscli) and run 'aws configure' first." }
$dockerFound = Get-Command docker -ErrorAction SilentlyContinue
if (-not $dockerFound) { throw "docker not found on PATH. Install Docker Desktop and start it first." }
$docker = $dockerFound.Source
# Cross-platform temp dir ($env:TEMP is empty on macOS).
$tempBase = if ($env:TEMP) { $env:TEMP } else { [System.IO.Path]::GetTempPath().TrimEnd([IO.Path]::DirectorySeparatorChar) }
$region = "ap-south-2"
$accountId = "053672718028"
$ecrRepo = "restaurant-app-backend"
$ecrHost = "$accountId.dkr.ecr.$region.amazonaws.com"
$ecrUri = "$ecrHost/$ecrRepo"
$ecsCluster = "restaurant-app-cluster"
$ecsService = "restaurant-app-task-service-1"
$taskFamily = "restaurant-app-backend"
$apiBase = "https://api.sopzy.in"

# Deterministic tag shared by the image and the task definition.
$imageTag = (Get-Date).ToUniversalTime().ToString("yyyyMMddHHmmss")

Write-Host "==> Image tag for this deploy: $imageTag" -ForegroundColor Cyan

Write-Host "==> Validating backend source..." -ForegroundColor Cyan
if (-not (Test-Path (Join-Path $backendDir "Dockerfile"))) { throw "Missing Dockerfile in $backendDir" }
if (-not (Test-Path (Join-Path $backendDir "app/main.py"))) { throw "Missing app/main.py in $backendDir" }

Write-Host "==> Preflight checks..." -ForegroundColor Cyan
$identJson = & $aws sts get-caller-identity --output json 2>$null
if ($LASTEXITCODE -ne 0 -or -not $identJson) { throw "AWS auth failed. Fix credentials (aws configure / sso login), then re-run." }
$ident = $identJson | ConvertFrom-Json
if ($ident.Account -ne $accountId) { throw "AWS credentials are for account $($ident.Account), expected $accountId. Fix your default AWS profile (aws configure), then re-run." }
Write-Host "    AWS account: $($ident.Account) ($($ident.Arn))" -ForegroundColor Gray
$dockerText = Get-Content (Join-Path $backendDir "Dockerfile") -Raw
if ($dockerText -notmatch "WORKDIR /code" -or $dockerText -notmatch "app\.main:app") { throw "Dockerfile sanity check failed (expected WORKDIR /code + app.main:app). Fix it before deploying." }
& $docker info 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Docker daemon is not running. Start Docker Desktop, then re-run." }

Write-Host "`n==> Logging in to ECR..." -ForegroundColor Cyan
$loginPw = & $aws ecr get-login-password --region $region
if ($LASTEXITCODE -ne 0 -or -not $loginPw) { throw "Failed to get ECR login password. Check AWS credentials." }
$loginPw | & $docker login --username AWS --password-stdin $ecrHost | Out-Null
if ($LASTEXITCODE -ne 0) { throw "docker login to ECR failed." }

Write-Host "`n==> Building Docker image (this can take a few minutes)..." -ForegroundColor Cyan
& $docker build -t "$ecrUri`:$imageTag" -t "$ecrUri`:latest" $backendDir
if ($LASTEXITCODE -ne 0) { throw "docker build failed." }

Write-Host "`n==> Pushing image to ECR..." -ForegroundColor Cyan
& $docker push "$ecrUri`:$imageTag"
if ($LASTEXITCODE -ne 0) { throw "docker push $imageTag failed." }
& $docker push "$ecrUri`:latest"
if ($LASTEXITCODE -ne 0) { throw "docker push latest failed." }

Write-Host "`n==> Verifying image $imageTag exists in ECR..." -ForegroundColor Cyan
$found = $false
for ($r = 0; $r -lt 6; $r++) {
    & $aws ecr describe-images --repository-name $ecrRepo --image-ids "imageTag=$imageTag" --region $region --output json 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { $found = $true; break }
    Write-Host "    Not visible yet, retrying... ($r)" -ForegroundColor Gray
    Start-Sleep -Seconds 5
}
if (-not $found) { throw "Image $imageTag not found in ECR after push." }
Write-Host "    Image confirmed in ECR." -ForegroundColor Green

Write-Host "`n==> Registering new task definition..." -ForegroundColor Cyan
$td = & $aws ecs describe-task-definition --task-definition $taskFamily --region $region --output json | ConvertFrom-Json
$tdJson = $td.taskDefinition
$container = $tdJson.containerDefinitions[0]
$container.image = "$ecrUri`:$imageTag"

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
[System.IO.File]::WriteAllText($tdFile, ($newTd | ConvertTo-Json -Depth 50), $utf8)
$absPath = (Resolve-Path $tdFile).Path

$result = & $aws ecs register-task-definition --cli-input-json "file://$absPath" --region $region --output json 2>&1
if ($LASTEXITCODE -ne 0) { throw "register-task-definition failed: $result" }
$revision = ($result | ConvertFrom-Json).taskDefinition.revision
Write-Host "    New task definition: $taskFamily`:$revision" -ForegroundColor Green

Write-Host "`n==> Updating ECS service (rolling deploy)..." -ForegroundColor Cyan
& $aws ecs update-service --cluster $ecsCluster --service $ecsService --task-definition "$taskFamily`:$revision" --region $region 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) { throw "update-service failed." }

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
if (Test-Path $tdFile) { Remove-Item $tdFile -Force -ErrorAction SilentlyContinue }

Write-Host "`n==> Backend deployed!" -ForegroundColor Green
Write-Host "    Image: $ecrUri`:$imageTag" -ForegroundColor Cyan
Write-Host "    Task definition: $taskFamily`:$revision" -ForegroundColor Cyan
Write-Host "    Monitor: https://ap-south-2.console.aws.amazon.com/ecs/v2/clusters/$ecsCluster/services" -ForegroundColor Cyan
Write-Host "    Backend API: $apiBase/" -ForegroundColor Cyan
