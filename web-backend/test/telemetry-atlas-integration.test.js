import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import test from "node:test";
import mongoose from "mongoose";
import { parse } from "dotenv";
import { createApp } from "../src/app.js";
import { config } from "../src/config.js";
import { issueAccessToken } from "../src/services/auth.service.js";
import { LocalSessionConfigSync } from "../src/services/localSessionConfigSync.js";
import { LocalFastApiForwarder } from "../src/services/localFastApiForwarder.js";
import User from "../src/models/user.model.js";
import Patient from "../src/models/patient.model.js";
import MonitoringSession from "../src/models/monitoring-session.model.js";
import LatestState from "../src/models/latest-state.model.js";
import TelemetryRecord from "../src/models/telemetry-record.model.js";
import MonitoringEvent from "../src/models/monitoring-event.model.js";

test("isolated Atlas path persists forwarded telemetry and serves authenticated live metrics", {
  skip: process.env.FACE_EYE_RUN_INTEGRATION !== "1",
}, async () => {
  const local = parse(readFileSync(new URL("../.env", import.meta.url)));
  const target = new URL(config.mongoUri);
  const research = new URL(local.MONGODB_URI);
  assert.notEqual(target.pathname, research.pathname, "integration test must not target the research database");
  assert.match(decodeURIComponent(target.pathname), /test|staging|sandbox/i);
  assert.ok(config.cvServiceToken.length >= 32 && config.jwtSecret.length >= 32);

  const suffix = randomUUID().replaceAll("-", "").slice(0, 16);
  const doctorId = new mongoose.Types.ObjectId();
  const patientId = new mongoose.Types.ObjectId();
  const sessionId = new mongoose.Types.ObjectId();
  const patientRef = `T${suffix.toUpperCase()}`;
  const cvSourceId = `integration-${suffix}`;
  const directory = await mkdtemp(join(tmpdir(), "face-eye-atlas-path-"));
  let api;
  let localSource;
  let localPayload = {};
  try {
    await mongoose.connect(config.mongoUri, { autoIndex: false, serverSelectionTimeoutMS: 10000 });
    await User.create({ _id: doctorId, displayName: "Test Doctor", email: `${suffix}@test.invalid`, passwordHash: "fixture-only-not-a-real-password-hash", role: "doctor" });
    await Patient.create({ _id: patientId, patientRef, displayName: "Test Patient", age: 30, admissionDate: new Date(), assignedDoctorId: doctorId, assignedNurseIds: [], createdBy: doctorId, updatedBy: doctorId });
    await MonitoringSession.create({ _id: sessionId, patientId, startedBy: doctorId, cvSourceId, status: "active" });

    api = createServer(createApp());
    api.listen(0, "127.0.0.1");
    await once(api, "listening");
    localSource = createServer((_request, response) => {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify(localPayload));
    });
    localSource.listen(0, "127.0.0.1");
    await once(localSource, "listening");
    const apiBase = `http://127.0.0.1:${api.address().port}`;
    const sourceUrl = `http://127.0.0.1:${localSource.address().port}/features`;
    const sync = new LocalSessionConfigSync({ apiBase, token: config.cvServiceToken, cvSourceId, configFile: join(directory, "active_patient.json"), log: () => {} });
    const forwarder = new LocalFastApiForwarder({ sourceUrl, apiBase, token: config.cvServiceToken, cvSourceId, getActiveLease: () => sync.getActiveLease(), log: () => {} });

    await sync.pollOnce();
    assert.equal(sync.getActiveLease()?.sessionId, String(sessionId));
    const capturedAt = Date.now() / 1000;
    localPayload = {
      patient_id: patientRef, timestamp_unix: capturedAt,
      global_distress: 12, pain_index: 10, fear_index: 11, fatigue_index: 9,
      agitation_index: 8, tension_index: 7, respiratory_index: 6,
      behavior_state: "alert", face_confidence: 0.8,
    };
    await sync.pollOnce();
    await forwarder.pollOnce();
    let stored = await LatestState.findOne({ sessionId }).lean();
    assert.equal(stored?.snapshot?.global_distress, 12);
    await new Promise((resolve) => setTimeout(resolve, 550));
    await sync.pollOnce();
    localPayload = { ...localPayload, timestamp_unix: Date.now() / 1000, global_distress: 13 };
    await forwarder.pollOnce();
    stored = await LatestState.findOne({ sessionId }).lean();
    assert.equal(stored?.snapshot?.global_distress, 13, "live metrics continue updating after lease renewal");
    const token = issueAccessToken({ _id: doctorId, role: "doctor", tokenVersion: 0 });
    const liveResponse = await fetch(`${apiBase}/api/v1/patients/${patientId}/live`, { headers: { authorization: `Bearer ${token}` } });
    assert.equal(liveResponse.status, 200);
    const live = (await liveResponse.json()).data;
    assert.equal(live.activeSession.id, String(sessionId));
    assert.equal(live.latestState.snapshot.global_distress, 13);
    assert.equal(await TelemetryRecord.countDocuments({ sessionId }), 1);
  } finally {
    if (api) await new Promise((resolve) => api.close(resolve));
    if (localSource) await new Promise((resolve) => localSource.close(resolve));
    if (mongoose.connection.readyState === 1) {
      await MonitoringEvent.deleteMany({ sessionId });
      await TelemetryRecord.deleteMany({ sessionId });
      await LatestState.deleteMany({ sessionId });
      await MonitoringSession.deleteOne({ _id: sessionId });
      await Patient.deleteOne({ _id: patientId });
      await User.deleteOne({ _id: doctorId });
    }
    await mongoose.disconnect().catch(() => {});
    await rm(directory, { recursive: true, force: true });
  }
});
