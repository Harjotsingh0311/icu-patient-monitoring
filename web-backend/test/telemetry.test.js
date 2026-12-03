import test from "node:test";
import assert from "node:assert/strict";
import { serviceTokenMatches } from "../src/middleware/authenticateCvService.js";
import { EVENT_FIELD_MAP, deriveSessionStatus, featureVersionIssue, isSnapshotDue, snapshotFreshness } from "../src/services/telemetry-policy.js";
import { featurePayloadSchema } from "../src/validators/telemetry.schemas.js";

function validFeature(overrides = {}) {
  return {
    patient_id: "P001",
    timestamp_unix: 1793120400.25,
    global_distress: 37,
    pain_index: 20,
    fear_index: 10,
    fatigue_index: 15,
    agitation_index: 11,
    tension_index: 8,
    respiratory_index: 4,
    behavior_state: "alert",
    gaze_yaw: null,
    gaze_pitch: null,
    gaze_variance: null,
    fixation_duration: null,
    recent_saccades: null,
    eye_contact_ratio: null,
    face_confidence: 0.72,
    episode_pain: false,
    episode_agitation: false,
    episode_fatigue: false,
    episode_fear: false,
    episode_eye_closure: false,
    baseline_ready: true,
    seq: 1,
    schema_version: "1.1",
    units: { gaze_angles: "radians" },
    ...overrides,
  };
}

test("feature schema accepts actual pipeline fields and keeps unavailable gaze values nullable", () => {
  const parsed = featurePayloadSchema.safeParse(validFeature({
    heart_rate: 80,
    oxygen_saturation: 99,
  }));
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.gaze_yaw, null);
  assert.equal(parsed.data.schema_version, "1.1");
  assert.equal("heart_rate" in parsed.data, false);
  assert.equal("oxygen_saturation" in parsed.data, false);
});

test("feature schema preserves available gaze dynamics and face-confidence values", () => {
  const actual = {
    gaze_variance: 0.125,
    fixation_duration: 1.75,
    recent_saccades: 3,
    eye_contact_ratio: 0.625,
    face_confidence: 0.875,
  };
  const parsed = featurePayloadSchema.parse(validFeature(actual));
  for (const [key, value] of Object.entries(actual)) assert.equal(parsed[key], value);
});

test("feature schema rejects invalid clinical-score ranges and unsupported behavior values", () => {
  assert.equal(featurePayloadSchema.safeParse(validFeature({ global_distress: 101 })).success, false);
  assert.equal(featurePayloadSchema.safeParse(validFeature({ behavior_state: "normal" })).success, false);
  assert.equal(featurePayloadSchema.safeParse(validFeature({ seq: -1 })).success, false);
});

test("feature version policy requires idempotency metadata after legacy schema 1.0", () => {
  assert.equal(featureVersionIssue({ schema_version: "1.0" }), null);
  assert.equal(featureVersionIssue({ schema_version: "1.1", seq: 1, units: { gaze_angles: "radians" } }), null);
  assert.equal(featureVersionIssue({ schema_version: "1.1", seq: 1 }).code, "MISSING_SCHEMA_METADATA");
  assert.equal(featureVersionIssue({ schema_version: "2.0", seq: 1, units: {} }).code, "UNSUPPORTED_SCHEMA_VERSION");
});

test("CV service tokens compare only when both configured and identical", () => {
  const token = "a".repeat(48);
  assert.equal(serviceTokenMatches(token, token), true);
  assert.equal(serviceTokenMatches(token, `${token}x`), false);
  assert.equal(serviceTokenMatches("short", "short"), false);
});

test("history sampling stores the first sample and every event transition, bounded between samples", () => {
  const receivedAt = new Date("2026-10-27T12:00:01.500Z");
  assert.equal(isSnapshotDue({ lastPersistedAt: null, receivedAt, intervalMs: 1000, eventTransition: false }), true);
  assert.equal(isSnapshotDue({ lastPersistedAt: "2026-10-27T12:00:01.000Z", receivedAt, intervalMs: 1000, eventTransition: false }), false);
  assert.equal(isSnapshotDue({ lastPersistedAt: "2026-10-27T12:00:01.000Z", receivedAt, intervalMs: 1000, eventTransition: true }), true);
});

test("session activity is derived from actual feature payload age and preserves ended state", () => {
  const session = { status: "active", startedAt: new Date("2026-10-27T12:00:00Z"), lastPayloadAt: null };
  assert.equal(deriveSessionStatus(session, new Date("2026-10-27T12:00:29Z"), 30), "active");
  assert.equal(deriveSessionStatus(session, new Date("2026-10-27T12:00:31Z"), 30), "offline");
  assert.equal(deriveSessionStatus({ ...session, status: "ended" }, new Date("2026-10-27T13:00:00Z"), 30), "ended");
});

test("snapshot freshness is independent of session activity and missing snapshots are stale", () => {
  const now = new Date("2026-10-27T12:00:10Z");
  assert.deepEqual(snapshotFreshness(null, now, 5), { ageSeconds: null, isStale: true });
  assert.deepEqual(snapshotFreshness("2026-10-27T12:00:08Z", now, 5), { ageSeconds: 2, isStale: false });
  assert.deepEqual(snapshotFreshness("2026-10-27T12:00:01Z", now, 5), { ageSeconds: 9, isStale: true });
});

test("event mapping corresponds only to the five pipeline episode flags", () => {
  assert.deepEqual(EVENT_FIELD_MAP.map(({ eventType }) => eventType).sort(), [
    "AGITATION", "EYE_CLOSURE", "FATIGUE", "FEAR", "PAIN",
  ]);
  assert.equal(EVENT_FIELD_MAP.find(({ eventType }) => eventType === "EYE_CLOSURE").scoreField, null);
});
