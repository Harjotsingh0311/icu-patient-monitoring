# Experimental results and protocols

This public folder contains anonymized **derived summaries and plots**, plus a synthetic-image component benchmark. Original CSV/JSONL research runs, source-path mappings, frames and patient information remain local.

## Retained observations

Six guarded run pairs produced 4,533 CSV observations and 149 JSONL snapshots. The observed logging cadence was 5.99–6.55 rows/s across those runs. This is **not inference FPS** or a patient-level performance measure. The aliases R01–R06 do not establish six independent participants. The [run summary](run-summary.csv), [metric summary](metric-summary.csv) and [across-run summary](across-run-summary.csv) are descriptive aggregates, not diagnostic results.

| Graph | Vector PDF | Editable SVG | Preview |
| --- | --- | --- | --- |
| Logging cadence | [PDF](logging-cadence.pdf) | [SVG](logging-cadence.svg) | [PNG](logging-cadence.png) |
| Logging intervals | [PDF](logging-intervals.pdf) | [SVG](logging-intervals.svg) | [PNG](logging-intervals.png) |
| Index medians | [PDF](index-medians.pdf) | [SVG](index-medians.svg) | [PNG](index-medians.png) |
| Global index trajectories | [PDF](global-index-trajectories.pdf) | [SVG](global-index-trajectories.svg) | [PNG](global-index-trajectories.png) |

The L2CS/PyTorch CPU component benchmark used a synthetic constant-zero image, 30 warm-up calls and 300 measured calls. It recorded 4.22 serial calls/s, mean 237.02 ms and p95 424.64 ms per `GazeEstimator.estimate` call on one Windows machine. It excludes camera acquisition, other feature calculations, transport and browser paint. See the [benchmark record](l2cs-benchmark.json), [per-call samples](l2cs-inference-samples.csv) and [timing graph](l2cs-inference.pdf) ([editable SVG](l2cs-inference.svg), [PNG](l2cs-inference.png)).

## Work still requiring measurement

The [experimental protocol](experimental-protocol.md) specifies reproducible procedures for full-pipeline FPS, processing latency, CPU/RAM trends, local/cloud delay, video and telemetry delivery, and a continuous ten-minute session. Those measurements were not completed in the retained evidence. No clinical accuracy, sensitivity or diagnostic suitability is claimed. The [final report](../academic/final-project-report-public.pdf) separates measured outcomes from pending experiments.
