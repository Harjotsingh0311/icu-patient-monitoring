# Reproducible performance experiments

All procedures below are planned and unexecuted. They require an operator-controlled camera run or an isolated test deployment. Use the frozen revision, the guarded launcher and synthetic patient records. A consenting operator must approve their camera image being transmitted, control start/end, and authorize any test database writes. No procedure requires production source changes.

## Common recording sheet

Record experiment ID, operator pseudonym, consent reference, date/time with zone, full Git SHA, Python/Node/package versions, CPU/GPU, RAM, operating system, power mode, camera resolution and requested rate, model file hashes, local/cloud mode, network type and clock offsets. Record sample counts, warm-up policy, missing observations, failures, interruptions and exclusions. Capture a fresh source/data hash manifest before and after. Keep raw material private. Use experiment-specific output files and preserve the original six runs.

For each comparison use the same scene, lighting, distance, camera settings, pipeline, host and observation duration. Alternate local and cloud order over at least three independent runs per mode. Record all runs, including failures. A three-run comparison is a pilot; report the sample size explicitly. Do not pool adjacent frames as independent participants.

## EXP-01 Inference FPS

The local-only synthetic component baseline is complete: the evaluation package timed 300 `GazeEstimator.estimate` calls after 30 warm-ups using a zero-filled 640×480×3 uint8 image. It used the frozen CPU L2CS/PyTorch path and retained the per-call duration, `.pkl` weight hash, runtime versions and process memory; it did not save model outputs or input frames. See `evaluation/EXP-01/`. This is a component timing, not camera inference FPS. A separate face-input run would require a consenting operator and should retain hashes/timing only. The current estimator in `eye/gaze_estimator.py` is configured for CPU and loads `models/L2CSNet_gaze360.pkl`; it does not use the ONNX artifacts.

For serial component throughput, calls/second = timed calls / summed measured call seconds. Report median, p95, minimum, maximum and run-level mean. Define whether preprocessing is included. The saved synthetic result includes the work in `GazeEstimator.estimate` and is not a per-camera-frame performance claim. Full pipeline throughput is measured separately by the frozen profiler. Its timer starts after camera acquisition and includes processing plus synchronous frame forwarding before display/key handling; use that explicitly bounded metric if reporting full-pipeline FPS. Frame requests at 30 FPS and CSV row cadence cannot substitute for a measured inference count.

Sources — eye/gaze_estimator.py, l2cs/pipeline.py:126–161, main.py:438–459, utils/profiler.py.

## EXP-02 Processing latency

**Participation required** for controlled input and a new guarded run. Retain the pipeline's console profiler output for three runs of at least five minutes after a stated warm-up. Record each stage and the number of processed observations. The current reporter provides means per reporting window; those means cannot recover per-frame p95. For a per-frame distribution, an external benchmark harness must time calls into the frozen components and emit its own sidecar CSV. Review that harness before collecting new results.

Define latency endpoints precisely, for example immediately before face detection to completion of derived features. Report local feature-post time separately because the sender is synchronous. Do not sum profiler rows labelled Clinical as though each describes the same distinct stage. Use the source-defined total only with its documented exclusions.

Sources — main.py:326–459, backend_sender.py:23, utils/profiler.py.

## EXP-03 CPU and RAM utilization

**Participation required** to identify the process IDs of the operator's test run. Record a two-minute idle baseline and a ten-minute active run at one-second sampling. Include Python, local FastAPI and bridge processes individually. For localhost mode also include Express and Vite. Use explicit process IDs and avoid process command lines because they can contain configuration values.

```powershell
$ProcessIds = @(1234, 5678) # Replace with this test run's verified process IDs
$Samples = for ($i = 0; $i -lt 600; $i++) {
    foreach ($ProcessId in $ProcessIds) {
        $Process = Get-Process -Id $ProcessId -ErrorAction SilentlyContinue
        if ($Process) {
            [pscustomobject]@{
                UTC = [DateTime]::UtcNow.ToString('o')
                PID = $Process.Id
                CpuSeconds = $Process.CPU
                WorkingSetBytes = $Process.WorkingSet64
                PrivateBytes = $Process.PrivateMemorySize64
            }
        }
    }
    Start-Sleep -Seconds 1
}
$Samples | Export-Csv -NoTypeInformation -LiteralPath '.\cpu-ram-new-experiment.csv'
```

Run from a new private experiment directory. CPU fraction = delta cumulative CPU seconds / actual elapsed sample seconds. Multiply by 100 for percentage of one logical core, or divide additionally by logical processor count for whole-machine-normalized utilization. State which convention is used. Report median, p95 and peak memory, separately for working set and private bytes. Missing/exited processes must remain visible in the experiment log. Render resource use requires provider metrics or an equivalent instrumented test host; local process samples cannot measure it.

## EXP-04 Local versus cloud latency

**Participation required** for matched local/cloud sessions and clock checks. Use start-face-eye.ps1 -Mode Local and -Mode Cloud in separate controlled runs against isolated test databases. Keep source and subject conditions fixed. Record workstation and browser clock offsets using the same clock reference before/after each run. Large or changing offsets invalidate cross-host differences.

The prepared metadata observer records sanitized live response statuses, browser request-to-response-header duration, `snapshotCapturedAt` and `snapshotReceivedAt`. It does not capture browser render/paint time or individual metric values. Browser request-to-header latency is on one clock and needs no cross-host correction. A `snapshotReceivedAt − snapshotCapturedAt` difference can be computed only with the source's timestamp semantics stated; it is not capture-to-render latency, and capture time is assigned during logging rather than at camera exposure. The guided pilot compares these browser timings and observed update cadence only. Three runs per mode, at least five minutes each, remain the stronger repeatable design. The browser observer cannot calculate acceptance-to-persistence loss or end-to-render latency.

Sources — logging_system/distress_logger.py:130; web-backend/src/models/telemetry-record.model.js; web-frontend/src/App.jsx; start-face-eye.ps1.

## EXP-05 Video delivery rate

**Participation required** for consented camera streaming. Observe one authenticated isolated test session. The prepared browser observer records successful/error JPEG responses, response-header duration and exposed `x-frame-received-at` changes. Report successful responses and distinct frame-receipt-header changes per active minute, plus intervals and status codes. It intentionally does not retain JPEG bodies or compute image hashes, so it cannot prove distinct pixel content or full-body/display-paint latency. This is a browser preview delivery measure, not the local bridge's raw FPS. The dashboard polls approximately once per second; keep the window and denominator explicit.

Sources — web-frontend/src/components/LiveDashboard.jsx:74–118; web-backend/src/controllers/video.controller.js; web-backend/src/services/localVideoForwarder.js.

## EXP-06 Telemetry delivery reliability

**Participation required** for an isolated database and explicit approval of test writes. The browser observer can report live polling responses, status codes and distinct latest-snapshot timestamp changes per minute. It cannot count source samples, bridge sends/acks, database persistence or telemetry loss; the source endpoint retains latest state and history is deliberately sampled. Do not describe dashboard snapshot changes as per-sample delivery reliability. For full source→bridge→accepted→persisted denominators, use the opt-in Atlas integration test and sanitized server-side test receipts after separate approval. Count stale/identity rejects and 409/429/5xx separately. Do not replay old real patient data as current.

Run the opt-in Atlas test only after configuring a dedicated disposable test database and reviewing the test's database-name safeguards. The current package retains its skipped result. Capture raw TAP and clean up only records created by that test according to the existing test teardown. Check duplicate sequence handling, a closure/upload race and patient/session switching. No production Atlas permission changes are required by this protocol.

Sources — web-backend/test/telemetry-atlas-integration.test.js, web-backend/src/controllers/telemetry.controller.js, web-backend/src/services/localFastApiForwarder.js.

## EXP-07 Continuous session stability

The full proposed endurance test remains a supervised 30-minute run with five explicit start/end cycles using synthetic records. The guided final-evaluation pilot shortens the continuous session to 10 minutes for efficiency, then completes four short additional cycles (five closures total). Label this as a 10-minute pilot, not completion of the 30-minute endurance protocol. Record time to first valid metric/video, observed update gaps, errors, memory trend, one-click closure, dashboard inactive state, and continued local logging after closure. Stop normally so the logger finalizes output. Test another physical subject in a separate guarded run to avoid carrying baseline and temporal state across people.

Repeat with a temporary network disconnect, camera unplug/reconnect and browser refresh only in an approved test setting. Record recovery behavior and any manual restart. A session with unavailable observations is a measured outage. Do not infer clinical stability from software continuity.

Sources — main.py:107–120; web-frontend/src/App.jsx:195–219; web-backend/src/services/localSessionConfigSync.js; scripts/start_preserved_pipeline.py; stop-face-eye.ps1.

## Results template

For every EXP ID record planned method, actual deviations, raw evidence paths/hashes, n, exclusions, start/end time, measured values/units, uncertainty, interpretation and limitations. The synthetic CPU L2CS component baseline in EXP-01 is complete and stored under `evaluation/EXP-01/`. Camera-based inference, full-pipeline timing, process utilization, local/cloud comparison, browser video/telemetry delivery and continuous-session experiments remain **pending operator participation**. No experimental measure supports clinical-accuracy claims.
