import assert from "node:assert/strict";
import test from "node:test";
import { LocalFastApiForwarder } from "../src/services/localFastApiForwarder.js";
import { LocalVideoForwarder } from "../src/services/localVideoForwarder.js";
import { LocalSessionConfigSync } from "../src/services/localSessionConfigSync.js";

const ids = ["a".repeat(24), "b".repeat(24)];
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
const frame = (bytes = jpeg) => new Response(bytes, { status: 200, headers: { "content-type": "image/jpeg" } });
const feature = (patient_id, timestamp_unix) => ({
  patient_id, timestamp_unix, global_distress: 1, pain_index: 1, fear_index: 1,
  fatigue_index: 1, agitation_index: 1, tension_index: 1, respiratory_index: 1,
  behavior_state: "alert", face_confidence: 1,
});

test("lease sync reports idle, active, ended and expired states without exposing identity", async () => {
  let now = 1_800_000_000_000;
  const originalNow = Date.now;
  Date.now = () => now;
  let active = false;
  const sync = new LocalSessionConfigSync({
    apiBase: "http://127.0.0.1:4000", token: "x".repeat(40), cvSourceId: "camera-test",
    fetchImpl: async () => json(200, { data: active
      ? { active: true, patientRef: "P001", sessionId: ids[0], startedAtUnixMs: now - 1000, expiresAtUnixMs: now + 5000 }
      : { active: false } }),
    log: () => {},
  });
  sync._writeState = async () => {};
  try {
    await sync.pollOnce();
    assert.equal(sync.getActiveLease(now), null);
    active = true;
    await sync.pollOnce();
    assert.equal(sync.getActiveLease(now).sessionId, ids[0]);
    now += 5001;
    assert.equal(sync.getActiveLease(now), null);
    active = false;
    await sync.pollOnce();
    assert.equal(sync.getActiveLease(now), null);
  } finally {
    Date.now = originalNow;
  }
});

test("telemetry uploads only fresh matching samples under the current lease", async () => {
  let now = 1_800_000_000_000;
  let lease = null;
  let payload = feature("P001", now / 1000);
  const posts = [];
  const logs = [];
  const forwarder = new LocalFastApiForwarder({
    token: "x".repeat(40), now: () => now, getActiveLease: () => lease,
    log: (message) => logs.push(message),
    fetchImpl: async (_url, options) => {
      if (options.method === "GET") return json(200, payload);
      posts.push(options);
      return json(202, { data: { accepted: true } });
    },
  });
  await forwarder.pollOnce();
  assert.equal(posts.length, 0);
  lease = { sessionId: ids[0], patientRef: "P001", startedAtUnixMs: now - 1000, expiresAtUnixMs: now + 5000 };
  await forwarder.pollOnce();
  assert.equal(posts.length, 1);
  assert.equal(posts[0].headers["x-cv-session-id"], ids[0]);
  payload = feature("P002", now / 1000 + 0.1);
  await forwarder.pollOnce();
  assert.equal(posts.length, 1);
  lease = null;
  await forwarder.pollOnce();
  assert.equal(forwarder.pending, null);
  lease = { sessionId: ids[1], patientRef: "P002", startedAtUnixMs: now + 500, expiresAtUnixMs: now + 5000 };
  await forwarder.pollOnce();
  assert.equal(posts.length, 1, "cached pre-lease sample is not sent to a new session");
  now += 600;
  payload = feature("P002", now / 1000);
  await forwarder.pollOnce();
  assert.equal(posts.length, 2);
  assert.equal(posts[1].headers["x-cv-session-id"], ids[1]);
  now += 6000;
  await forwarder.pollOnce();
  assert.equal(posts.length, 2, "expired lease pauses uploads");
  assert.ok(logs.some((message) => message.includes("paused")));
  assert.ok(logs.every((message) => !message.includes("P001") && !message.includes("P002")));
});

test("stale and future telemetry are rejected locally and state logs do not repeat", async () => {
  let now = 1_800_000_000_000;
  let payload = feature("P001", now / 1000 - 10);
  let posts = 0;
  const logs = [];
  const forwarder = new LocalFastApiForwarder({
    token: "x".repeat(40), now: () => now,
    getActiveLease: () => ({ sessionId: ids[0], patientRef: "P001", startedAtUnixMs: now - 20_000, expiresAtUnixMs: now + 5000 }),
    log: (message) => logs.push(message),
    fetchImpl: async (_url, options) => {
      if (options.method === "GET") return json(200, payload);
      posts += 1;
      return json(202, {});
    },
  });
  await forwarder.pollOnce();
  await forwarder.pollOnce();
  assert.equal(logs.filter((message) => message.includes("sample age exceeds")).length, 1);
  payload = feature("P001", now / 1000 + 10);
  await forwarder.pollOnce();
  assert.equal(posts, 0);
  assert.ok(logs.some((message) => message.includes("ahead of this computer clock")));
});

test("video waits for a changed frame after activation and stops on expiry", async () => {
  let lease = null;
  let bytes = jpeg;
  let posts = 0;
  const forwarder = new LocalVideoForwarder({
    token: "x".repeat(40), getActiveLease: () => lease, log: () => {},
    fetchImpl: async (_url, options) => {
      if (options.method === "GET") return frame(bytes);
      posts += 1;
      assert.equal(options.headers["x-cv-session-id"], ids[0]);
      return json(202, {});
    },
  });
  await forwarder.pollOnce();
  lease = { sessionId: ids[0], patientRef: "P001" };
  await forwarder.pollOnce();
  assert.equal(posts, 0);
  bytes = Buffer.from([0xff, 0xd8, 0xff, 0x01, 0xd9]);
  await forwarder.pollOnce();
  assert.equal(posts, 1);
  lease = null;
  await forwarder.pollOnce();
  assert.equal(posts, 1);
});

test("unexpected 409 reports only a sanitized code and explanation", async () => {
  let now = 1_800_000_000_000;
  const logs = [];
  const forwarder = new LocalFastApiForwarder({
    token: "x".repeat(40), now: () => now,
    getActiveLease: () => ({ sessionId: ids[0], patientRef: "P001", startedAtUnixMs: now - 1000, expiresAtUnixMs: now + 5000 }),
    log: (message) => logs.push(message),
    fetchImpl: async (_url, options) => options.method === "GET"
      ? json(200, feature("P001", now / 1000))
      : json(409, { error: { code: "SESSION_ID_MISMATCH", message: "private patient details" } }),
  });
  await forwarder.pollOnce();
  assert.ok(logs.some((message) => message.includes("SESSION_ID_MISMATCH")));
  assert.ok(logs.every((message) => !message.includes("private patient details")));
});

test("video conflict logging excludes response details and a new session waits for a new frame", async () => {
  let lease = { sessionId: ids[0], patientRef: "P001" };
  let bytes = jpeg;
  const logs = [];
  const uploads = [];
  const forwarder = new LocalVideoForwarder({
    token: "x".repeat(40), getActiveLease: () => lease, log: (message) => logs.push(message),
    fetchImpl: async (_url, options) => {
      if (options.method === "GET") return frame(bytes);
      uploads.push(options.headers["x-cv-session-id"]);
      return json(409, { error: { code: "NO_ACTIVE_SESSION", message: "private frame details" } });
    },
  });
  await forwarder.pollOnce();
  bytes = Buffer.from([0xff, 0xd8, 0xff, 0x02, 0xd9]);
  await forwarder.pollOnce();
  assert.deepEqual(uploads, [ids[0]]);
  assert.ok(logs.some((message) => message.includes("NO_ACTIVE_SESSION")));
  assert.ok(logs.every((message) => !message.includes("private frame details")));
  lease = { sessionId: ids[1], patientRef: "P002" };
  await forwarder.pollOnce();
  assert.deepEqual(uploads, [ids[0]], "cached frame is not uploaded under the new session");
});

test("a failed lease-file write leaves the bridge inactive", async () => {
  const sync = new LocalSessionConfigSync({
    apiBase: "http://127.0.0.1:4000", token: "x".repeat(40), cvSourceId: "camera-test",
    fetchImpl: async () => json(200, { data: {
      active: true, patientRef: "P001", sessionId: ids[0], startedAtUnixMs: Date.now() - 1000, expiresAtUnixMs: Date.now() + 5000,
    } }),
    log: () => {},
  });
  sync._writeState = async () => { throw new Error("fixture disk failure"); };
  await sync.pollOnce();
  assert.equal(sync.getActiveLease(), null);
});

test("a queued sample is discarded when the session changes during an API outage", async () => {
  let now = 1_800_000_000_000;
  let lease = { sessionId: ids[0], patientRef: "P001", startedAtUnixMs: now - 1000, expiresAtUnixMs: now + 5000 };
  let payload = feature("P001", now / 1000);
  const uploaded = [];
  const forwarder = new LocalFastApiForwarder({
    token: "x".repeat(40), now: () => now, getActiveLease: () => lease, log: () => {},
    fetchImpl: async (_url, options) => {
      if (options.method === "GET") return json(200, payload);
      uploaded.push(options.headers["x-cv-session-id"]);
      return uploaded.length === 1 ? json(503, {}) : json(202, {});
    },
  });
  await forwarder.pollOnce();
  assert.ok(forwarder.pending);
  lease = { sessionId: ids[1], patientRef: "P002", startedAtUnixMs: now + 10, expiresAtUnixMs: now + 5000 };
  await forwarder.pollOnce();
  assert.equal(forwarder.pending, null);
  assert.deepEqual(uploaded, [ids[0]]);
  now += 100;
  payload = feature("P002", now / 1000);
  await forwarder.pollOnce();
  assert.deepEqual(uploaded, [ids[0], ids[1]]);
});
