import assert from "node:assert/strict";
import test from "node:test";
import { LocalFastApiForwarder, episodeFlagsChanged, normalizeLocalFeaturePayload } from "../src/services/localFastApiForwarder.js";

function sourcePayload(overrides = {}) {
  return {
    patient_id: "P001",
    timestamp_unix: 1_800_000_000,
    global_distress: 12,
    pain_index: 10,
    fear_index: 11,
    fatigue_index: 9,
    agitation_index: 8,
    tension_index: 7,
    respiratory_index: 6,
    behavior_state: "alert",
    gaze_yaw: 0,
    gaze_pitch: 0,
    gaze_variance: 0,
    fixation_duration: 0,
    recent_saccades: 0,
    eye_contact_ratio: 0,
    face_confidence: 0.8,
    episode_pain: false,
    episode_agitation: false,
    episode_fatigue: false,
    episode_fear: false,
    episode_eye_closure: false,
    ...overrides,
  };
}

function response(status, value = {}) {
  return new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
}

test("sidecar upgrades the legacy local payload to validated idempotent wire metadata", () => {
  const normalized = normalizeLocalFeaturePayload(sourcePayload(), 42);
  assert.equal(normalized.success, true);
  assert.equal(normalized.data.schema_version, "1.1");
  assert.equal(normalized.data.seq, 42);
  assert.deepEqual(normalized.data.units, { gaze_angles: "radians" });
  assert.equal(normalized.data.patient_id, "P001");
  assert.equal(normalized.data.gaze_yaw, 0);
  assert.equal("baseline_ready" in normalized.data, false);
});

test("sidecar rejects incomplete source data and does not invent missing fields", () => {
  const normalized = normalizeLocalFeaturePayload({ patient_id: "P001", timestamp_unix: 10 }, 5);
  assert.equal(normalized.success, false);
});

test("sidecar refuses stale local FastAPI state instead of refreshing it as live", async () => {
  const now = 1_800_000_000_000;
  let forwards = 0;
  const fetchImpl = async (_url, options) => {
    if (options.method === "GET") return response(200, sourcePayload({ timestamp_unix: now / 1000 - 10 }));
    forwards += 1;
    return response(202, {});
  };
  const forwarder = new LocalFastApiForwarder({ token: "x".repeat(40), fetchImpl, now: () => now, log: () => {} });
  await forwarder.pollOnce();
  assert.equal(forwards, 0);
});

test("event transition policy detects only changes in actual boolean episode flags", () => {
  assert.equal(episodeFlagsChanged(null, sourcePayload({ episode_pain: true })), false);
  assert.equal(episodeFlagsChanged(sourcePayload(), sourcePayload({ episode_fear: true })), true);
  assert.equal(episodeFlagsChanged(sourcePayload(), sourcePayload({ episode_fear: false })), false);
});

test("poll deduplicates identical source state and forwards the latest ordinary sample at the configured rate", async () => {
  let current = sourcePayload();
  let time = 1_800_000_000_000;
  let forwards = 0;
  const fetchImpl = async (url, options) => {
    if (options.method === "GET") return response(200, current);
    forwards += 1;
    assert.equal(new URL(url).pathname, "/api/v1/face-eye/features");
    assert.equal(options.headers["x-cv-source-id"], "camera-pc-01");
    assert.ok(options.headers.authorization.startsWith("Bearer "));
    return response(202, { data: { accepted: true } });
  };
  const forwarder = new LocalFastApiForwarder({ token: "x".repeat(40), fetchImpl, now: () => time, log: () => {} });

  await forwarder.pollOnce();
  await forwarder.pollOnce();
  assert.equal(forwards, 1);

  current = sourcePayload({ timestamp_unix: 1_800_000_001, pain_index: 14 });
  time += 100;
  await forwarder.pollOnce();
  assert.equal(forwards, 1, "ordinary samples respect the configured 2 Hz interval");
  time += 400;
  await forwarder.pollOnce();
  assert.equal(forwards, 2, "the latest pending sample is sent when the interval elapses");
});

test("episode transitions bypass the ordinary sample interval", async () => {
  let current = sourcePayload();
  let time = 1_800_000_000_000;
  let forwards = 0;
  const fetchImpl = async (_url, options) => {
    if (options.method === "GET") return response(200, current);
    forwards += 1;
    return response(202, { data: { accepted: true } });
  };
  const forwarder = new LocalFastApiForwarder({ token: "x".repeat(40), fetchImpl, now: () => time, log: () => {} });

  await forwarder.pollOnce();
  time += 50;
  current = sourcePayload({ timestamp_unix: 1_800_000_001, episode_pain: true });
  await forwarder.pollOnce();
  assert.equal(forwards, 2);
});

test("an unsent sample is discarded if it becomes stale during a transient API outage", async () => {
  const nowAtCapture = 1_800_000_000_000;
  let time = nowAtCapture;
  let current = sourcePayload();
  let forwards = 0;
  const fetchImpl = async (_url, options) => {
    if (options.method === "GET") return response(200, current);
    forwards += 1;
    return response(503, {});
  };
  const forwarder = new LocalFastApiForwarder({ token: "x".repeat(40), fetchImpl, now: () => time, log: () => {} });
  await forwarder.pollOnce();
  time += 6000;
  await forwarder.pollOnce();
  assert.equal(forwards, 1, "the expired retry is dropped rather than replayed");
  assert.equal(forwarder.pending, null);
});

test("sidecar permits only loopback FastAPI sources and HTTPS or loopback API targets", () => {
  const options = { token: "x".repeat(40), fetchImpl: async () => response(200) };
  assert.throws(() => new LocalFastApiForwarder({ ...options, sourceUrl: "http://192.0.2.10/api/face-eye/features" }), /loopback/);
  assert.throws(() => new LocalFastApiForwarder({ ...options, apiBase: "http://example.com" }), /HTTPS or loopback/);
});
