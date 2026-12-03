import mongoose from "mongoose";
import MonitoringEvent from "../models/monitoring-event.model.js";
import TelemetryRecord from "../models/telemetry-record.model.js";
import { historyQuerySchema, historySummaryQuerySchema } from "../validators/history.schemas.js";

const METRICS = [
  "global_distress",
  "pain_index",
  "fear_index",
  "fatigue_index",
  "agitation_index",
  "tension_index",
  "respiratory_index",
];
const EVENT_TYPES = ["PAIN", "AGITATION", "EYE_CLOSURE", "FATIGUE", "FEAR"];

function invalidInput(response, issues) {
  return response.status(422).json({
    error: {
      code: "VALIDATION_ERROR",
      message: "Request validation failed.",
      details: issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
    },
  });
}

function parseCursor(value, response) {
  if (!value) return null;
  try {
    const decoded = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    if (!decoded || typeof decoded.at !== "string" || !mongoose.isValidObjectId(decoded.id)) {
      invalidInput(response, [{ path: ["cursor"], message: "Cursor is invalid." }]);
      return undefined;
    }
    const at = new Date(decoded.at);
    if (!Number.isFinite(at.getTime()) || at.toISOString() !== decoded.at) {
      invalidInput(response, [{ path: ["cursor"], message: "Cursor is invalid." }]);
      return undefined;
    }
    return { at, id: new mongoose.Types.ObjectId(decoded.id) };
  } catch {
    invalidInput(response, [{ path: ["cursor"], message: "Cursor is invalid." }]);
    return undefined;
  }
}

function encodeCursor(record, timestampField) {
  return Buffer.from(JSON.stringify({ at: new Date(record[timestampField]).toISOString(), id: String(record._id) })).toString("base64url");
}

function rangeFilter(field, parsed) {
  const range = {};
  if (parsed.from) range.$gte = new Date(parsed.from);
  if (parsed.to) range.$lte = new Date(parsed.to);
  return Object.keys(range).length ? { [field]: range } : {};
}

function historyDto(record) {
  return {
    id: String(record._id),
    capturedAt: record.capturedAt,
    receivedAt: record.receivedAt,
    schemaVersion: record.schemaVersion,
    sequence: record.sequence ?? null,
    units: record.units ?? null,
    payload: record.payload,
  };
}

function eventDto(event) {
  return {
    id: String(event._id),
    eventType: event.eventType,
    status: event.status,
    startedAt: event.startedAt,
    endedAt: event.endedAt,
    durationSeconds: event.durationSeconds ?? null,
    peakValue: event.peakValue ?? null,
  };
}

export async function listSessionHistory(request, response) {
  const parsed = historyQuerySchema.safeParse(request.query);
  if (!parsed.success) return invalidInput(response, parsed.error.issues);
  const cursor = parseCursor(parsed.data.cursor, response);
  if (cursor === undefined) return response;

  const filter = {
    patientId: request.patient._id,
    sessionId: request.monitoringSession._id,
    ...rangeFilter("capturedAt", parsed.data),
  };
  if (cursor) {
    filter.$or = [
      { capturedAt: { $lt: cursor.at } },
      { capturedAt: cursor.at, _id: { $lt: cursor.id } },
    ];
  }

  const records = await TelemetryRecord.find(filter)
    .select("_id capturedAt receivedAt schemaVersion sequence units payload")
    .sort({ capturedAt: -1, _id: -1 })
    .limit(parsed.data.limit + 1)
    .lean();
  const hasMore = records.length > parsed.data.limit;
  const page = hasMore ? records.slice(0, parsed.data.limit) : records;
  return response.json({
    data: {
      sessionId: String(request.monitoringSession._id),
      items: page.map(historyDto),
      nextCursor: hasMore ? encodeCursor(page.at(-1), "capturedAt") : null,
    },
  });
}

export async function listSessionEvents(request, response) {
  const parsed = historyQuerySchema.safeParse(request.query);
  if (!parsed.success) return invalidInput(response, parsed.error.issues);
  const cursor = parseCursor(parsed.data.cursor, response);
  if (cursor === undefined) return response;

  const filter = {
    patientId: request.patient._id,
    sessionId: request.monitoringSession._id,
    ...rangeFilter("startedAt", parsed.data),
  };
  if (cursor) {
    filter.$or = [
      { startedAt: { $lt: cursor.at } },
      { startedAt: cursor.at, _id: { $lt: cursor.id } },
    ];
  }

  const records = await MonitoringEvent.find(filter)
    .select("_id eventType status startedAt endedAt durationSeconds peakValue")
    .sort({ startedAt: -1, _id: -1 })
    .limit(parsed.data.limit + 1)
    .lean();
  const hasMore = records.length > parsed.data.limit;
  const page = hasMore ? records.slice(0, parsed.data.limit) : records;
  return response.json({
    data: {
      sessionId: String(request.monitoringSession._id),
      items: page.map(eventDto),
      nextCursor: hasMore ? encodeCursor(page.at(-1), "startedAt") : null,
    },
  });
}

export async function getSessionHistorySummary(request, response) {
  const parsed = historySummaryQuerySchema.safeParse(request.query);
  if (!parsed.success) return invalidInput(response, parsed.error.issues);
  const snapshotMatch = {
    patientId: request.patient._id,
    sessionId: request.monitoringSession._id,
    ...rangeFilter("capturedAt", parsed.data),
  };
  const eventMatch = {
    patientId: request.patient._id,
    sessionId: request.monitoringSession._id,
    ...rangeFilter("startedAt", parsed.data),
  };

  const [snapshotRows, eventRows] = await Promise.all([
    TelemetryRecord.aggregate([
      { $match: snapshotMatch },
      {
        $group: {
          _id: null,
          sampleCount: { $sum: 1 },
          firstSampleAt: { $min: "$capturedAt" },
          lastSampleAt: { $max: "$capturedAt" },
          ...Object.fromEntries(METRICS.flatMap((field) => [
            [`${field}_mean`, { $avg: `$payload.${field}` }],
            [`${field}_min`, { $min: `$payload.${field}` }],
            [`${field}_max`, { $max: `$payload.${field}` }],
          ])),
        },
      },
    ]),
    MonitoringEvent.aggregate([
      { $match: eventMatch },
      {
        $group: {
          _id: "$eventType",
          count: { $sum: 1 },
          activeCount: { $sum: { $cond: [{ $eq: ["$status", "active"] }, 1, 0] } },
        },
      },
    ]),
  ]);

  const row = snapshotRows[0] || null;
  const metrics = Object.fromEntries(METRICS.map((field) => [field, {
    mean: row?.[`${field}_mean`] ?? null,
    min: row?.[`${field}_min`] ?? null,
    max: row?.[`${field}_max`] ?? null,
  }]));
  const eventCounts = Object.fromEntries(EVENT_TYPES.map((type) => [type, { count: 0, activeCount: 0 }]));
  for (const event of eventRows) {
    eventCounts[event._id] = { count: event.count, activeCount: event.activeCount };
  }

  return response.json({
    data: {
      sessionId: String(request.monitoringSession._id),
      range: { from: parsed.data.from ?? null, to: parsed.data.to ?? null },
      sampleCount: row?.sampleCount ?? 0,
      firstSampleAt: row?.firstSampleAt ?? null,
      lastSampleAt: row?.lastSampleAt ?? null,
      metrics,
      eventCounts,
    },
  });
}
