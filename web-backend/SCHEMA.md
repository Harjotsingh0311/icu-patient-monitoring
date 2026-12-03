# Telemetry schema and source notes

This document distinguishes values emitted by the existing Python pipeline from metadata added by the separate Node sidecar. The Node API stores validated feature snapshots, latest session state, and episode transitions. It does not store raw video.

## Existing feature payload source

The unmodified `logging_system/distress_logger.py` builds `backend_payload` and calls the unmodified `backend_sender.send_to_backend()`. The original sender posts that dictionary to the loopback FastAPI `/api/face-eye/features` route. `backend/main.py` stores only the most recent dictionary in an in-memory `face_eye_data` variable and exposes it through `GET /api/face-eye/features`. The sidecar polls this local read endpoint and forwards changed values; it does not read or alter CSV/JSONL files.

| Wire field | Actual source and meaning | Handling / limitation |
|---|---|---|
| `patient_id` | `DistressLogger.subject_id`; currently default `P001` | Must match an active Node patient reference |
| `timestamp_unix` | `time.time()` captured in `log_frame()` | Unix seconds; stored as UTC `Date` plus original value |
| `global_distress` | `ClinicalIndices.global_distress` | 0–100 algorithm-generated index; not a diagnosis |
| `pain_index`, `fear_index`, `fatigue_index`, `agitation_index`, `tension_index`, `respiratory_index` | Corresponding `ClinicalIndices` values | 0–100; respiratory index is a visual proxy, not measured respiration |
| `behavior_state` | Existing state selected in `main.py` and passed to the logger | One of the accepted states; preserved as emitted |
| `gaze_yaw`, `gaze_pitch` | Existing L2CS adapter outputs passed to the logger | Radians; logger defaults both function arguments to 0.0, so a 0/0 pair cannot be distinguished from a missing-gaze fallback using this legacy payload alone |
| `gaze_variance`, `fixation_duration`, `recent_saccades`, `eye_contact_ratio` | Corresponding `GazeTracker.update()` outputs | The logger emits zero fallbacks when `gaze_data` is absent; no explicit validity flag is included |
| `face_confidence` | `ConfidenceResult.overall` | Feature-quality score in [0, 1], not confidence in clinical interpretation |
| `episode_pain`, `episode_agitation`, `episode_fatigue`, `episode_fear`, `episode_eye_closure` | Existing active episode membership | Boolean pipeline state; backend derives transitions, not diagnoses |

The local CSV also contains fields such as `baseline_ready`, but the `backend_payload` sent to legacy FastAPI does not include that field. The sidecar does not infer or add it. The original JSONL record is emitted only at the configured flush cadence and does not include gaze angles; it is not used by this sidecar.

## Sidecar transport metadata and limitations

The sidecar validates the local FastAPI response against the same feature schema, then adds `schema_version: "1.1"`, an increasing transport sequence for deduplication, and `units.gaze_angles: "radians"`. The sequence is integration metadata, not a pipeline measurement. CV source identity is sent in `X-CV-Source-ID`; no session ID is inferred. `patient_id` comes from the actual legacy payload.

Only changed feature payloads are posted. Ordinary values are sampled up to 2 Hz; an episode flag transition bypasses that interval if polling observes it. The sidecar rejects source payloads older than `LIVE_FRESHNESS_SECONDS` and expires pending retries at that cutoff so cached FastAPI state is not freshly re-stamped after a restart. Since the legacy FastAPI stores only its latest payload in memory, a short state transition occurring entirely between polls can still be lost; this is not a durable queue.

The sidecar sends no heartbeat because the existing feature payload lacks verified `camera_state`, FPS, baseline status, and pipeline status. Consequently, the live view keeps those items unknown. Feature ingestion may still establish recent data/session activity. The backend does not infer `faceDetected` from feature arrival.

The legacy logger can emit `gaze_yaw: 0` and `gaze_pitch: 0` when no gaze measurement is available, while a true near-zero output is also possible. The sidecar preserves actual wire values; the UI withholds the exact 0/0 pair from gaze cards/plot and explains why. It cannot recover a validity flag that the original payload does not contain. The source files remain unchanged.

Both Node telemetry endpoints require the separate `CV_SERVICE_TOKEN` bearer credential and `X-CV-Source-ID`. The sidecar reads the legacy FastAPI only over loopback HTTP; remote API targets must use HTTPS. The legacy FastAPI itself has no authentication and prints incoming feature payloads, so it must remain local and its console must be protected. The sidecar never sends frames to Node or MongoDB.

## Collections and live reads

- `users`: display name, normalized unique email, bcrypt hash, role, active/disabled state, and `tokenVersion` for user-token revocation.
- `patients`: minimal reference/name/age/admission/assignment/bed fields, archive status/time, and creator/updater audit fields. Admin DELETE soft-archives; no hard delete is implemented.
- `monitoring_sessions`: patient, start/end actor, CV source ID, timestamps, active/offline/ended status, last payload/heartbeat time, schema/pipeline versions, and baseline-ready flag.
- `face_eye_snapshots`: validated feature payload, capture/receive times, optional sequence, schema version and gaze units. The first sample, at most one ordinary sample per second, and observed episode transitions are persisted. TTL index is declared but not applied.
- `latest_states`: one latest feature/heartbeat state per session. `snapshotReceivedAt` is updated by feature payloads; `lastHeartbeatAt` only by explicit heartbeats. No video is stored, and face/camera fields are not inferred from a feature payload.
- `monitoring_events`: active/completed intervals for only PAIN, AGITATION, FATIGUE, FEAR, and EYE_CLOSURE. `peakValue` is omitted for eye-closure because no corresponding score is supplied.

`GET /api/v1/patients/:patientId/live` is restricted to authenticated assigned doctors/nurses. It returns the open session or `activeSession: null` and the latest state or `latestState: null`, without synthetic fallback values. Session status is derived from recent feature or explicit heartbeat arrivals (`SESSION_OFFLINE_AFTER_SECONDS`, default 30); snapshot age uses the source capture timestamp when present and is independent of heartbeat age (`LIVE_FRESHNESS_SECONDS`, default 5). The API applies `Cache-Control: no-store, private` to v1 responses.

## Index and persistence safety

Mongoose automatic index creation is disabled. The explicit `npm run db:indexes` command creates declared indexes and includes a TTL on snapshot `receivedAt` (default 30 days, configurable 1–3650 days). It has not been run. TTL creation can expire existing telemetry and requires retention review. No user, patient, session, telemetry, event or latest-state records were written; persistence and live reads remain unverified against an isolated database.

## Validation

Database-free Node tests cover source payload validation, service-token behavior, deduplication/sampling policies, event mappings, offline/freshness rules, and sidecar transformations. The sidecar has not been run against a live legacy FastAPI process in this environment. Python/camera tests were not run because a Python interpreter is unavailable in the task execution environment.


## Historical queries and report scope

The assigned-session endpoints are `GET /api/v1/sessions/:sessionId/history`, `/events`, and `/summary`. The history and event routes accept optional ISO `from`/`to` bounds and a maximum page size of 100. Their opaque base64url cursor encodes a timestamp and MongoDB ObjectId used for stable descending pagination. History timestamps come from the source `capturedAt`; events are filtered by their `startedAt` timestamp. All routes require authenticated doctor/nurse access to the session's assigned patient and return no-store responses.

The summary endpoint aggregates persisted snapshot documents only. For each of the existing pipeline index fields it returns count, first/last capture time, mean, minimum and maximum, and it separately counts intervals for the five supported event flags. Missing metric values remain null; no value is interpolated or generated. The browser CSV is a compact session-summary export with the stored sample count, ranges, metric aggregates and event counts. It is not a complete raw-snapshot export and contains no video frames.

The admin-only `GET /api/v1/auth/users` returns at most 200 active account records without password fields. `GET /api/v1/auth/staff-directory` returns only active doctor/nurse IDs, display names and roles to authenticated administrators, doctors and nurses. These directory endpoints support account listing and patient assignments; neither exposes password hashes or database credentials.

No live Mongo-backed history query or write was exercised during this phase. Query validation, bounded page size and date-range rules are covered by unit tests; API access smoke checks used unauthenticated requests and observed 401 responses before any patient/session query.
