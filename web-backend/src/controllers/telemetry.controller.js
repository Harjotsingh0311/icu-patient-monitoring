import mongoose from "mongoose";
import Patient from "../models/patient.model.js";
import MonitoringEvent from "../models/monitoring-event.model.js";
import MonitoringSession from "../models/monitoring-session.model.js";
import TelemetryRecord from "../models/telemetry-record.model.js";
import LatestState from "../models/latest-state.model.js";
import { config } from "../config.js";
import { EVENT_FIELD_MAP, featureVersionIssue, isSnapshotDue } from "../services/telemetry-policy.js";
import { cvSourceIdSchema, featurePayloadSchema } from "../validators/telemetry.schemas.js";

function invalidInput(response, issues) {
  return response.status(422).json({
    error: {
      code: "VALIDATION_ERROR",
      message: "Request validation failed.",
      details: issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
    },
  });
}

function conflict(response, code, message) {
  return response.status(409).json({ error: { code, message } });
}

function parseSourceId(request, response) {
  const parsed = cvSourceIdSchema.safeParse(request.get("x-cv-source-id"));
  if (!parsed.success) {
    invalidInput(response, [{ path: ["headers", "x-cv-source-id"], message: "A valid CV source ID header is required." }]);
    return null;
  }
  return parsed.data;
}

async function resolveOpenSession(patientRef, cvSourceId) {
  const patient = await Patient.findOne({ patientRef, status: "active" }).select("_id patientRef status").lean();
  if (!patient) return { error: { status: 404, code: "PATIENT_NOT_FOUND", message: "Active patient record was not found." } };

  const session = await MonitoringSession.findOne({
    patientId: patient._id,
    cvSourceId,
    status: { $in: ["active", "offline"] },
  });
  if (!session) return { patient, error: { status: 409, code: "NO_ACTIVE_SESSION", message: "No open monitoring session exists for this patient and CV source." } };
  return { patient, session };
}

function payloadForStorage(payload) {
  const {
    schema_version: _schemaVersion,
    seq: _sequence,
    units: _units,
    pipeline_version: _pipelineVersion,
    ...storedPayload
  } = payload;
  return storedPayload;
}

async function applyEpisodeTransitions({ patientId, sessionId, payload, capturedAt, dbSession }) {
  let changed = false;
  for (const mapping of EVENT_FIELD_MAP) {
    const isActive = payload[mapping.field];
    if (typeof isActive !== "boolean") continue;

    const event = await MonitoringEvent.findOne({ sessionId, eventType: mapping.eventType, status: "active" }).session(dbSession);
    if (isActive && !event) {
      const peakValue = mapping.scoreField ? payload[mapping.scoreField] : undefined;
      await MonitoringEvent.create([{
        patientId,
        sessionId,
        eventType: mapping.eventType,
        startedAt: capturedAt,
        peakValue,
        status: "active",
      }], { session: dbSession });
      changed = true;
    } else if (!isActive && event) {
      const startedAt = new Date(event.startedAt);
      const endedAt = new Date(Math.max(capturedAt.getTime(), startedAt.getTime()));
      await MonitoringEvent.updateOne(
        { _id: event._id, status: "active" },
        {
          $set: {
            status: "completed",
            endedAt,
            durationSeconds: Math.max(0, (endedAt.getTime() - startedAt.getTime()) / 1000),
          },
        },
        { session: dbSession },
      );
      changed = true;
    } else if (isActive && event && mapping.scoreField && typeof payload[mapping.scoreField] === "number") {
      await MonitoringEvent.updateOne(
        { _id: event._id, status: "active" },
        { $max: { peakValue: payload[mapping.scoreField] } },
        { session: dbSession },
      );
    }
  }
  return changed;
}

async function updateSessionPresence(session, receivedAt, payload, dbSession) {
  const sessionUpdate = { status: "active", lastPayloadAt: receivedAt };
  if (payload.schema_version) sessionUpdate.schemaVersion = payload.schema_version;
  if (payload.pipeline_version) sessionUpdate.pipelineVersion = payload.pipeline_version;
  if (payload.baseline_ready !== undefined) sessionUpdate.baselineReady = payload.baseline_ready;
  return MonitoringSession.updateOne(
    { _id: session._id, status: { $in: ["active", "offline"] }, endedAt: null },
    { $set: sessionUpdate },
    { session: dbSession },
  );
}

async function updateLatestFeatureState({ patientId, session, payload, capturedAt, receivedAt, snapshot, dbSession }) {
  const storedPayload = payloadForStorage(payload);
  const latestUpdate = {
    patientId,
    sessionId: session._id,
    capturedAt,
    snapshotReceivedAt: receivedAt,
    receivedAt,
    snapshot: storedPayload,
  };
  if (snapshot) latestUpdate.snapshotId = snapshot._id;
  if (payload.baseline_ready !== undefined) latestUpdate.baselineReady = payload.baseline_ready;
  if (payload.pipeline_version) latestUpdate.pipelineVersion = payload.pipeline_version;
  if (payload.seq !== undefined) latestUpdate.lastSequence = payload.seq;
  await LatestState.updateOne({ sessionId: session._id }, { $set: latestUpdate }, { upsert: true, session: dbSession });
}

export async function receiveFeatures(request, response) {
  const parsed = featurePayloadSchema.safeParse(request.body);
  if (!parsed.success) return invalidInput(response, parsed.error.issues);
  const sourceId = parseSourceId(request, response);
  if (!sourceId) return;
  const leaseSessionId = request.get("x-cv-session-id")?.trim();
  if (leaseSessionId && !mongoose.isValidObjectId(leaseSessionId)) {
    return invalidInput(response, [{ path: ["headers", "x-cv-session-id"], message: "A valid session ID is required." }]);
  }

  const payload = parsed.data;
  const versionIssue = featureVersionIssue(payload);
  if (versionIssue?.code === "UNSUPPORTED_SCHEMA_VERSION") {
    return response.status(422).json({ error: versionIssue });
  }
  if (versionIssue) {
    return invalidInput(response, [{ path: ["schema_version"], message: versionIssue.message }]);
  }
  const capturedAt = new Date(payload.timestamp_unix * 1000);
  if (!Number.isFinite(capturedAt.getTime())) {
    return invalidInput(response, [{ path: ["timestamp_unix"], message: "Timestamp is outside the supported date range." }]);
  }

  const resolved = await resolveOpenSession(payload.patient_id, sourceId);
  if (resolved.error) {
    return response.status(resolved.error.status).json({
      error: { code: resolved.error.code, message: resolved.error.message },
    });
  }
  const { patient, session } = resolved;
  if (leaseSessionId && String(session._id) !== leaseSessionId.toLowerCase()) {
    return conflict(response, "SESSION_ID_MISMATCH", "The CV lease does not match the open session.");
  }
  const receivedAt = new Date();
  // The first write locks this session document for the transaction. Closure
  // writes the same document, so one operation must finish before the other.
  const result = await mongoose.connection.transaction(async (dbSession) => {
  const presence = await updateSessionPresence(session, receivedAt, payload, dbSession);
  if (presence.matchedCount !== 1) return null;
  const latest = await LatestState.findOne({ sessionId: session._id }).session(dbSession).lean();
  if (payload.seq !== undefined && latest?.lastSequence !== undefined && payload.seq <= latest.lastSequence) {
    return { accepted: true, duplicate: true, sessionId: String(session._id) };
  }

  const duplicateFilter = payload.seq !== undefined
    ? { sessionId: session._id, sequence: payload.seq }
    : { sessionId: session._id, capturedAt };
  const existingSnapshot = await TelemetryRecord.findOne(duplicateFilter).select("_id").session(dbSession).lean();
  if (existingSnapshot) {
    await updateLatestFeatureState({
      patientId: patient._id,
      session,
      payload,
      capturedAt,
      receivedAt,
      snapshot: existingSnapshot,
      dbSession,
    });
    return { accepted: true, duplicate: true, sessionId: String(session._id) };
  }

  const eventTransition = await applyEpisodeTransitions({
    patientId: patient._id,
    sessionId: session._id,
    payload,
    capturedAt,
    dbSession,
  });
  const lastRecord = await TelemetryRecord.findOne({ sessionId: session._id })
    .sort({ receivedAt: -1 })
    .select("receivedAt")
    .session(dbSession)
    .lean();
  const storedHistory = isSnapshotDue({
    lastPersistedAt: lastRecord?.receivedAt,
    receivedAt,
    intervalMs: config.telemetryHistoryIntervalMs,
    eventTransition,
  });

  let snapshot = null;
  if (storedHistory) {
    const created = await TelemetryRecord.create([{
        patientId: patient._id,
        sessionId: session._id,
        sequence: payload.seq,
        capturedAt,
        receivedAt,
        schemaVersion: payload.schema_version,
        units: { gazeAngles: payload.units?.gaze_angles || "radians" },
        payload: payloadForStorage(payload),
      }], { session: dbSession });
    snapshot = created[0];
  }

  await updateLatestFeatureState({
    patientId: patient._id,
    session,
    payload,
    capturedAt,
    receivedAt,
    snapshot,
    dbSession,
  });

  return {
      accepted: true,
      duplicate: false,
      storedHistory,
      sessionId: String(session._id),
      snapshotId: snapshot ? String(snapshot._id) : null,
  };
  });
  if (!result) return conflict(response, "NO_ACTIVE_SESSION", "This monitoring session is closed.");
  return response.status(result.duplicate ? 200 : 202).json({ data: result });
}

export async function getSessionConfiguration(request, response) {
  const parsed = cvSourceIdSchema.safeParse(request.query.sourceId);
  if (!parsed.success) {
    return invalidInput(response, [{ path: ["query", "sourceId"], message: "A valid CV source ID is required." }]);
  }

  const session = await MonitoringSession.findOne({
    cvSourceId: parsed.data,
    status: { $in: ["active", "offline"] },
  }).select("_id patientId startedAt").lean();
  if (!session) return response.json({ data: { active: false } });

  const patient = await Patient.findById(session.patientId).select("patientRef status").lean();
  if (!patient || patient.status !== "active") return response.json({ data: { active: false } });
  return response.json({
    data: {
      active: true,
      patientRef: patient.patientRef,
      sessionId: String(session._id),
      startedAtUnixMs: new Date(session.startedAt).getTime(),
      expiresAtUnixMs: Date.now() + 5000,
    },
  });
}
