import mongoose from "mongoose";
import { config } from "../config.js";
import MonitoringEvent from "../models/monitoring-event.model.js";
import MonitoringSession from "../models/monitoring-session.model.js";
import { deriveSessionStatus } from "../services/telemetry-policy.js";
import { sessionEndSchema, sessionListQuerySchema, sessionStartSchema } from "../validators/workflow.schemas.js";

function invalidInput(response, issues) {
  return response.status(422).json({
    error: {
      code: "VALIDATION_ERROR",
      message: "Request validation failed.",
      details: issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
    },
  });
}

function sessionDto(session, eventCounts = {}) {
  const startedAt = new Date(session.startedAt);
  const endedAt = session.endedAt ? new Date(session.endedAt) : null;
  const durationSeconds = Math.max(0, ((endedAt ?? new Date()).getTime() - startedAt.getTime()) / 1000);
  return {
    id: String(session._id),
    patientId: String(session.patientId),
    startedBy: String(session.startedBy),
    endedBy: session.endedBy ? String(session.endedBy) : null,
    cvSourceId: session.cvSourceId,
    startedAt,
    endedAt,
    durationSeconds,
    status: deriveSessionStatus(session, new Date(), config.sessionOfflineAfterSeconds),
    lastPayloadAt: session.lastPayloadAt,
    schemaVersion: session.schemaVersion,
    pipelineVersion: session.pipelineVersion ?? null,
    baselineReady: session.baselineReady ?? null,
    eventCounts,
  };
}

function conflict(response, code, message) {
  return response.status(409).json({ error: { code, message } });
}

export async function startSession(request, response) {
  const parsed = sessionStartSchema.safeParse(request.body);
  if (!parsed.success) return invalidInput(response, parsed.error.issues);
  if (request.patient.status !== "active") {
    return conflict(response, "PATIENT_NOT_ACTIVE", "A session cannot be started for an inactive patient.");
  }

  const openStatuses = ["active", "offline"];
  const existing = await MonitoringSession.findOne({
    status: { $in: openStatuses },
    $or: [
      { patientId: request.patient._id },
      { cvSourceId: parsed.data.cvSourceId },
    ],
  }).select("_id patientId cvSourceId status").lean();
  if (existing) {
    return conflict(response, "SESSION_ALREADY_OPEN", "The patient or CV source already has an open monitoring session.");
  }

  try {
    const session = await MonitoringSession.create({
      patientId: request.patient._id,
      startedBy: request.authUser.id,
      cvSourceId: parsed.data.cvSourceId,
      schemaVersion: parsed.data.schemaVersion,
      pipelineVersion: parsed.data.pipelineVersion,
      status: "active",
    });
    return response.status(201).json({ data: { session: sessionDto(session) } });
  } catch (error) {
    if (error?.code === 11000) {
      return conflict(response, "SESSION_ALREADY_OPEN", "The patient or CV source already has an open monitoring session.");
    }
    throw error;
  }
}

export async function listPatientSessions(request, response) {
  const parsed = sessionListQuerySchema.safeParse(request.query);
  if (!parsed.success) return invalidInput(response, parsed.error.issues);

  const filter = { patientId: request.patient._id };
  if (parsed.data.cursor) filter._id = { $lt: new mongoose.Types.ObjectId(parsed.data.cursor) };
  const records = await MonitoringSession.find(filter)
    .sort({ _id: -1 })
    .limit(parsed.data.limit + 1)
    .lean();
  const hasMore = records.length > parsed.data.limit;
  const page = hasMore ? records.slice(0, parsed.data.limit) : records;
  const eventCountsBySession = await MonitoringEvent.aggregate([
    { $match: { patientId: request.patient._id, sessionId: { $in: page.map((record) => record._id) } } },
    { $group: { _id: { sessionId: "$sessionId", type: "$eventType" }, count: { $sum: 1 } } },
  ]);
  const countMaps = new Map();
  for (const item of eventCountsBySession) {
    const sessionKey = String(item._id.sessionId);
    const counts = countMaps.get(sessionKey) || {};
    counts[item._id.type] = item.count;
    countMaps.set(sessionKey, counts);
  }

  return response.json({
    data: {
      items: page.map((record) => sessionDto(record, countMaps.get(String(record._id)) || {})),
      nextCursor: hasMore ? String(page.at(-1)._id) : null,
    },
  });
}

export async function getSession(request, response) {
  const counts = await MonitoringEvent.aggregate([
    { $match: { sessionId: request.monitoringSession._id, patientId: request.patient._id } },
    { $group: { _id: "$eventType", count: { $sum: 1 } } },
  ]);
  const eventCounts = Object.fromEntries(counts.map((item) => [item._id, item.count]));
  return response.json({ data: { session: sessionDto(request.monitoringSession, eventCounts) } });
}

export async function endSession(request, response) {
  const parsed = sessionEndSchema.safeParse(request.body);
  if (!parsed.success) return invalidInput(response, parsed.error.issues);

  // Telemetry uses the same session document as its first transactional write.
  // Closing events in this transaction prevents post-closure episode writes.
  const session = await mongoose.connection.transaction(async (dbSession) => {
    const endedAt = new Date();
    const closed = await MonitoringSession.findOneAndUpdate(
      { _id: request.monitoringSession._id, status: { $in: ["active", "offline"] }, endedAt: null },
      { $set: { status: "ended", endedAt, endedBy: request.authUser.id } },
      { new: true, runValidators: true, session: dbSession },
    ).lean();
    if (closed) await closeActiveEvents(closed._id, closed.endedAt, dbSession);
    return closed;
  });
  if (!session) {
    const alreadyEnded = await MonitoringSession.findOne({
      _id: request.monitoringSession._id,
      status: "ended",
      endedAt: { $ne: null },
    }).lean();
    if (!alreadyEnded) return conflict(response, "SESSION_ALREADY_ENDED", "This monitoring session is already closed.");
    return response.json({ data: { session: sessionDto(alreadyEnded) } });
  }

  return response.json({ data: { session: sessionDto(session) } });
}

async function closeActiveEvents(sessionId, endedAt, dbSession) {
  const activeEvents = await MonitoringEvent.find({
    sessionId,
    status: "active",
  }).select("_id startedAt").session(dbSession).lean();
  for (const event of activeEvents) {
    const startedAt = new Date(event.startedAt);
    const eventEndedAt = new Date(Math.max(endedAt.getTime(), startedAt.getTime()));
    await MonitoringEvent.updateOne(
      { _id: event._id, status: "active" },
      {
        $set: {
          status: "completed",
          endedAt: eventEndedAt,
          durationSeconds: Math.max(0, (eventEndedAt.getTime() - startedAt.getTime()) / 1000),
        },
      },
      { session: dbSession },
    );
  }
}
