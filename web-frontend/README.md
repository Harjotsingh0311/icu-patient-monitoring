# Face + Eye Web Frontend — Phase I

This isolated React + Vite + Tailwind app complements the original static dashboard in `../frontend/`, which remains unchanged. It uses Declarative React Router routes for the public overview, sign-in, live monitoring, patient records, session history/reports, and administrator user management.

## Requirements and local startup

Use Node.js 22 through 24 and npm, matching the declared `>=22 <25` engine range. Start the backend first, then from this directory in PowerShell:

```powershell
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm install
npm run dev
```

Vite serves the frontend at `http://127.0.0.1:5173` and proxies `/api/*` to Express at `http://127.0.0.1:4000`. `VITE_API_BASE_URL` may be set for a later deployment. `VITE_` values are public browser configuration; never put secrets there. `public/manus-routes.json` lists the six implemented SPA paths.

## Pages and authorization

- `/` is a public landing page with no patient records or sample readings.
- `/login` accepts provisioned account credentials; public self-registration is disabled.
- `/monitoring` is for doctors/nurses. It displays actual API values, session controls, and stale/empty/unknown states. Tokens remain in page memory.
- `/patients` is available to administrators, doctors, and nurses. Admins/doctors can create and edit minimum-field records; nurses can read assigned records only. Only admins can use the soft-archive action. Patient reference is immutable after creation and must match the pipeline `patient_id`.
- `/history` is for assigned doctors/nurses. It shows session records, sampled feature-index charts, persisted episode intervals, date filters, and a downloadable summary CSV based on API aggregates.
- `/admin/users` is administrator-only. Admins can list active accounts and provision an account with a role and initial password. Account disabling and password-reset workflows are not implemented.

Family-limited recovery summaries are not implemented because the backend has no released-summary data fields. Administrators are directed to their management workspace and do not receive the clinical live/history view.

## Data and clinical-safety boundary

The CV algorithms and L2CS-Net model are preserved. The logger uses a short-lived patient/session lease. A separate Node bridge forwards validated real features and JPEG frames from loopback FastAPI while an active lease exists. Express availability is shown separately from pipeline state; no artificial heartbeat or FPS measurement is supplied. The original logger can emit a 0/0 gaze fallback with no validity flag, so that ambiguous pair is withheld from gaze plots/cards. Historical reports represent sampled persisted feature records and observed event transitions; transient events may be missed by the legacy latest-value endpoint.

No sample patient or synthetic telemetry is embedded in the frontend. Empty screens stay empty when the API has no stored data. Algorithmic indices and event flags are not diagnoses, and this college-project prototype is not for autonomous clinical decisions.

## Build and verification

```powershell
npm run build
npm run preview
```

The current production build succeeds, including lazy-loaded history charts. React Router is pinned to the patched 7.18.4-compatible line; the latest `npm audit` reported zero vulnerabilities. Direct SPA route and manifest smoke checks passed. These checks do not verify authenticated user interactions or live database/pipeline data.
