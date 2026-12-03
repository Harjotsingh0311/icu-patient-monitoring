# Backend source layout

`app.js` mounts auth, patient, session, and CV telemetry routes and applies no-store headers to v1 responses. `server.js` loads configuration, connects Mongoose, and starts Express. `db.js` disables automatic index creation so retention indexes are applied only through the explicit index command.

Authentication is in `routes/auth.routes.js`, `controllers/auth.controller.js`, `middleware/`, `validators/auth.schemas.js`, and `services/auth.service.js`. Passwords are bcrypt hashes; user tokens expire and logout revokes them through `tokenVersion`. Account creation and active-account listing require an administrator. The staff directory returns only names, IDs, and roles to permitted staff.

`routes/patient.routes.js` exposes assigned-scope patient workflows and the live-state read. `controllers/live.controller.js` returns the open session and actual latest feature/explicit-heartbeat state; feature freshness is separate from heartbeat freshness. `routes/session.routes.js` provides assigned-staff session workflows. `controllers/history.controller.js` serves bounded, assignment-scoped telemetry/event pagination and actual-record aggregates for session summaries.

`routes/telemetry.routes.js` exposes service-token-authenticated feature and heartbeat ingress. `controllers/telemetry.controller.js` validates source fields, matches an already-open patient/source session, handles sequence deduplication, samples history, maintains `LatestState`, and creates/completes only the five supported episode types. It does not infer heartbeat or face status from feature arrival.

`services/localFastApiForwarder.js` is a standalone, testable Node sidecar. `scripts/pollLocalFastApi.js` loads `.env` and starts it via `npm run telemetry:forwarder`. It polls the unmodified legacy FastAPI loopback GET `/api/face-eye/features`, validates changed payloads, adds transport metadata, and posts to the Node API. It sends no heartbeat or video and does not read or write pipeline files. Keep the unauthenticated legacy FastAPI process on loopback; its current handler also prints received payloads.

`models/` contains User, Patient, MonitoringSession, TelemetryRecord, MonitoringEvent, and LatestState. `scripts/createIndexes.js` applies declared indexes, including a configurable TTL, only when explicitly invoked. Node tests run without Atlas and do not test the original Python process or live FastAPI sidecar chain. The Phase I test suite currently has 45 passing database-free tests.
