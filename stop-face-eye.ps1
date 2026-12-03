$ErrorActionPreference = 'Stop'
$Root = 'C:\ICU monitoring\Face + Eye Module'
$StateDir = Join-Path $Root '.work\face-eye-startup'
$StateFile = Join-Path $StateDir 'processes.json'
if (-not (Test-Path -LiteralPath $StateFile)) { Write-Host 'FACE + EYE is not recorded as running.'; return }
$state=Get-Content -LiteralPath $StateFile -Raw | ConvertFrom-Json
$entries=@($state.Processes)
foreach($entry in $entries | Where-Object Name -eq 'bridge') { try { Stop-Process -Id ([int]$entry.Pid) -ErrorAction Stop; Write-Host 'CV bridge stopped.' } catch {} }
foreach($entry in $entries | Where-Object Name -eq 'pipeline') {
    $control=Join-Path $StateDir 'stop-pipeline.signal'
    New-Item -ItemType File -Path $control -Force | Out-Null
    try {
        $p=Get-Process -Id ([int]$entry.Pid) -ErrorAction Stop
        if(-not $p.WaitForExit(30000)) { throw 'Graceful pipeline shutdown timed out.' }
        Write-Host 'Python pipeline stopped gracefully; logger cleanup completed.'
    } catch [System.InvalidOperationException] {} catch { Write-Warning $_ }
}
foreach($name in @('frontend','fastapi','backend')) {
    foreach($entry in $entries | Where-Object Name -eq $name) {
        try { Stop-Process -Id ([int]$entry.Pid) -ErrorAction Stop; Write-Host "$name stopped." } catch {}
    }
}
Remove-Item -LiteralPath $StateFile -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath (Join-Path $StateDir 'lease-path.txt') -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath (Join-Path $StateDir 'stop-pipeline.signal') -Force -ErrorAction SilentlyContinue
Write-Host 'Database monitoring sessions were not ended.'
