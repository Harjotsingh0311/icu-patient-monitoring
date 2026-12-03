import "dotenv/config";
import { LocalVideoForwarder } from "../services/localVideoForwarder.js";

const forwarder = new LocalVideoForwarder({
  sourceUrl: process.env.LEGACY_FASTAPI_VIDEO_URL || "http://127.0.0.1:8000/api/stream/face",
  apiBase: process.env.FACE_EYE_API_BASE || "http://127.0.0.1:4000",
  token: process.env.CV_SERVICE_TOKEN || "",
  cvSourceId: process.env.FACE_EYE_CV_SOURCE_ID || "camera-pc-01",
  pollIntervalMs: process.env.FACE_EYE_VIDEO_POLL_MS || "250",
});

forwarder.start();

function shutdown() {
  forwarder.stop();
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
