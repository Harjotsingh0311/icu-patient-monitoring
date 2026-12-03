export const EVENT_FIELD_MAP = Object.freeze([
  { field: "episode_pain", eventType: "PAIN", scoreField: "pain_index" },
  { field: "episode_agitation", eventType: "AGITATION", scoreField: "agitation_index" },
  { field: "episode_fatigue", eventType: "FATIGUE", scoreField: "fatigue_index" },
  { field: "episode_fear", eventType: "FEAR", scoreField: "fear_index" },
  { field: "episode_eye_closure", eventType: "EYE_CLOSURE", scoreField: null },
]);

export function featureVersionIssue(payload) {
  const [majorVersion, minorVersion] = payload.schema_version.split(".").map(Number);
  if (!Number.isInteger(majorVersion) || majorVersion !== 1 || !Number.isInteger(minorVersion)) {
    return { code: "UNSUPPORTED_SCHEMA_VERSION", message: "The feature payload schema version is not supported." };
  }
  if (minorVersion > 0 && (payload.seq === undefined || !payload.units)) {
    return { code: "MISSING_SCHEMA_METADATA", message: "Version 1.x payloads after 1.0 require seq and units metadata." };
  }
  return null;
}

export function isSnapshotDue({ lastPersistedAt, receivedAt, intervalMs, eventTransition }) {
  if (eventTransition || !lastPersistedAt) return true;
  return receivedAt.getTime() - new Date(lastPersistedAt).getTime() >= intervalMs;
}

export function deriveSessionStatus(session, now, offlineAfterSeconds) {
  if (session.status === "ended") return "ended";
  const lastActivity = session.lastPayloadAt ?? session.startedAt;
  const ageMs = now.getTime() - new Date(lastActivity).getTime();
  return ageMs > offlineAfterSeconds * 1000 ? "offline" : "active";
}

export function snapshotFreshness(snapshotReceivedAt, now, freshnessSeconds) {
  if (!snapshotReceivedAt) return { ageSeconds: null, isStale: true };
  const ageMs = now.getTime() - new Date(snapshotReceivedAt).getTime();
  if (!Number.isFinite(ageMs)) return { ageSeconds: null, isStale: true };
  const ageSeconds = Math.max(0, ageMs / 1000);
  return { ageSeconds, isStale: ageSeconds > freshnessSeconds };
}
