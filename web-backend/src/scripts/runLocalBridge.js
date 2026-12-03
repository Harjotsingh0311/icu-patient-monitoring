import "dotenv/config";
import { LocalFastApiForwarder } from "../services/localFastApiForwarder.js";
import { LocalSessionConfigSync } from "../services/localSessionConfigSync.js";
import { LocalVideoForwarder } from "../services/localVideoForwarder.js";

// This process belongs on the camera/Python host.  It is deliberately separate
// from the hosted Express API: the legacy FastAPI service is loopback-only.
const apiBase = process.env.FACE_EYE_API_BASE || "http://127.0.0.1:4000";
const token = process.env.CV_SERVICE_TOKEN || "";
const cvSourceId = process.env.FACE_EYE_CV_SOURCE_ID || "camera-pc-01";
const sessionConfig = new LocalSessionConfigSync({ apiBase, token, cvSourceId });
const getActiveLease = () => sessionConfig.getActiveLease();

const telemetry = new LocalFastApiForwarder({
  sourceUrl: process.env.LEGACY_FASTAPI_FEATURES_URL || "http://127.0.0.1:8000/api/face-eye/features",
  apiBase,
  token,
  cvSourceId,
  maxHz: process.env.FACE_EYE_MAX_HZ || "2",
  pollIntervalMs: process.env.FACE_EYE_FORWARDER_POLL_MS || "250",
  maxSourceAgeMs: Number(process.env.LIVE_FRESHNESS_SECONDS || 5) * 1000,
  getActiveLease,
});
const video = new LocalVideoForwarder({
  sourceUrl: process.env.LEGACY_FASTAPI_VIDEO_URL || "http://127.0.0.1:8000/api/stream/face",
  apiBase,
  token,
  cvSourceId,
  pollIntervalMs: process.env.FACE_EYE_VIDEO_POLL_MS || "250",
  getActiveLease,
});

sessionConfig.start();
telemetry.start();
video.start();
console.log("Local CV bridge started: session lease, actual telemetry, and changed JPEG frames are relayed.");

let stopping = false;
function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  console.log(`Stopping local CV bridge (${signal}).`);
  telemetry.stop();
  sessionConfig.stop();
  video.stop();
}

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));
