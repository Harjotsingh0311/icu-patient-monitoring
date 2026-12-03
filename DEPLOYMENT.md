# Deployment preparation — manual review only

The project is deployed at https://icu-patient-monitoring-gamma.vercel.app with API https://icu-patient-monitoring.onrender.com. Use the root README for current local/cloud startup. The guidance below records deployment preparation; do not recreate working services or change their configuration as part of repository synchronization.

## Frontend: Vercel

Create or connect a Vercel project using `web-frontend/` as its project root. Use the Vite defaults (`npm run build`, output directory `dist`). The included `web-frontend/vercel.json` provides the SPA fallback needed for direct navigation to `/patients`, `/history`, and other React Router routes. [1]

Set the Vercel build environment variable `VITE_API_BASE_URL` to the deployed Express origin only, for example `https://<your-render-service>.onrender.com`. Do not include `/api/v1` in that value; the frontend appends API paths. This is a public browser setting, not a secret. The Vite local proxy remains for development. The Vercel manifest intentionally does not proxy `/api/*`; production uses a direct HTTPS API origin and explicit backend CORS rather than a CDN rewrite of authenticated healthcare responses.

## Backend: Render

The root `render.yaml` defines one Node web service with `rootDir: web-backend`, `npm ci`, `npm start`, an API health path, `HOST=0.0.0.0`, and automatic deploys disabled. Its `plan: free` is deliberately limited to prototype testing. Render Blueprints can provision services and later redeploy on configuration changes, so review the Blueprint diff in the Render Dashboard before any action. [2]

Render Free web services spin down after 15 minutes without inbound traffic and can take about one minute to start again. Render explicitly says Free instances are not for production. They are unsuitable for continuous ICU monitoring, and their outbound/build usage can have separate limits. Do not use this prototype plan with real patient data or clinical decisions. [3]

The Blueprint contains `sync: false` placeholders for `MONGODB_URI`, `JWT_SECRET`, `CV_SERVICE_TOKEN`, and `CORS_ORIGINS`; it contains no secret values. Supply credentials only in the Render service environment, never in Git or frontend `VITE_` variables. Render recommends environment variables/secret values rather than committing them to Blueprint source. [5]

Set `CORS_ORIGINS` to the exact Vercel origin(s), comma-separated and without a path. Set `MONGODB_URI` to an approved staging Atlas database. Use a strong, unique `JWT_SECRET` of at least 32 characters and a separate random `CV_SERVICE_TOKEN` of at least 32 characters. Share only the CV token with the local `web-backend/.env` sidecar configuration; the browser never needs it. The backend `HOST` is set to `0.0.0.0`, and Render supplies its listening `PORT`.

The Render template sets `TRUST_PROXY_HOPS=1` because its public web service sits behind Render's ingress proxy; this lets Express's login rate limiter use the forwarded client address. Locally the setting defaults to `0`. Express warns that proxy trust must match the actual network path; if you deploy behind a different proxy chain, review and change the hop count before exposing the service. Do not replace it with a blanket `trust proxy: true`. [6] [7] [8]

The Blueprint deliberately omits a region because the region is a service-creation choice. Choose a region based on Atlas placement, legal/data-residency requirements, and latency before any deploy. Configure Atlas access without opening the database to all IPs; first review Render's current outbound IP range for the selected region and the Atlas allow-list plan.

Render uses the backend package's Node engine range. It is now bounded to `>=22 <25`, following Render's guidance to avoid an unbounded major range. [4]

## Local Windows CV sidecar

Keep the Python camera pipeline and legacy FastAPI service on the Windows PC. Do not deploy the camera process, model weights, or unauthenticated FastAPI service to Vercel or Render. Bind legacy FastAPI to loopback only. After a reviewed Render setup, point the local sidecar's `FACE_EYE_API_BASE` to the Render HTTPS origin and use the same `CV_SERVICE_TOKEN` as the Render backend. `VITE_API_BASE_URL` is separate and public.

## Historical preparation notes

No Render/Vercel deployment or billing action was taken. No Atlas network allow-list was changed. No bootstrap administrator was created. No patient/session records, real telemetry, events, or database migration was performed. The source model no longer declares a TTL index, but an index created earlier may still exist in Atlas. Inspect the live collection indexes before proceeding; the manual `npm run db:remove-telemetry-ttl` script drops only the named index and does not modify documents. `npm run user:bootstrap-admin` creates a database account; do not run it without checking existing users.

Before a production deployment, choose an appropriate paid service plan and region, confirm current provider costs and health-data/privacy obligations, use a dedicated staging database first, narrow Atlas networking, rotate/provision secrets, test CORS and role permissions, and validate the complete local-Python-to-browser path with non-production data. This prototype has not been validated for clinical use.

## References

[1]: https://vercel.com/docs/frameworks/frontend/vite "Vite on Vercel"
[2]: https://render.com/docs/blueprint-spec "Render Blueprint YAML Reference"
[3]: https://render.com/docs/free "Deploy for Free"
[4]: https://render.com/docs/node-version "Setting Your Node.js Version"
[5]: https://render.com/docs/configure-environment-variables "Environment Variables and Secrets"
[6]: https://expressjs.com/en/5x/guide/behind-proxies/ "Express behind proxies"
[7]: https://express-rate-limit.mintlify.app/reference/error-codes "express-rate-limit error codes"
[8]: https://render.com/docs/web-services "Render Web Services"
