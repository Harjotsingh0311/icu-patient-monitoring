import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { test } from "node:test";
import mongoose from "mongoose";
import { createApp } from "../src/app.js";
import { config } from "../src/config.js";
import Patient from "../src/models/patient.model.js";
import MonitoringSession from "../src/models/monitoring-session.model.js";
import LatestState from "../src/models/latest-state.model.js";
import MonitoringEvent from "../src/models/monitoring-event.model.js";
import TelemetryRecord from "../src/models/telemetry-record.model.js";
import { receiveFeatures } from "../src/controllers/telemetry.controller.js";
import { getSessionVideoFrame, receiveVideoFrame } from "../src/controllers/video.controller.js";

test("cross-origin video metadata is exposed only to configured origins", async () => {
  const server = createServer(createApp());
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const url = `http://127.0.0.1:${server.address().port}/api/v1/health`;
    const allowed = config.corsOrigins[0];
    assert.ok(allowed, "test needs a configured origin");
    const permitted = await fetch(url, { headers: { Origin: allowed } });
    assert.equal(permitted.headers.get("access-control-allow-origin"), allowed);
    assert.match(permitted.headers.get("access-control-expose-headers") || "", /X-Frame-Received-At/i);
    const rejected = await fetch(url, { headers: { Origin: "https://unapproved.example" } });
    assert.equal(rejected.headers.get("access-control-allow-origin"), null);
  } finally {
    server.close();
  }
});

test("video controller response supplies the timestamp header used by React", async () => {
  const originalSessionFind = MonitoringSession.findOne;
  const originalPatientFind = Patient.findById;
  try {
    MonitoringSession.findOne = () => ({ select: () => ({ lean: async () => ({ _id: "video-test-session", patientId: "video-test-patient" }) }) });
    Patient.findById = () => ({ select: () => ({ lean: async () => ({ status: "active" }) }) });
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
    const response = {
      status(code) { this.code = code; return this; },
      json(body) { this.body = body; return this; },
      set(headers) { this.headers = headers; return this; },
      send(body) { this.body = body; return this; },
    };
    await receiveVideoFrame({ get: (name) => name === "x-cv-source-id" ? "camera-pc-01" : undefined, body: jpeg }, response);
    assert.equal(response.code, 202);
    getSessionVideoFrame({ monitoringSession: { _id: "video-test-session", status: "active" } }, response);
    assert.equal(response.code, 200);
    assert.match(response.headers["X-Frame-Received-At"], /^\d{4}-\d{2}-\d{2}T/);
    assert.equal(response.headers["Cache-Control"], "no-store, private");
    assert.deepEqual(response.body, jpeg);
  } finally {
    MonitoringSession.findOne = originalSessionFind;
    Patient.findById = originalPatientFind;
  }
});

test("closure between telemetry lookup and persistence rejects writes", async () => {
  const originals = [
    [Patient, "findOne"], [MonitoringSession, "findOne"],
    [MonitoringSession, "updateOne"], [LatestState, "findOne"],
    [LatestState, "updateOne"], [MonitoringEvent, "create"],
    [MonitoringEvent, "updateOne"], [TelemetryRecord, "create"],
    [mongoose.connection, "transaction"],
  ].map(([object, name]) => [object, name, object[name]]);
  const unexpected = () => { throw new Error("Closed session received a downstream write"); };
  try {
    Patient.findOne = () => ({ select: () => ({ lean: async () => ({ _id: "patient", patientRef: "P001" }) }) });
    MonitoringSession.findOne = () => ({ then: (resolve) => resolve({ _id: "session" }) });
    mongoose.connection.transaction = async (work) => work({});
    MonitoringSession.updateOne = async (filter) => {
      assert.deepEqual(filter.status, { $in: ["active", "offline"] });
      assert.equal(filter.endedAt, null);
      return { matchedCount: 0 }; // End session committed after the earlier lookup.
    };
    LatestState.findOne = unexpected;
    LatestState.updateOne = unexpected;
    MonitoringEvent.create = unexpected;
    MonitoringEvent.updateOne = unexpected;
    TelemetryRecord.create = unexpected;
    const response = {
      status(code) { this.code = code; return this; },
      json(body) { this.body = body; return this; },
    };
    await receiveFeatures({
      body: {
        patient_id: "P001", timestamp_unix: Date.now() / 1000,
        global_distress: 1, pain_index: 1, fear_index: 1, fatigue_index: 1,
        agitation_index: 1, tension_index: 1, respiratory_index: 1,
        behavior_state: "alert", face_confidence: 1,
      },
      get: (name) => name === "x-cv-source-id" ? "camera-pc-01" : undefined,
    }, response);
    assert.equal(response.code, 409);
    assert.equal(response.body.error.code, "NO_ACTIVE_SESSION");
  } finally {
    for (const [object, name, original] of originals) object[name] = original;
  }
});
