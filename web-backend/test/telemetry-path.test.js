import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { LocalSessionConfigSync } from "../src/services/localSessionConfigSync.js";
import { LocalFastApiForwarder } from "../src/services/localFastApiForwarder.js";

test("Python-style feature reaches live snapshot through real HTTP lease sync and forwarding", async () => {
  const directory = await mkdtemp(join(tmpdir(), "face-eye-telemetry-path-"));
  const configFile = join(directory, "active_patient.json");
  const sessionId = "a".repeat(24);
  const startedAtUnixMs = Date.now() - 1000;
  let active = false;
  let localFeature = {};
  let latest = null;
  let uploads = 0;
  const server = createServer(async (request, response) => {
    const send = (status, value) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(value));
    };
    if (request.url.startsWith("/api/v1/face-eye/session-config?")) {
      return send(200, { data: active
        ? { active: true, patientRef: "P001", sessionId, startedAtUnixMs, expiresAtUnixMs: Date.now() + 5000 }
        : { active: false } });
    }
    if (request.url === "/local/features" && request.method === "GET") return send(200, localFeature);
    if (request.url === "/local/features" && request.method === "POST") {
      let body = "";
      for await (const chunk of request) body += chunk;
      localFeature = JSON.parse(body);
      return send(200, { received: true });
    }
    if (request.url === "/api/v1/face-eye/features" && request.method === "POST") {
      let body = "";
      for await (const chunk of request) body += chunk;
      const payload = JSON.parse(body);
      if (!active || request.headers["x-cv-session-id"] !== sessionId || request.headers["x-cv-source-id"] !== "camera-test" || payload.patient_id !== "P001") {
        return send(409, { error: { code: "NO_ACTIVE_SESSION" } });
      }
      uploads += 1;
      latest = { snapshot: payload, snapshotIsStale: false };
      return send(202, { data: { accepted: true, duplicate: false, sessionId, storedHistory: true } });
    }
    if (request.url === "/api/v1/patients/test/live") {
      return send(200, { data: { activeSession: active ? { id: sessionId, status: "active" } : null, latestState: active ? latest : null } });
    }
    return send(404, {});
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${server.address().port}`;
  const sync = new LocalSessionConfigSync({ apiBase: origin, token: "x".repeat(40), cvSourceId: "camera-test", configFile, fetchImpl: fetch, log: () => {} });
  const forwarder = new LocalFastApiForwarder({ sourceUrl: `${origin}/local/features`, apiBase: origin, token: "x".repeat(40), cvSourceId: "camera-test", getActiveLease: () => sync.getActiveLease(), fetchImpl: fetch, log: () => {} });
  try {
    await sync.pollOnce();
    await forwarder.pollOnce();
    assert.equal(uploads, 0);
    active = true;
    await sync.pollOnce();
    assert.equal(JSON.parse(await readFile(configFile, "utf8")).session_id, sessionId);
    const capturedAt = Date.now() / 1000;
    const pythonPayload = {
      patient_id: "P001", timestamp_unix: capturedAt,
      global_distress: 12, pain_index: 10, fear_index: 11, fatigue_index: 9,
      agitation_index: 8, tension_index: 7, respiratory_index: 6,
      behavior_state: "alert", face_confidence: 0.8,
    };
    await fetch(`${origin}/local/features`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(pythonPayload) });
    await sync.pollOnce(); // renewal must not move the session's capture boundary
    assert.equal(sync.getActiveLease().startedAtUnixMs, startedAtUnixMs);
    await forwarder.pollOnce();
    assert.equal(uploads, 1);
    const live = (await (await fetch(`${origin}/api/v1/patients/test/live`)).json()).data;
    assert.equal(live.activeSession.id, sessionId);
    assert.equal(live.latestState.snapshot.global_distress, pythonPayload.global_distress);
    active = false;
    await sync.pollOnce();
    await forwarder.pollOnce();
    assert.equal(uploads, 1);
  } finally {
    server.close();
    await rm(directory, { recursive: true, force: true });
  }
});
