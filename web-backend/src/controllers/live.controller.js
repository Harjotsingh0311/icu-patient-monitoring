import { config } from "../config.js";
import LatestState from "../models/latest-state.model.js";
import MonitoringSession from "../models/monitoring-session.model.js";
import { deriveSessionStatus, snapshotFreshness } from "../services/telemetry-policy.js";

export async function getPatientLiveState(request, response) {
  if (request.patient.status !== "active") {
    return response.json({
      data: { activeSession: null, latestState: null, snapshotFreshnessSeconds: config.liveFreshnessSeconds },
    });
  }

  const session = await MonitoringSession.findOne({
    patientId: request.patient._id,
    status: { $in: ["active", "offline"] },
  })
    .sort({ startedAt: -1 })
    .lean();

  if (!session) {
    return response.json({
      data: { activeSession: null, latestState: null, snapshotFreshnessSeconds: config.liveFreshnessSeconds },
    });
  }

  if (session.endedAt != null) {
    return response.status(409).json({
      error: {
        code: "SESSION_STATE_INCONSISTENT",
        message: "The open monitoring session has an end timestamp and requires review.",
      },
    });
  }

  const latest = await LatestState.findOne({ sessionId: session._id }).lean();
  const now = new Date();
  const status = deriveSessionStatus(session, now, config.sessionOfflineAfterSeconds);
  const freshness = snapshotFreshness(latest?.capturedAt ?? latest?.snapshotReceivedAt, now, config.liveFreshnessSeconds);

  return response.json({
    data: {
      snapshotFreshnessSeconds: config.liveFreshnessSeconds,
      activeSession: {
        id: String(session._id),
        cvSourceId: session.cvSourceId,
        status,
        startedAt: session.startedAt,
        endedAt: session.endedAt,
        lastPayloadAt: session.lastPayloadAt ?? null,
        baselineReady: session.baselineReady ?? null,
        pipelineVersion: session.pipelineVersion ?? null,
      },
      latestState: latest
        ? {
            baselineReady: latest.baselineReady ?? null,
            pipelineVersion: latest.pipelineVersion ?? null,
            snapshot: latest.snapshot ?? null,
            snapshotCapturedAt: latest.capturedAt ?? null,
            snapshotReceivedAt: latest.snapshotReceivedAt ?? null,
            snapshotAgeSeconds: freshness.ageSeconds,
            snapshotIsStale: freshness.isStale,
          }
        : null,
    },
  });
}
