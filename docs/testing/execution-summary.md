# Automated execution summary

## Retained formal run

The execution evidence captured on **3 December 2026 UTC** records 61 Node backend tests: **60 passed, one skipped**, with no failures. Four guarded Python launcher tests passed. The React/Vite production build passed. The [formal case register](test-cases.csv), [individual result ledger](tests/results.json), [backend TAP output](tests/backend.stdout.txt) and [launcher result ledger](tests/launcher-results.json) retain the named outcomes and case durations from that run. Synthetic test address literals are removed in the public register; the private original remains local.

The skipped case is the opt-in isolated Atlas telemetry integration test. It was not enabled because it writes database records. Its skip does not establish live Atlas persistence. The passing bridge integration case uses real local HTTP and lease synchronization with fixture services; it does not include a camera, MongoDB or browser.

## Documentation-preparation verification

On **4 December 2026 (Asia/Kolkata)**, the application source remained unchanged while these checks were rerun:

| Command | Result | Boundary |
| --- | --- | --- |
| `npm test` in `web-backend/` | Exit 0; 60 passed, one opt-in Atlas case skipped, no failures. | Fixture and unit/integration tests; no production database write. |
| `npm run build` in `web-frontend/` | Exit 0; Vite production build completed. | Compilation, not a browser or camera test. |
| `python scripts/test_start_preserved_pipeline.py` | Exit 0; four tests passed. | Temporary-file preservation tests; no live camera launch. |

The fresh run confirmed the same outcome counts. The per-case elapsed times in the register are from the retained formal run and were not overwritten with this later verification. No manual acceptance outcome, whole-pipeline FPS or clinical accuracy is inferred from these checks.
