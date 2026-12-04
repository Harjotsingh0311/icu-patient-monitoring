# Installation and deployment reference

This page summarizes the operating modes of the frozen project. The [root README](../../README.md), [manual testing guide](../../MANUAL_TESTING.md) and [deployed architecture](../../WEB_APP_ARCHITECTURE.md) contain the full prerequisites and current setup details. The [cloud deployment diagram](../diagrams/03-cloud-deployment.pdf) shows the service boundary.

## Local mode

Install the pinned Python dependencies in the `gaze` Conda environment and the locked Node dependencies in `web-backend/` and `web-frontend/`. From the repository root in Windows PowerShell 5.1 or 7:

```powershell
.\start-face-eye.ps1
```

This starts Express, local FastAPI, Vite, the guarded Python pipeline and the CV bridge. The launcher verifies research-log backups and creates a run-specific output directory. It does not create a patient monitoring session.

## Cloud dashboard with local camera processing

The React site runs on Vercel, Express on Render and persistent application records in MongoDB Atlas. The camera, protected Python CV pipeline, FastAPI and bridge stay on the local workstation. Configure the ignored `web-backend/.env.cloud` from its safe example; set `FACE_EYE_API_BASE` to the Render HTTPS origin and provide `CV_SERVICE_TOKEN` only through protected environment settings. Never place a service token in browser variables or this repository.

```powershell
.\start-face-eye.ps1 -Mode Cloud
```

Sign in to the hosted dashboard and start a session for the correct CV source. The bridge forwards fresh frames and telemetry only while it has a valid matching session lease. To stop only the processes created by the launcher:

```powershell
.\stop-face-eye.ps1
```

Stopping local services does not end a database monitoring session; use the dashboard's **End session** action separately. API health confirms process reachability, not camera readiness or an active patient session. Raw CSV/JSONL records and private camera footage remain local.
