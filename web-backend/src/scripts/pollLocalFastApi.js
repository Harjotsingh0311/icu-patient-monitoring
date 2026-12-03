import "dotenv/config";
import { LocalFastApiForwarder } from "../services/localFastApiForwarder.js";
import { LocalSessionConfigSync } from "../services/localSessionConfigSync.js";

const apiBase = process.env.FACE_EYE_API_BASE || "http://127.0.0.1:4000";
const token = process.env.CV_SERVICE_TOKEN || "";
const cvSourceId = process.env.FACE_EYE_CV_SOURCE_ID || "camera-pc-01";
const forwarder = new LocalFastApiForwarder({
  sourceUrl: process.env.LEGACY_FASTAPI_FEATURES_URL || "http://127.0.0.1:8000/api/face-eye/features",
  apiBase,
  token,
  cvSourceId,
  maxHz: process.env.FACE_EYE_MAX_HZ || "2",
  pollIntervalMs: process.env.FACE_EYE_FORWARDER_POLL_MS || "250",
  maxSourceAgeMs: Number(process.env.LIVE_FRESHNESS_SECONDS || 5) * 1000,
});
const sessionConfigSync = new LocalSessionConfigSync({ apiBase, token, cvSourceId });

forwarder.start();
sessionConfigSync.start();

function shutdown() {
  forwarder.stop();
  sessionConfigSync.stop();
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
