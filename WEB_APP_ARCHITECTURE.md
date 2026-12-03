# FACE + EYE — Deployed Architecture

## Services

The deployed React application runs at [icu-patient-monitoring-gamma.vercel.app](https://icu-patient-monitoring-gamma.vercel.app). The Express API runs at [icu-patient-monitoring.onrender.com](https://icu-patient-monitoring.onrender.com) and stores user, patient, session, event, and telemetry records in MongoDB Atlas.

The camera computer runs the original Python/OpenCV pipeline, L2CS-Net, the local FastAPI service, and a Node CV bridge. FastAPI binds to loopback. The bridge sends actual frames and telemetry over HTTPS to the hosted Express API when the authenticated source has a valid patient/session lease. The React dashboard reads assigned patient/session data through the API. Live JPEG video is held in API memory; telemetry history is persisted.

```mermaid
flowchart LR
  subgraph Local[Camera computer]
    Cam[RGB camera] --> CV[Python CV pipeline<br/>OpenCV + L2CS-Net]
    CV --> FastAPI[FastAPI<br/>127.0.0.1:8000]
    FastAPI --> Bridge[Node CV bridge<br/>session lease + forwarding]
  end
  Bridge -->|HTTPS, CV service token| API[Express API on Render]
  Browser[Doctor or nurse browser] -->|HTTPS| Web[React + Vite on Vercel]
  Web -->|HTTPS, user JWT| API
  API --> DB[(MongoDB Atlas)]
  FastAPI -. optional legacy local dashboard .-> Static[frontend/ static UI]
```

## Application boundaries

- `main.py`, `backend/`, and the root Python packages contain the local camera pipeline and FastAPI service. Preserve these import paths: the project imports them directly.
- `frontend/` is the legacy static dashboard served by `backend/main.py`; it is still a local runtime dependency.
- `web-frontend/` is the deployed React/Vite application.
- `web-backend/` is the deployed Express/Mongoose API and local Node CV bridge.
- `scripts/start_preserved_pipeline.py` verifies backups and creates a unique output directory before starting the existing pipeline.
- `start-face-eye.ps1` supports Local and Cloud modes; `stop-face-eye.ps1` stops only processes recorded by the launcher and does not close a database session.

## Data and operating limits

The CV bridge validates active session identity, source identity, and sample freshness. The dashboard displays actual pipeline values and represents missing or stale feeds as unavailable. There is no synthetic heartbeat, measured FPS signal, or clinical diagnosis. FastAPI exposes its latest feature value in memory, so intermediate values can be missed between polls. The legacy local FastAPI service is unauthenticated and must stay on loopback.

Research CSV/JSONL files, backups, run folders, private journals, and camera captures are not part of the deployed application. Historical copies may remain in earlier Git commits; Git history has not been rewritten. The required L2CS model artifacts remain in `models/` for local processing.

## Current verification

The latest repository synchronization verified 60 backend tests passing, one opt-in Atlas integration test skipped, the frontend production build passing, and four guarded-launcher tests passing. The public API health endpoint returned HTTP 200 and both Vercel `/` and `/login` returned the SPA shell. These checks do not prove that an authenticated patient session or camera feed is currently active.

## Deployment status

Production URLs and setup steps are documented in [README.md](README.md). Deployment resources are already connected; this file describes the present architecture and does not request or configure hosting changes. `render.yaml` is retained as the existing source-side manifest.

The project is a university research prototype, not a medical device or validated diagnostic system. Do not use its outputs as a substitute for professional clinical assessment.
