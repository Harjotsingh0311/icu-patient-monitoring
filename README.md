# FACE + EYE | ICU Monitoring Research Project

[![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)](web-frontend/package.json)
[![Vite](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)](web-frontend/package.json)
[![Node.js](https://img.shields.io/badge/Node.js-22%E2%80%9324-339933?logo=nodedotjs&logoColor=white)](web-backend/package.json)
[![Python](https://img.shields.io/badge/Python-3.10-3776ab?logo=python&logoColor=white)](requirements/windows.txt)
[![FastAPI](https://img.shields.io/badge/FastAPI-local-009688?logo=fastapi&logoColor=white)](backend/main.py)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47a248?logo=mongodb&logoColor=white)](web-backend/src/db.js)

**Live application:** [Open the FACE + EYE dashboard](https://icu-patient-monitoring-gamma.vercel.app) · [API health](https://icu-patient-monitoring.onrender.com/api/v1/health)

FACE + EYE combines the existing Python computer-vision research pipeline with a React clinical workspace. The Python algorithms and gaze model run on the local camera computer; the hosted web application provides authenticated patient, session, live-monitoring, and history views.

> Research and software-engineering prototype. It is not a diagnostic system, is not validated for clinical use, and must not replace clinical judgment.

## Architecture

```mermaid
flowchart LR
  subgraph Local[Camera computer]
    Camera[RGB camera] --> Pipeline[Python CV pipeline<br/>OpenCV + L2CS-Net]
    Pipeline --> FastAPI[FastAPI<br/>127.0.0.1:8000]
    FastAPI --> Bridge[Node CV bridge<br/>lease + fresh data]
  end
  Bridge -->|HTTPS, CV service token| API[Express API<br/>Render]
  Browser[Doctor / nurse browser] -->|HTTPS| Web[React + Vite<br/>Vercel]
  Web -->|HTTPS, user JWT| API
  API --> Atlas[(MongoDB Atlas)]
  FastAPI -. legacy local UI .-> Legacy[frontend/]
```

FastAPI remains loopback-only and is not exposed to the internet. The bridge relays actual frames and telemetry only while it has a valid session lease. Video is held in API memory for live viewing; validated telemetry and session history are stored in MongoDB. The local research CSV/JSONL records remain on the camera computer and are protected by the guarded pipeline launcher, which verifies backups and gives each run a unique output directory.

## Technology

- Python, OpenCV, MediaPipe, L2CS-Net, PyTorch/ONNX Runtime, FastAPI and Uvicorn.
- Node.js 22–24, npm, Express 5 and Mongoose.
- React 19, Vite 6, React Router and Recharts.
- MongoDB Atlas for accounts, patients, sessions, events and persisted telemetry.
- Vercel for the web frontend and Render for the Express API.

## Production services

- Frontend: <https://icu-patient-monitoring-gamma.vercel.app>
- Backend API: <https://icu-patient-monitoring.onrender.com>
- Health endpoint: <https://icu-patient-monitoring.onrender.com/api/v1/health>

The health endpoint reports API availability only. It does not establish that the local camera, Python pipeline, FastAPI service, bridge, or an active patient session is ready.

## Key features

- Local facial and ocular processing with the existing L2CS-Net gaze model and research algorithms.
- Role-controlled doctor, nurse, and administrator workspaces with patient assignment and session management.
- Live video and telemetry forwarding from the local camera computer to the hosted API.
- Session-scoped history, summaries, and event records using actual received telemetry.
- Explicit stale, unavailable, and unknown states; no fabricated heartbeat or measurements.
- Guarded local startup with verified research-log backups and unique per-run output paths.

## Repository layout

| Path | Contents |
| --- | --- |
| `main.py`, `backend/`, `camera/`, `eye/`, `l2cs/`, `clinical_metrics/`, and related packages | Preserved local CV pipeline and loopback FastAPI service. |
| `frontend/` | Legacy static UI served by the original FastAPI app. |
| `web-frontend/` | Deployed React/Vite user interface. |
| `web-backend/` | Express API, database models, tests, and local CV bridge. |
| `scripts/`, `start-face-eye.ps1`, `stop-face-eye.ps1` | Guarded pipeline and local/cloud service automation. |
| `requirements/`, `requirements.txt` | Target-specific dependency sets and legacy root package snapshot. |
| `models/` | Required L2CS model artifacts for local inference. |
| `docs/academic/` | Anonymized public proposal, SRS, prototype and final reports, requirements matrix, and operating guide; private originals remain local. |
| `docs/diagrams/`, `docs/testing/`, `docs/evaluation/`, `docs/screenshots/` | Reviewed software diagrams, test evidence, derived evaluation results, and anonymized application captures. |
| `docs/archive/`, `docs/legacy-readmes.md` | Archived package inventory and prior README versions. |
| `experiments/tools/` | Standalone ONNX comparison/export and model smoke utilities. |
| `Dockerfile` | Legacy Python container recipe using `requirements/docker.txt`; it starts `main.py` directly and is not the deployed web stack or guarded Windows startup path. |

The private `journals/` directory and local research datasets/logs remain on the owner's computer and are excluded from the current Git tree.

The original academic files and full-attribution final report remain local and ignored. The public copies below remove student identifiers and other private content. Original research runs, camera captures, and unredacted screenshots are not published.

## Academic Documentation

| Deliverable | Public file |
| --- | --- |
| Historical project proposal | [Anonymized proposal](docs/academic/project-proposal-public.pdf) |
| Software Requirements Specification | [Anonymized SRS](docs/academic/software-requirements-specification-public.pdf) |
| Prototype-stage report | [Anonymized prototype report](docs/academic/prototype-stage-report-public.pdf) |
| Final UCS503P report | [Anonymized final report](docs/academic/final-project-report-public.pdf) |
| Requirements traceability | [179-clause matrix](docs/academic/requirements-traceability-public.csv) |
| UML, DFD, ER, architecture, sequences, activity and state diagrams | [15 diagrams with editable JSON/SVG](docs/diagrams/README.md) |
| Automated test cases and execution evidence | [65-case register](docs/testing/test-cases.csv) · [Execution summary](docs/testing/execution-summary.md) |
| Experimental results and performance graphs | [Evaluation index](docs/evaluation/README.md) |
| Application screenshots | [Seven anonymized captures](docs/screenshots/README.md) |
| Installation and deployment | [Academic operating guide](docs/academic/installation-and-deployment.md) · [Manual testing](MANUAL_TESTING.md) · [Deployed architecture](WEB_APP_ARCHITECTURE.md) |

The [academic index](docs/academic/README.md) explains the publication boundary. Historical documents express earlier plans; the final report distinguishes implemented features, retained test evidence, pending measurements and clinical limitations. Public copies were rebuilt or rasterized after redaction so identifiers are not hidden in searchable PDF text or metadata.

## Screenshots

Seven privacy-reviewed application captures are available in the [screenshot index](docs/screenshots/README.md). Login values are redacted, the visible camera subject is fully masked, and patient examples use a synthetic demo record. The images document interface appearance; they do not establish a completed live integration test.

## Installation

Use Windows PowerShell 5.1 or PowerShell 7 on the camera computer. Install Node.js 22–24, npm, Anaconda/Conda, and the camera driver. The startup script expects the `gaze` Conda environment at `%USERPROFILE%\anaconda3\envs\gaze\python.exe`.

Create the Python environment and install the pinned Windows dependencies:

```powershell
conda create -n gaze python=3.10
conda activate gaze
python -m pip install -r requirements/windows.txt
```

Install the locked web dependencies:

```powershell
Set-Location -LiteralPath 'C:\ICU monitoring\Face + Eye Module\web-backend'
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env

Set-Location -LiteralPath 'C:\ICU monitoring\Face + Eye Module\web-frontend'
npm ci
```

Configure only the required local backend values in the ignored `web-backend/.env`; never commit it. The Node package manifests and lockfiles specify JavaScript dependencies. The guarded launcher checks required model artifacts under `models/` and will abort if any are missing. GPU/CUDA/TensorRT availability depends on the computer and installed drivers; the exact inference performance is hardware-dependent.

## Localhost mode

The existing default startup mode runs Express, FastAPI, Vite, the guarded Python pipeline, and the local bridge. Configure local API/database values in `web-backend/.env`, then run:

```powershell
Set-Location -LiteralPath 'C:\ICU monitoring\Face + Eye Module'
.\start-face-eye.ps1
```

For infrastructure-only startup without opening a browser:

```powershell
.\start-face-eye.ps1 -NoBrowser
```

## Cloud dashboard with local camera processing

In cloud mode, Vercel and Render remain hosted while FastAPI, the Python pipeline, and the CV bridge run locally. The bridge uses HTTPS to reach the deployed Render API; FastAPI is still bound only to loopback. No patient monitoring session is created automatically.

Create the ignored local bridge configuration once:

```powershell
Set-Location -LiteralPath 'C:\ICU monitoring\Face + Eye Module'
Copy-Item .\web-backend\.env.cloud.example .\web-backend\.env.cloud
notepad .\web-backend\.env.cloud
```

Set `FACE_EYE_API_BASE` to `https://icu-patient-monitoring.onrender.com`, paste the same `CV_SERVICE_TOKEN` configured in Render, and set `FACE_EYE_CV_SOURCE_ID` to the source ID used when starting a session in the dashboard. Keep this token only in the local ignored file and in Render's protected environment settings. Do not put secrets in `VITE_` variables or browser code.

Start and stop cloud mode:

```powershell
Set-Location -LiteralPath 'C:\ICU monitoring\Face + Eye Module'
.\start-face-eye.ps1 -Mode Cloud
```

```powershell
Set-Location -LiteralPath 'C:\ICU monitoring\Face + Eye Module'
.\stop-face-eye.ps1
```

The startup script waits for Render's API health endpoint, starts local FastAPI, runs `scripts/start_preserved_pipeline.py`, reads that invocation's exact run-specific lease path, and starts the bridge with that path. It writes service logs under `.work/face-eye-startup/logs`. In the hosted dashboard, sign in and create/end sessions as needed. Stopping local services does not end a MongoDB monitoring session; use the dashboard's End session action.

## Configuration variables

Values are deliberately omitted here. Keep secrets in Render's protected environment settings or ignored local dotenv files.

| Scope | Variable names | Purpose |
| --- | --- | --- |
| Render API | `NODE_ENV`, `HOST`, `PORT`, `TRUST_PROXY_HOPS`, `CORS_ORIGINS` | Runtime, listener and allowed browser origins. |
| Render API secrets | `MONGODB_URI`, `JWT_SECRET`, `CV_SERVICE_TOKEN` | Atlas connection, user authentication and local bridge authentication. |
| Vercel frontend | `VITE_API_BASE_URL` | Public HTTPS API origin used by browser requests; never a secret. |
| Local CV bridge | `FACE_EYE_API_BASE`, `CV_SERVICE_TOKEN`, `FACE_EYE_CV_SOURCE_ID` | Hosted API target, shared bridge token and session source match. |
| Local CV bridge | `LEGACY_FASTAPI_FEATURES_URL`, `LEGACY_FASTAPI_VIDEO_URL` | Loopback FastAPI feature and JPEG sources. |
| Local CV bridge | `FACE_EYE_MAX_HZ`, `FACE_EYE_FORWARDER_POLL_MS`, `FACE_EYE_VIDEO_POLL_MS`, `LIVE_FRESHNESS_SECONDS` | Forwarding and freshness settings. |
| Local runtime | `FACE_EYE_SESSION_CONFIG_FILE` | Run-specific lease file supplied automatically to the bridge. |
| API tuning | `TELEMETRY_HISTORY_INTERVAL_MS`, `SESSION_OFFLINE_AFTER_SECONDS` | Persisted telemetry sampling and session offline behavior. |

The local API's `web-backend/.env` additionally uses `MONGODB_URI`, `JWT_SECRET`, and `CV_SERVICE_TOKEN` when running localhost mode. The cloud bridge reads `.env.cloud`; it does not need local MongoDB credentials.

## Research data and Git hygiene

Research datasets, local CSV/JSONL logs, run folders, backups, credentials, environment files, dependency folders and build outputs are local artifacts and must not be added to deployment commits. The model weights required by the local pipeline are kept separately under `models/`; do not commit extra checkpoints, camera captures, or generated model outputs. Existing history may already contain data artifacts; see the current Git synchronization review before changing shared branches. History has not been rewritten.

Do not run `main.py` directly over existing `outputs/` records. Use the guarded launcher via `start-face-eye.ps1`, which verifies backups and writes new run output under `research_runs/`. The shutdown script only stops processes started by the launcher and does not terminate a database session.

## Verification

Backend tests:

```powershell
Set-Location -LiteralPath 'C:\ICU monitoring\Face + Eye Module\web-backend'
npm test
```

Frontend production build:

```powershell
Set-Location -LiteralPath 'C:\ICU monitoring\Face + Eye Module\web-frontend'
npm run build
```

The guarded launcher tests are under `scripts/test_start_preserved_pipeline.py`. A successful build or API health response alone does not verify an end-to-end camera-to-dashboard session. Use `MANUAL_TESTING.md` for local/cloud regression checks.

## Limitations

- The project is a research prototype and has not been validated or certified for clinical use.
- Camera processing must remain running on the local camera computer for live data. The computer needs reliable power, camera access, and outbound HTTPS connectivity.
- The bridge requires the same active CV source ID and service token configured by the hosted backend. Missing/expired leases pause forwarding.
- There is no separate camera heartbeat or guaranteed FPS measure; stale/unknown states must be treated honestly.
- The legacy FastAPI feature endpoint retains only the latest in-memory payload, so a short-lived feature transition may not be recoverable if polling misses it.
- GPU acceleration and model runtime depend on the installed hardware and compatible drivers.
- Deployment provider plans and availability can change; confirm current limits before research sessions.

## Team contributions

This project brings together the original facial/ocular CV pipeline and L2CS-Net integration, the local FastAPI interface, the React/Express monitoring application, the cloud telemetry/video bridge, and the deployment and regression-test work. The original pipeline authorship and model attribution are retained in the source and historical academic material.

## Earlier documentation

Both former case-distinct README versions are preserved in [Historical project documentation](docs/legacy-readmes.md). This README is the current setup guide.
