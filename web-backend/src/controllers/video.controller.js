import mongoose from "mongoose";
import MonitoringSession from "../models/monitoring-session.model.js";
import Patient from "../models/patient.model.js";
import { config } from "../config.js";

const latestFrames = new Map();
const MAX_FRAME_BYTES = 2 * 1024 * 1024;

export async function receiveVideoFrame(request, response) {
  const sourceId = request.get("x-cv-source-id")?.trim();
  const sessionId = request.get("x-cv-session-id")?.trim();
  if (!sourceId || sourceId.length > 120) {
    return response.status(422).json({ error: { code: "INVALID_SOURCE", message: "A valid CV source ID is required." } });
  }
  if (sessionId && !mongoose.isValidObjectId(sessionId)) {
    return response.status(422).json({ error: { code: "INVALID_SESSION", message: "A valid CV session ID is required." } });
  }
  const frame = request.body;
  if (!Buffer.isBuffer(frame) || frame.length < 4 || frame.length > MAX_FRAME_BYTES
    || frame[0] !== 0xff || frame[1] !== 0xd8 || frame[2] !== 0xff) {
    return response.status(422).json({ error: { code: "INVALID_FRAME", message: "A JPEG frame within the size limit is required." } });
  }

  const session = await MonitoringSession.findOne({
    cvSourceId: sourceId,
    ...(sessionId ? { _id: sessionId } : {}),
    status: { $in: ["active", "offline"] },
  }).select("_id patientId").lean();
  if (!session) {
    return response.status(409).json({ error: { code: "NO_ACTIVE_SESSION", message: "No open session exists for this CV source." } });
  }
  const patient = await Patient.findById(session.patientId).select("status").lean();
  if (!patient || patient.status !== "active") {
    return response.status(409).json({ error: { code: "PATIENT_NOT_ACTIVE", message: "The session patient is not active." } });
  }

  const now = Date.now();
  for (const [key, value] of latestFrames) {
    if (now - value.receivedAtMs > config.liveFreshnessSeconds * 1000) latestFrames.delete(key);
  }
  latestFrames.set(String(session._id), { frame: Buffer.from(frame), receivedAtMs: now });
  return response.status(202).json({ data: { accepted: true, sessionId: String(session._id), receivedAt: new Date(now).toISOString() } });
}

export function getSessionVideoFrame(request, response) {
  const key = String(request.monitoringSession._id);
  if (!(request.monitoringSession.status === "active" || request.monitoringSession.status === "offline")) {
    latestFrames.delete(key);
    return response.status(404).json({ error: { code: "VIDEO_FRAME_UNAVAILABLE", message: "No fresh video frame is available." } });
  }
  const current = latestFrames.get(key);
  if (!current || Date.now() - current.receivedAtMs > config.liveFreshnessSeconds * 1000) {
    latestFrames.delete(key);
    return response.status(404).json({ error: { code: "VIDEO_FRAME_UNAVAILABLE", message: "No fresh video frame is available." } });
  }

  response.set({
    "Content-Type": "image/jpeg",
    "Cache-Control": "no-store, private",
    "X-Frame-Received-At": new Date(current.receivedAtMs).toISOString(),
    "Content-Length": String(current.frame.length),
    "X-Content-Type-Options": "nosniff",
  });
  return response.status(200).send(current.frame);
}
