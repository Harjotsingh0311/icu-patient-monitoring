# Face + Eye Web Application — Phase I Status

## Separation and preservation

The web applications live in `web-frontend/` (React, Vite, Tailwind, React Router) and `web-backend/` (Node.js, Express, MongoDB/Mongoose). The original `main.py`, `backend_sender.py`, FastAPI feature/video endpoints, CV algorithms, L2CS-Net code, and model files were preserved. `logging_system/distress_logger.py` has one small session-identity lease lookup so the existing subject field can match the selected patient; it does not change calculations or log formats. The backup directory was not modified. The ignored backend `.env` remains excluded from Git; secrets were not printed.

## Actual telemetry path and limits

The original sender continues posting its feature dictionary to the legacy FastAPI process on loopback port 8000. FastAPI retains only the latest feature dictionary in process memory and exposes `GET /api/face-eye/features`. The separate Node feature forwarder validates changed payloads, adds transport-only schema/sequence/radians metadata, and posts over authenticated transport to Express. A second Node sidecar polls the existing local JPEG endpoint and forwards changed, size-limited JPEG frames to authenticated Express ingress; the Python sender, FastAPI endpoints, camera pipeline and CV calculations were not changed. Remote API destinations must use HTTPS; the unauthenticated FastAPI source must remain bound to `127.0.0.1`.

Ordinary changed feature values are sampled at up to 2 Hz. The feature sidecar bypasses this interval for episode transitions it observes, rejects stale source snapshots, and expires stale retries. Because FastAPI exposes only its latest value, brief transitions between polls can be missed. No camera/FPS heartbeat or synthetic health state is generated; those signals remain unknown. The logger's `0/0` gaze fallback has no validity flag, so the dashboard withholds that ambiguous pair. The original FastAPI console can print payloads and must remain local and access-controlled. Video is served only as a fresh in-memory frame through a protected assigned-session route; it is not persisted.

## Implemented web functionality

- Bcrypt-backed user login, short-lived bearer JWTs, logout revocation, server-enforced role checks, and admin-provisioned accounts.
- Administrator-only active-account list and account creation. A names-and-roles-only directory supports doctor/nurse assignments.
- Assignment-scoped patient list/detail, minimum-field patient create/edit, nurse read-only access, admin soft archive, and staff assignment selection.
- Doctor/nurse session start, list, read, and close; real-data-only live dashboard with API/pipeline separation, explicit stale/unknown states, and confirmed session controls.
- Bounded assigned-session history/event routes, date filters, actual-record summary statistics, event counts, historical charts, and a summary CSV export.
- Public landing page, in-memory-authenticated route guards, responsive navigation, lazy-loaded historical charts, and a static six-route manifest.
- Router upgraded to 7.18.4 after npm audit found advisories on the previous version. Current frontend and backend audits report zero known vulnerabilities.

Administrators are kept away from clinical live/history routes. Family-limited summaries remain unimplemented because there are no released-summary fields in the current model. User disabling, password reset, audit-log UI, raw-snapshot export, rooms, tasks, medications, and clinical diagnosis are not implemented.

## Deployment preparation — not deployed

A root `render.yaml` now describes a manual-review-only Render Node service using the `web-backend` root directory, a free prototype plan, secret placeholders, and automatic redeploys disabled. `web-frontend/vercel.json` provides the SPA fallback for direct route navigation. Neither file creates a service by itself. `DEPLOYMENT.md` records required public origins, secret handling, Atlas network review, and the free-plan/clinical-use limitations. No Render or Vercel project was connected, no service was created, and no deployment or billing action was performed.

## Verification recorded for an earlier source revision

- Backend: `npm test` — 45 tests passed, 0 failed; Node syntax checks passed.
- Frontend: production build passed after the router security update; history charts, patient management, and account screens compile as lazy chunks.
- Vite: direct requests to all six SPA paths returned 200, the route manifest was served and parsed, and page modules were transformed.
- Express: temporary local smoke checks confirmed health startup, no-store headers, and 401 responses for unauthenticated user/staff directory, patient, history, event, and summary reads.
- Security: `npm audit` reported 0 vulnerabilities for both frontend and backend after the router update.
- Git: the protected original source paths are clean; `.env` remains ignored.

These checks did not create accounts, patients, sessions, telemetry, events, or Mongo indexes. The bootstrap administrator command was not run. The Windows Python launcher reported that no Python 3 interpreter was installed in that prior environment, and the local FastAPI port 8000 was not reachable. The sidecar was therefore not exercised against a running pipeline; no camera-to-browser end-to-end session or authenticated Atlas data workflow was verified. The local browser was unavailable for interaction-level testing.

## Next steps

Remaining work requires choosing deployment region and plan, connecting provider projects, and arranging an isolated test database and Python runtime for real integration checks. These choices can affect costs, network exposure, or database contents and have not been made. No public deployment has been performed. This prototype has not been validated for clinical use.


## Repository audit notes

- The existing tracked `README.md` modification replaces the original 419-line project README with a short title and description. This was already present before the current audit; it was inspected and preserved unchanged.
- The root now ignores `.env` and `.env.*` at any directory depth while unignoring `.env.example` templates. The root `.env` is absent; `web-backend/.env` exists and is ignored. No dotenv files are tracked.
- A pattern scan of tracked text files found no likely MongoDB URIs, private-key blocks, or long JWT/CV-token assignments. This is a heuristic check, not a proof that every possible secret is absent; local `.env` values were not read or printed.


## Current telemetry audit addendum

The existing logger's feature POST includes a patient reference and Unix capture time, distress indices, behavior state, face confidence, gaze measurements, and episode flags. The lease integration supplies the selected patient reference only while the local lease is valid; invalid or expired leases fail closed. CV calculations remain untouched. The sidecar forwards only the actual latest feature payload exposed by FastAPI, not CSV/JSONL contents, and cannot forward fields omitted by that payload. No synthetic feature values are generated.

The camera's configured FPS is not a verified processing rate. The original Python logger's POST remains synchronous and a stalled local FastAPI service can delay inference. FastAPI retains only its latest feature object, so the Node sidecar's polling may miss intermediate values or short transitions. The local sidecar relays actual JPEG frames to authenticated backend ingress; frames are held in memory only, not written to telemetry records. The dashboard requests frames through a protected assigned-session endpoint and clears them on stale responses, request failures, and timeouts; ended-session reads are denied. Video and patient association have not been verified end to end.

The prior test results in this document refer to an earlier source revision and do not validate the latest edits. PowerShell process creation failed in the current session; current Git status, CSV backup existence, syntax checks, tests, builds, and application behavior are unverified. No database-backed operation, migration, bootstrap, Python pipeline, or camera test was run in this continuation.


Before any local camera test, note that the original `DistressLogger` opens `outputs/distress_log.csv` in write mode at initialization (truncating its prior contents) while opening the JSONL file in append mode. This audit did not start `main.py` or the camera. Preserve or back up the CSV, or obtain approval for a safe logging-path change, before running the pipeline against this existing output folder.

## Follow-up source corrections (2026-11-29)

The heartbeat route/schema/controller and heartbeat-only UI status were removed; freshness relies on actual feature timestamps. The telemetry model no longer declares TTL expiration. The manual-only `npm run db:remove-telemetry-ttl` migration drops only the named TTL index and does not delete documents; it has not been run, and any existing Atlas TTL index still needs manual review. A local video relay and expiring patient-session lease are present in source but require review and end-to-end verification. `logging_system/distress_logger.py` was minimally changed to associate existing patient fields with a valid selected-patient lease; algorithms, camera behavior, and log schemas were not intentionally changed. Current Git status, CSV backup existence, static checks, tests, and builds remain unverified. Do not run the pipeline until the existing CSV backup is confirmed, because logger initialization opens the CSV in write mode and may truncate it. See [MANUAL_TESTING.md](MANUAL_TESTING.md) for cautious Windows test steps; it explicitly defers camera execution until the CSV backup is confirmed.
