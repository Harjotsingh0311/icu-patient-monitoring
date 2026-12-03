# Face + Eye Web Backend — Phase I

This isolated Node.js + Express application complements, and does not replace, the original Python FastAPI prototype in `../backend/`. `main.py`, `backend_sender.py`, FastAPI endpoints, CV algorithms, L2CS-Net code, and model files remain unchanged. `logging_system/distress_logger.py` has a minimal fail-closed session-lease lookup so the existing patient reference follows the selected active session; it does not change CV calculations or log schemas. Separate Node sidecars bridge actual local FastAPI features and JPEG frames to this API.

## Requirements and local startup

Use Node.js 22 through 24 and npm, matching the declared `>=22 <25` engine range. From `web-backend/` in PowerShell:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
# Preserve any existing .env. Configure its MongoDB URI, JWT secret, and CV service token.
npm install
npm run dev
```

The API binds to `127.0.0.1:4000` by default and waits for MongoDB before listening. `GET /api/v1/health` reports API-process health, not Python connectivity. All v1 API responses use `Cache-Control: no-store, private`.

## Existing Python-to-web path (CV pipeline preserved)

The original `backend_sender.py` continues posting its existing feature dictionary to the original FastAPI route at `http://127.0.0.1:8000/api/face-eye/features`. FastAPI retains only its latest payload in process memory and exposes it at the matching GET route. The standalone Node forwarder polls that loopback GET endpoint, validates the returned dictionary, adds transport-only `schema_version`, `seq`, and radians metadata, then posts changed feature samples to Express using `CV_SERVICE_TOKEN` and `X-CV-Source-ID`.

Use the unified guarded startup from the project root. It obtains the run-specific lease path automatically and preserves existing research logs:

```powershell
.\start-face-eye.ps1              # Entire localhost stack
.\start-face-eye.ps1 -Mode Cloud  # Local CV services with hosted API
.\stop-face-eye.ps1
```

See the root README for dependencies and the ignored local/cloud configuration files. Never run `main.py` directly over existing research records.

`telemetry:forwarder` and `video:forwarder` remain available for focused troubleshooting, but do not run either alongside `cv:bridge`; that would create duplicate relay attempts.

The authenticated local session-config sync polls the open cloud session for the configured CV source and writes a short-lived `outputs/active_patient.json` lease. `DistressLogger` reads that lease and uses the selected patient reference in the existing CSV subject field and telemetry payload. With no valid lease—including before the first lease arrives—it sends no telemetry and writes an empty subject field; it does not fall back to `P001`. Start the sidecar and verify the active lease has updated before running the Python pipeline. Set the same `FACE_EYE_CV_SOURCE_ID` on the user-created session and both sidecars. For a hosted API, configure `FACE_EYE_API_BASE` to an HTTPS origin and set the same CV service token on the hosted API and local sidecars. Never expose the unauthenticated legacy FastAPI service to the public internet.

Before starting the bridge, create/select an active patient and start that patient's session in the dashboard using the same source ID. When the session ends, the lease becomes inactive, so the preserved Python logger stops sending patient-associated telemetry. No session is created from incoming camera data.

The feature sidecar polls every 250 ms by default, forwards changed feature values at up to 2 Hz, and bypasses the ordinary sampling interval for episode-flag transitions it observes. It rejects stale feature samples, backs off on transient API failures, and cannot recover transitions lost by FastAPI's latest-value store. The separate video sidecar polls the existing loopback JPEG endpoint and sends a changed frame over HTTPS (or loopback HTTP in local development) to the CV-token-protected API. It compares frame hashes; an unchanged image is not resent, so a static scene may conservatively appear stale. Video frames are held in API-process memory only and are never persisted. The project defines no heartbeat or separate camera-health signal.

The original FastAPI handler prints each received feature dictionary; keep that console local and access-controlled. The original Python sender still makes its pre-existing synchronous request to local FastAPI. The logger may emit `0/0` gaze fallback values without a validity flag, so the UI withholds that ambiguous pair from live gaze cards and plots. The logger's only Python change is the fail-closed patient-session lease lookup; no CV algorithm, model, gaze output, episode calculation, or camera code was changed.

## API

- `GET /api/v1/health` — API-process health only.
- `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, and `POST /api/v1/auth/logout` — user authentication.
- `POST /api/v1/auth/register` — administrator-only account creation; public self-registration is disabled.
- `GET /api/v1/auth/users` — administrator-only list of up to 200 active accounts; no password fields are returned.
- `GET /api/v1/auth/staff-directory` — names and roles for active doctor/nurse accounts; accessible to administrators, doctors, and nurses for assignment details.
- `GET /api/v1/patients` and `GET /api/v1/patients/:patientId` — administrator list/detail or assigned doctor/nurse access.
- `POST /api/v1/patients` — admin/doctor create; `PATCH /api/v1/patients/:patientId` — admin or assigned doctor update, including staff assignment.
- `DELETE /api/v1/patients/:patientId` — administrator-only soft archive; history is retained.
- `GET /api/v1/patients/:patientId/live` — assigned doctor/nurse read of the open session, latest validated state, and feature freshness.
- `GET, POST /api/v1/patients/:patientId/sessions` — assigned doctor/nurse list or start.
- `GET, PATCH /api/v1/sessions/:sessionId` — assigned doctor/nurse read or end.
- `GET /api/v1/sessions/:sessionId/video/latest` — assigned doctor/nurse read of the latest fresh in-memory JPEG frame.
- `GET /api/v1/sessions/:sessionId/history?from=&to=&limit=&cursor=` — bounded cursor-paginated persisted telemetry samples.
- `GET /api/v1/sessions/:sessionId/events?from=&to=&limit=&cursor=` — bounded cursor-paginated event intervals, filtered by event start time.
- `GET /api/v1/sessions/:sessionId/summary?from=&to=` — persisted-sample count, first/last capture, per-index mean/min/max, and event counts.
- `POST /api/v1/face-eye/features` — CV-service-only ingress for actual feature payloads.
- `POST /api/v1/face-eye/video/frame` — CV-service-only JPEG frame ingress; validates source session and size.

History and summary routes require an authenticated doctor/nurse assigned to the session's patient. Date ranges are ISO timestamps, page size is capped at 100, and unknown query fields are rejected. Summary values aggregate records actually stored by the API; they do not impute missing measurements. The frontend CSV is a session summary of persisted aggregates and event counts, not a raw-frame export or a complete per-frame log.

Feature ingestion requires an active patient and an open session matching `patient_id` and `X-CV-Source-ID`; it returns `409 NO_ACTIVE_SESSION` rather than creating a session. Session status and freshness are derived from actual feature payload arrivals. Video ingress associates frames with the single open session for the configured CV source; reads additionally require an authenticated doctor/nurse assigned to that session's patient. Camera availability, face-tracker status, and FPS are not reported because the pipeline has no such separate health signal.

## Frontend features and role boundaries

The React app provides a public landing page, login, live monitoring, patient records, historical charts/events/session summary export, and administrator account creation/listing. Tokens are held in page memory only. Administrators manage accounts and patient records but are redirected away from clinical live/history pages. Doctors can manage assigned patients and view live/history data. Nurses can read assigned patient records, operate assigned sessions, and view history. Family-limited summaries are not implemented because no released-summary fields exist in the current data model.

Patient records collect only a reference, alias/display name, age, admission date, optional admission reason, assigned doctor/nurses, and bed label. The patient reference is immutable after creation because it must match the existing pipeline's `patient_id`. Patient archive uses the existing soft-delete endpoint; the UI asks for confirmation. User disabling, password resets, audit-log pages, family views, and raw snapshot export remain unimplemented.

## Models, tests, and retention

Models cover users, patients, sessions, sampled telemetry, latest state, and the five existing pipeline episode types. Run `npm test` for current verification. The Atlas integration test is opt-in; ordinary unit/integration tests do not prove live Atlas or camera operation.

Automatic index synchronization is disabled. The source model no longer declares a telemetry TTL index. An index already created in Atlas is independent of source changes and may continue expiring records until reviewed and removed. A manual-only `npm run db:remove-telemetry-ttl` command is provided; inspect the target database and confirm its index before running it. Neither that migration nor `npm run db:indexes` has been run. No administrator bootstrap, patient/session/telemetry/event write, or valid telemetry-ingestion request was performed during implementation.

## Environment variables

- `HOST`, `PORT`, `CORS_ORIGINS` — API listener and browser origins.
- `TRUST_PROXY_HOPS` — defaults to `0`; set only to a verified reverse-proxy hop count (the Render template uses `1`).
- `MONGODB_URI`, `JWT_SECRET` — database connection and user-token secret; local values belong only in ignored `.env`.
- `CV_SERVICE_TOKEN` — random 32+ character token shared by this API and the local Node forwarder.
- `LEGACY_FASTAPI_FEATURES_URL` — loopback GET source, default `http://127.0.0.1:8000/api/face-eye/features`.
- `LEGACY_FASTAPI_VIDEO_URL` — loopback GET source for the existing JPEG endpoint, default `http://127.0.0.1:8000/api/stream/face`.
- `FACE_EYE_API_BASE` — local API origin or remote HTTPS origin for the forwarder.
- `FACE_EYE_CV_SOURCE_ID` — must match the monitoring session source ID.
- `FACE_EYE_MAX_HZ` — ordinary forwarding sample limit, default 2 Hz; observed episode transitions bypass it.
- `FACE_EYE_FORWARDER_POLL_MS` — local poll interval, default 250 ms.
- `FACE_EYE_VIDEO_POLL_MS` — local frame poll interval, default 250 ms.
- `FACE_EYE_SESSION_CONFIG_FILE` — optional local path override for the short-lived patient/session lease; default is the project `outputs/active_patient.json` file.
- `TELEMETRY_HISTORY_INTERVAL_MS`, `SESSION_OFFLINE_AFTER_SECONDS`, `LIVE_FRESHNESS_SECONDS` — history sampling, session offline threshold, and independent feature freshness.


## Non-blocking integration limitation

The unmodified Python `send_to_backend()` still performs a synchronous HTTP POST to loopback FastAPI from the per-tracked-frame logging path, with a one-second request timeout. The Node sidecar's separate remote retries do not block inference, but they cannot remove that existing local request wait if FastAPI stalls. Without approval to change the original Python sender, strict non-blocking inference on local FastAPI failures is not guaranteed.
