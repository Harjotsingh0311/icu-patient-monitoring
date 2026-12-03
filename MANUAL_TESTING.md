# Manual verification guide (Windows PowerShell)

This guide is for local verification by the project owner. Run database checks against a non-production MongoDB database. Do not deploy or connect a real patient system as part of these checks.

## Safety gates before any pipeline run

Unified startup is available from an interactive Windows PowerShell 5.1 or PowerShell 7 window. It does not install packages or create a patient session. The default Local mode below preserves the original five-service localhost startup.

### Cloud dashboard with local camera processing

Only the local FastAPI service, guarded Python pipeline, and CV bridge run on the camera PC. The bridge sends current video and telemetry to Render over HTTPS. The React dashboard and Express API remain hosted. FastAPI is bound to loopback only. Cloud mode does not start local Express or Vite and does not create a clinical session.

Create a local cloud-only bridge configuration without changing the existing `web-backend\.env`:

```powershell
Set-Location -LiteralPath 'C:\ICU monitoring\Face + Eye Module'
Copy-Item -LiteralPath '.\web-backend\.env.cloud.example' -Destination '.\web-backend\.env.cloud'
notepad '.\web-backend\.env.cloud'
```

In `.env.cloud`, keep `FACE_EYE_API_BASE=https://icu-patient-monitoring.onrender.com`, replace `PASTE_RENDER_CV_SERVICE_TOKEN_HERE` by pasting the exact `CV_SERVICE_TOKEN` value from the Render backend's environment settings, and confirm `FACE_EYE_CV_SOURCE_ID` matches the source ID used for cloud monitoring sessions. Save and close Notepad. The file is ignored by Git; do not put the token in chat, source files, the frontend, or command history. The startup script checks that the token is present but never prints it.

Start cloud mode from PowerShell:

```powershell
Set-Location -LiteralPath 'C:\ICU monitoring\Face + Eye Module'
.\start-face-eye.ps1 -Mode Cloud
```

It checks Render's health endpoint, checks local dependencies and port 8000, starts FastAPI on `127.0.0.1`, launches the guarded pipeline and obtains that launch's exact lease path, then starts the bridge with `.env.cloud` and the lease path. It opens the deployed Vercel dashboard when local infrastructure is ready. This indicates infrastructure readiness only; sign in and create the monitoring session in the dashboard when ready.

Stop local cloud-mode services with:

```powershell
Set-Location -LiteralPath 'C:\ICU monitoring\Face + Eye Module'
.\stop-face-eye.ps1
```

Shutdown stops the bridge, requests a graceful stop from the guarded pipeline, and stops local FastAPI. It does not end the cloud database session; end that in the dashboard when appropriate. The remote session lease will expire after bridge synchronization stops. Logs are under `.work\face-eye-startup\logs`.

### Local dashboard mode

To preserve the existing localhost workflow, leave `web-backend\.env` configured for local Express and run the default mode. Make sure ports 4000, 8000 and 5173 are free:

```powershell
Set-Location -LiteralPath 'C:\ICU monitoring\Face + Eye Module'
.\start-face-eye.ps1
```

The script checks required inputs and dependencies, starts Express, FastAPI, React, the guarded pipeline, then the CV bridge, and waits for service readiness. It obtains the exact lease path from that launcher invocation and passes it only to the bridge. Service output is saved under `.work\face-eye-startup\logs`; infrastructure readiness does not mean a patient session is active. Use the dashboard to sign in and start a session with the configured CV source ID. To run without opening a browser, use `.\start-face-eye.ps1 -NoBrowser`.

Shut down with:

```powershell
Set-Location -LiteralPath 'C:\ICU monitoring\Face + Eye Module'
.\stop-face-eye.ps1
```

The pipeline receives a graceful stop request so its logger can close. The local bridge and services launched by this script are stopped; unrelated processes are not selected. Shutdown does not end the database monitoring session. End that session in the dashboard when appropriate. To inspect service output, open the matching `.out.log` and `.err.log` files in `.work\face-eye-startup\logs`.

For a local pipeline restart, use `python scripts/start_preserved_pipeline.py` from the repository root. It makes uniquely named UTC backups of both configured research logs in `research_log_backups/`, checks source and backup SHA-256 hashes and sizes, and starts the existing `main.py` in a new `research_runs/<unique-id>/` working directory. The logger therefore writes new CSV, JSONL and snapshots without touching the originals. If either expected file is missing while the other exists, or backup verification fails, startup aborts. Before starting the local bridge, set its `FACE_EYE_SESSION_CONFIG_FILE` to the new run's `outputs/active_patient.json` path printed by the launcher; otherwise the new run will not receive the selected patient lease. Keep backup and run directories protected. Do not run `python main.py` directly against existing research logs.

First inspect Git and the configured CSV path without starting Python:

```powershell
Set-Location 'C:\ICU monitoring\Face + Eye Module'
Get-Location
git status --short
Get-Content .\config\settings.py
Get-Item .\outputs\distress_log.csv -ErrorAction SilentlyContinue | Select-Object FullName,Length,LastWriteTime
Get-ChildItem .\outputs -Filter '*distress_log*' | Select-Object FullName,Length,LastWriteTime
```

The existing logger opens `outputs/distress_log.csv` in write mode during initialization. Use the guarded launcher above to verify backups and place each new run's output in a separate directory. Do not delete or overwrite existing logs, model files, database records, or backups. Do not run the TTL-removal migration unless you have independently checked the exact Atlas database and index and explicitly decided to remove that index; it does not remove documents, but it is still a database change.

## 1. Static checks and tests (no database connection required)

Open separate PowerShell terminals as needed. Do not expose secret values when sharing output.

```powershell
Set-Location 'C:\ICU monitoring\Face + Eye Module\web-backend'
node --version
npm test
```

Check backend syntax for the new/modified JavaScript files:

```powershell
Get-ChildItem .\src -Recurse -Filter '*.js' | ForEach-Object { node --check $_.FullName }
```

Build the frontend:

```powershell
Set-Location 'C:\ICU monitoring\Face + Eye Module\web-frontend'
npm run build
```

If dependencies are absent, install only after reviewing the existing lockfiles and package manifests. The expected backend engine is Node 22–24. No claim is made here that tests/builds pass for the current source revision; record the first failing command and its complete non-secret error output.

## 2. Python lease logic without running the camera

Do not run `main.py`. Use the installed Python interpreter only for a syntax compilation check (this writes a `.pyc` cache; if even that is undesirable, skip it):

```powershell
Set-Location 'C:\ICU monitoring\Face + Eye Module'
python -m py_compile .\logging_system\distress_logger.py
```

Review `outputs\active_patient.json` only if it is known to be the integration lease file; do not publish patient identifiers. Confirm that no lease, an inactive lease, malformed JSON, and an expired lease result in no patient association/telemetry; an active unexpired lease should use the selected patient reference. These behaviors still need a focused unit test or controlled verification. Never use a real patient identifier in a shared test log.

## 3. Local app checks using isolated test data

Only proceed with an isolated development database, non-production accounts, and non-clinical sample data. Preserve any existing `.env`; do not replace it. Confirm required values are present locally without printing them. Do not run bootstrap, index, migration, or seed commands against a database with existing data.

With a reviewed local `.env`, start the backend from `web-backend`:

```powershell
npm run dev
```

In another terminal, verify only that the API process responds (this is not a camera or pipeline health check):

```powershell
Invoke-WebRequest 'http://127.0.0.1:4000/api/v1/health' -UseBasicParsing
```

Start the frontend in a separate terminal using its documented Vite development command. Log in with a test user and verify role/assignment restrictions and that values remain unavailable until real feature payloads arrive. The app must not display fabricated metrics or claim the camera is online based on API reachability.

## 4. Relay and session checks — only after static checks

Before running sidecars, ensure the FastAPI service is bound to `127.0.0.1` only, and verify the API origin is HTTPS for a remote API (loopback HTTP is permitted only for local development). Confirm `FACE_EYE_CV_SOURCE_ID` matches the session source ID and that `CV_SERVICE_TOKEN` is a random secret stored only in ignored environment files; never paste the value into a ticket or chat.

After an authorized test user creates a session for a test patient in the isolated database, start the feature and video sidecars from separate terminals in `web-backend`:

```powershell
npm run telemetry:forwarder
npm run video:forwarder
```

Verify that the lease is created/renewed while the session is open and becomes inactive or expires when the session ends or sync stops. Send only actual data from the local service. Confirm feature freshness changes only after real feature payloads, and that video appears only when actual JPEG frames are available. Stop either relay and confirm the UI changes to unavailable/stale rather than preserving an image as live. Confirm an unassigned staff account cannot retrieve the session frame. No such end-to-end checks have been run in the current session.

**Do not start `python main.py` directly.** After non-camera checks pass, use the guarded launcher described above and configure the bridge lease path printed by it. Do not modify the model, weights, camera settings, or algorithms during this test. Stop the camera process normally and inspect only test outputs.

## 5. Report results

Record the command, exit code, and non-secret error text for each check. Report separately: backend tests, backend syntax, frontend build, lease behavior, feature relay, video relay, authorization, and real camera verification. Keep database credentials, tokens, patient names, and patient identifiers out of shared output. Passing static checks does not establish clinical safety, production readiness, or correct camera operation.
