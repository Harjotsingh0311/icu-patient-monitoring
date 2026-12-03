[CmdletBinding()]
param(
    [ValidateSet('Local','Cloud')][string]$Mode = 'Local',
    [switch]$NoBrowser
)
$ErrorActionPreference = 'Stop'
$Root = 'C:\ICU monitoring\Face + Eye Module'
$StateDir = Join-Path $Root '.work\face-eye-startup'
$StateFile = Join-Path $StateDir 'processes.json'
$PythonExe = Join-Path $env:USERPROFILE 'anaconda3\envs\gaze\python.exe'
$CloudApiBase = 'https://icu-patient-monitoring.onrender.com'
$DashboardUrl = 'https://icu-patient-monitoring-gamma.vercel.app'
$CloudEnvFile = Join-Path $Root 'web-backend\.env.cloud'
$Conda = Get-Command conda -ErrorAction SilentlyContinue

function Stop-Owned([object[]]$Entries) {
    foreach ($entry in @($Entries | Sort-Object { $_.Name -eq 'pipeline' })) {
        try { $p = Get-Process -Id ([int]$entry.Pid) -ErrorAction Stop } catch { continue }
        if ($entry.Name -eq 'pipeline') {
            New-Item -ItemType File -Path $entry.ControlFile -Force | Out-Null
            if (-not $p.WaitForExit(25000)) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }
        } else {
            Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
        }
    }
}

if (-not (Test-Path -LiteralPath $Root)) { throw "Project root not found: $Root" }
if (Test-Path -LiteralPath $StateFile) {
    $old = Get-Content -LiteralPath $StateFile -Raw | ConvertFrom-Json
    $alive = @($old.Processes | Where-Object { Get-Process -Id ([int]$_.Pid) -ErrorAction SilentlyContinue })
    if ($alive.Count -gt 0) { throw 'FACE + EYE startup is already running. Use stop-face-eye.ps1 first.' }
    Remove-Item -LiteralPath $StateFile -Force
}
$required = @('web-backend\package.json','web-backend\package-lock.json','backend\main.py','scripts\start_preserved_pipeline.py','models\L2CSNet_gaze360.pkl','models\L2CSNet_gaze360.onnx','models\L2CSNet_gaze360_trt.onnx.data')
if ($Mode -eq 'Local') { $required += @('web-backend\.env','web-frontend\package.json','web-frontend\package-lock.json') }
if ($Mode -eq 'Cloud') { $required += @('web-backend\.env.cloud') }
foreach ($item in $required) { if (-not (Test-Path -LiteralPath (Join-Path $Root $item))) { throw "Required project input missing: $item" } }
$node = Get-Command node -ErrorAction SilentlyContinue; $npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $node -or -not $npm) { throw 'Node.js and npm.cmd are required.' }
if (-not $Conda -or -not (Test-Path -LiteralPath $PythonExe)) { throw 'Conda and the gaze environment at %USERPROFILE%\anaconda3\envs\gaze are required.' }
foreach ($port in $(if ($Mode -eq 'Local') { @(4000,8000,5173) } else { @(8000) })) {
    $listener = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($listener) { throw "Port $port is already occupied (PID $($listener.OwningProcess)); no process was stopped." }
}
if ($Mode -eq 'Cloud') {
    $cloudSettings = @{}
    foreach ($line in Get-Content -LiteralPath $CloudEnvFile) {
        if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$') { $cloudSettings[$matches[1]] = $matches[2].Trim().Trim('"').Trim("'") }
    }
    if ($cloudSettings['FACE_EYE_API_BASE'] -ne $CloudApiBase) { throw "Cloud config must set FACE_EYE_API_BASE=$CloudApiBase." }
    if ([string]::IsNullOrWhiteSpace($cloudSettings['CV_SERVICE_TOKEN']) -or $cloudSettings['CV_SERVICE_TOKEN'] -eq 'PASTE_RENDER_CV_SERVICE_TOKEN_HERE' -or $cloudSettings['CV_SERVICE_TOKEN'].Length -lt 32) { throw 'Set the matching Render CV_SERVICE_TOKEN in the ignored web-backend\.env.cloud file. Its value is never printed.' }
    if ([string]::IsNullOrWhiteSpace($cloudSettings['FACE_EYE_CV_SOURCE_ID'])) { throw 'Set FACE_EYE_CV_SOURCE_ID in web-backend\.env.cloud to the source ID used by the monitoring session.' }
    $remoteReady = $false
    $remoteDeadline = [DateTime]::UtcNow.AddSeconds(180)
    Write-Host '[Preflight] Waiting for the deployed Render API to report ready...'
    while (-not $remoteReady -and [DateTime]::UtcNow -lt $remoteDeadline) {
        try { $remoteReady = ((Invoke-RestMethod "$CloudApiBase/api/v1/health" -TimeoutSec 8).status -eq 'ok') } catch {}
        if (-not $remoteReady) { Start-Sleep -Seconds 3 }
    }
    if (-not $remoteReady) { throw 'The deployed API did not become ready within 180 seconds; no local service was started.' }
}
Push-Location (Join-Path $Root 'web-backend')
try { & $npm.Source ls --depth=0 *> $null; if ($LASTEXITCODE -ne 0) { throw 'Backend Node dependencies are incomplete.' } } finally { Pop-Location }
if ($Mode -eq 'Local') {
    Push-Location (Join-Path $Root 'web-frontend')
    try { & $npm.Source ls --depth=0 *> $null; if ($LASTEXITCODE -ne 0) { throw 'Frontend Node dependencies are incomplete.' } } finally { Pop-Location }
}
& $PythonExe -c "import cv2, fastapi, mediapipe, onnxruntime, torch" 2>$null
if ($LASTEXITCODE -ne 0) { throw 'Required Python packages are unavailable in the gaze environment.' }
& $Conda.Source run -n gaze python -c "import cv2, fastapi, mediapipe, onnxruntime, torch" 2>$null
if ($LASTEXITCODE -ne 0) { throw 'Conda gaze environment dependency check failed.' }

New-Item -ItemType Directory -Path $StateDir -Force | Out-Null
$logs = Join-Path $StateDir 'logs'; New-Item -ItemType Directory -Path $logs -Force | Out-Null
$entries = [System.Collections.Generic.List[object]]::new()
function Start-Logged([string]$Name,[string]$File,[string]$Arguments,[string]$Working,[string]$LogPath) {
    $proc = Start-Process -FilePath $File -ArgumentList $Arguments -WorkingDirectory $Working -PassThru -RedirectStandardOutput "$LogPath.out.log" -RedirectStandardError "$LogPath.err.log"
    $entries.Add([pscustomobject]@{Name=$Name;Pid=$proc.Id;ControlFile=(Join-Path $StateDir 'stop-pipeline.signal')})
    return $proc
}
function Wait-Port([int]$Port,[System.Diagnostics.Process]$Process,[int]$Seconds) {
    $until = [DateTime]::UtcNow.AddSeconds($Seconds)
    while ([DateTime]::UtcNow -lt $until) {
        if ($Process.HasExited) { throw "A service exited during startup. Inspect logs under $logs." }
        if (Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue) { return }
        Start-Sleep -Milliseconds 300
    }
    throw "Timed out waiting for port $Port. Inspect logs under $logs."
}
try {
    if ($Mode -eq 'Local') {
        Write-Host '[1/5] Starting local Express and waiting for API readiness...'
        $backend = Start-Logged 'backend' $npm.Source 'start' (Join-Path $Root 'web-backend') (Join-Path $logs 'backend')
        Wait-Port 4000 $backend 60
        $ready=$false; $deadline=[DateTime]::UtcNow.AddSeconds(20)
        while (-not $ready -and [DateTime]::UtcNow -lt $deadline) { try { $ready=((Invoke-RestMethod 'http://127.0.0.1:4000/api/v1/health' -TimeoutSec 2).status -eq 'ok') } catch {}; if (-not $ready) { Start-Sleep -Milliseconds 400 } }
        if (-not $ready) { throw 'Express health check failed; check backend logs.' }
    } else { Write-Host '[Preflight] Render API ready; no local Express or React server will be started.' }
    Write-Host 'Starting local FastAPI on 127.0.0.1:8000...'
    $fastapi=Start-Logged 'fastapi' $PythonExe '-m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --workers 1' $Root (Join-Path $logs 'fastapi')
    Wait-Port 8000 $fastapi 60
    if ($Mode -eq 'Local') {
        Write-Host '[3/5] Starting React...'
        $frontend=Start-Logged 'frontend' $npm.Source 'run dev' (Join-Path $Root 'web-frontend') (Join-Path $logs 'frontend')
        Wait-Port 5173 $frontend 60
    }
    Write-Host 'Starting guarded Python pipeline and obtaining this run''s exact lease path...'
    $leaseFile=Join-Path $StateDir 'lease-path.txt'; $control=Join-Path $StateDir 'stop-pipeline.signal'
    $pipeline=Start-Logged 'pipeline' $PythonExe "`"$(Join-Path $Root 'scripts\start_preserved_pipeline.py')`" --lease-path-file `"$leaseFile`" --control-file `"$control`"" $Root (Join-Path $logs 'pipeline')
    $deadline=[DateTime]::UtcNow.AddSeconds(90)
    while (-not (Test-Path -LiteralPath $leaseFile) -and [DateTime]::UtcNow -lt $deadline) { if ($pipeline.HasExited) { throw 'Guarded pipeline launcher exited before providing a lease path.' }; Start-Sleep -Milliseconds 250 }
    if (-not (Test-Path -LiteralPath $leaseFile)) { throw 'Timed out waiting for the guarded launcher lease path.' }
    $lease=(Get-Content -LiteralPath $leaseFile -Raw).Trim()
    $runs=(Join-Path $Root 'research_runs')+[IO.Path]::DirectorySeparatorChar
    if (-not [IO.Path]::IsPathRooted($lease) -or -not $lease.StartsWith($runs,[StringComparison]::OrdinalIgnoreCase) -or (Split-Path $lease -Leaf) -ne 'active_patient.json') { throw 'Launcher returned an unsafe or unexpected lease path.' }
    Write-Host 'Starting local CV bridge with this run lease...'
    $previousDotenvConfigPath = $env:DOTENV_CONFIG_PATH
    $previousSessionConfigFile = $env:FACE_EYE_SESSION_CONFIG_FILE
    if ($Mode -eq 'Cloud') { $env:DOTENV_CONFIG_PATH = $CloudEnvFile }
    $env:FACE_EYE_SESSION_CONFIG_FILE=$lease
    try { $bridge=Start-Logged 'bridge' $npm.Source 'run cv:bridge' (Join-Path $Root 'web-backend') (Join-Path $logs 'bridge') }
    finally {
        if ($null -eq $previousDotenvConfigPath) { Remove-Item Env:\DOTENV_CONFIG_PATH -ErrorAction SilentlyContinue } else { $env:DOTENV_CONFIG_PATH = $previousDotenvConfigPath }
        if ($null -eq $previousSessionConfigFile) { Remove-Item Env:\FACE_EYE_SESSION_CONFIG_FILE -ErrorAction SilentlyContinue } else { $env:FACE_EYE_SESSION_CONFIG_FILE = $previousSessionConfigFile }
    }
    Start-Sleep -Seconds 2
    if ($bridge.HasExited) { throw 'CV bridge exited during startup; inspect bridge logs.' }
    $startedProcesses = @($backend,$fastapi,$frontend,$pipeline,$bridge) | Where-Object { $null -ne $_ }
    foreach($proc in $startedProcesses) { if($proc.HasExited) { throw "Service process $($proc.Id) exited during startup." } }
    [pscustomobject]@{Mode=$Mode;StartedAt=(Get-Date).ToString('o');LeasePath=$lease;Logs=$logs;Processes=@($entries)} | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $StateFile -Encoding UTF8
    Write-Host "Local infrastructure ready ($Mode mode). No patient session was created. Logs: $logs"
    if (-not $NoBrowser) {
        if ($Mode -eq 'Local') { Start-Process 'http://127.0.0.1:5173' }
        else { Start-Process $DashboardUrl }
    }
    Write-Host 'Use stop-face-eye.ps1 for graceful shutdown. Leave this window open for status; child logs remain in the logs folder.'
} catch {
    Stop-Owned $entries.ToArray()
    throw
}
