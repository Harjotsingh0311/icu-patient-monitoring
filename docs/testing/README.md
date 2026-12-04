# Automated and manual testing evidence

The retained execution on 3 December 2026 UTC recorded **60 passed backend cases**, **four passed guarded-launcher cases** and **one skipped opt-in Atlas case**. The frontend production build also passed. These are prior execution records; publishing this folder does not rerun the tests. Individual runner-reported case times and outcomes are preserved in the public register.

| Evidence | File | Interpretation |
| --- | --- | --- |
| Formal register | [65 test cases](test-cases.csv) | Requirement IDs, preconditions, steps, expected and actual results, status and elapsed time. Synthetic address literals are redacted in this public copy. |
| Execution summary | [Summary and verification boundary](execution-summary.md) | Retained case run and fresh documentation-preparation checks. |
| Source assertions | [`web-backend/test/`](../../web-backend/test/) and [guarded-launcher tests](../../scripts/test_start_preserved_pipeline.py) | Executable fixtures and assertion order; the public register points to the specific source lines. |
| Individual results | [Results JSON](tests/results.json) | 64 passes and one skip, with case IDs and measured durations. |
| Backend runner output | [Backend stdout](tests/backend.stdout.txt) | Direct TAP evidence for the backend cases. |
| Launcher runner output | [Launcher results](tests/launcher-results.json) | Direct status and duration observations for the four launcher cases. |
| Manual acceptance | [Acceptance checklist](manual-acceptance.md) | Procedure only; no completed sign-off is claimed. |
| Requirements mapping | [Traceability matrix](../academic/requirements-traceability-public.csv) | Clause status and mapped test IDs. |

The Atlas integration case was skipped because it is opt-in and writes to a database. The passing bridge HTTP test uses fixture services and a real local lease/HTTP path; it does not by itself prove a live camera, MongoDB write or browser display. A successful frontend build proves compilation, not a complete live session. The private execution transcript and any machine-specific paths remain local.
