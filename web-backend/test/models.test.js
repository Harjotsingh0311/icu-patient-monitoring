import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {
  LatestState,
  MonitoringEvent,
  MonitoringSession,
  Patient,
  TelemetryRecord,
  User,
} from "../src/models/index.js";

const id = () => new mongoose.Types.ObjectId();

async function validationMessage(document) {
  try {
    await document.validate();
    return "";
  } catch (error) {
    return error.message;
  }
}

test("User accepts documented roles and normalizes email", async () => {
  const user = new User({
    displayName: "Demo Nurse",
    email: "  Demo.Nurse@example.org ",
    passwordHash: "$2b$12$01234567890123456789012345678901234567890123456789012",
    role: "nurse",
  });

  assert.equal(user.email, "demo.nurse@example.org");
  assert.equal(await validationMessage(user), "");
  assert.equal(user.passwordHash, "$2b$12$01234567890123456789012345678901234567890123456789012");
  assert.equal(User.schema.path("passwordHash").options.select, false);
});

test("User rejects unsupported roles", async () => {
  const user = new User({
    displayName: "Demo User",
    email: "demo@example.org",
    passwordHash: "a-valid-placeholder-hash-value",
    role: "superuser",
  });

  assert.match(await validationMessage(user), /role/);
});

test("Patient requires minimal fields and strips unsupported personal data", async () => {
  const patient = new Patient({
    patientRef: "p001",
    displayName: "Patient A",
    age: 44,
    admissionDate: new Date("2026-01-01T00:00:00Z"),
    assignedDoctorId: id(),
    assignedNurseIds: [id()],
    bedLabel: "ICU-01",
    createdBy: id(),
    updatedBy: id(),
    homeAddress: "must not persist",
    governmentId: "must not persist",
  });

  assert.equal(patient.patientRef, "P001");
  assert.equal(await validationMessage(patient), "");
  assert.equal(patient.get("homeAddress"), undefined);
  assert.equal(patient.get("governmentId"), undefined);
  assert.equal(patient.status, "active");
});

test("Patient rejects non-integer age", async () => {
  const patient = new Patient({
    patientRef: "P002",
    displayName: "Patient B",
    age: 44.5,
    admissionDate: new Date(),
    assignedDoctorId: id(),
    createdBy: id(),
    updatedBy: id(),
  });

  assert.match(await validationMessage(patient), /age/);
});

test("MonitoringSession defaults to an open active session", async () => {
  const session = new MonitoringSession({
    patientId: id(),
    startedBy: id(),
    cvSourceId: "camera-pc-01",
  });

  assert.equal(await validationMessage(session), "");
  assert.equal(session.status, "active");
  assert.equal(session.endedAt, null);
  assert.equal(session.schemaVersion, "1.0");
});

test("Telemetry keeps missing gaze values absent and accepts explicit null", async () => {
  const telemetry = new TelemetryRecord({
    patientId: id(),
    sessionId: id(),
    capturedAt: new Date("2026-01-01T00:00:00Z"),
    payload: {
      patient_id: "P001",
      timestamp_unix: 1767225600,
      global_distress: 0,
      gaze_pitch: null,
    },
  });

  assert.equal(await validationMessage(telemetry), "");
  assert.equal(telemetry.payload.gaze_yaw, undefined);
  assert.equal(telemetry.payload.gaze_pitch, null);
  assert.equal(telemetry.units.gazeAngles, "radians");
  assert.equal(telemetry.schemaVersion, "1.0");
});

test("Telemetry rejects out-of-range scores and negative saccade counts", async () => {
  const telemetry = new TelemetryRecord({
    patientId: id(),
    sessionId: id(),
    capturedAt: new Date(),
    payload: {
      patient_id: "P001",
      timestamp_unix: 1767225600,
      pain_index: 101,
      recent_saccades: -1,
    },
  });

  const message = await validationMessage(telemetry);
  assert.match(message, /pain_index/);
  assert.match(message, /recent_saccades/);
});

test("MonitoringEvent accepts only pipeline episode types", async () => {
  const event = new MonitoringEvent({
    patientId: id(),
    sessionId: id(),
    eventType: "EYE_CLOSURE",
    startedAt: new Date(),
  });

  assert.equal(await validationMessage(event), "");
  assert.equal(event.status, "active");

  const unsupported = new MonitoringEvent({
    patientId: id(),
    sessionId: id(),
    eventType: "HEART_RATE_ALERT",
    startedAt: new Date(),
  });
  assert.match(await validationMessage(unsupported), /eventType/);
});

test("LatestState stores actual session presence and declares one latest state per session", async () => {
  const state = new LatestState({
    patientId: id(),
    sessionId: id(),
    receivedAt: new Date(),
    snapshotReceivedAt: new Date(),
    cameraState: "connected",
    faceDetected: false,
    baselineReady: true,
  });

  assert.equal(await validationMessage(state), "");
  assert.equal(state.faceDetected, false);
  assert.ok(state.snapshotReceivedAt instanceof Date);
  assert.ok(
    LatestState.schema.indexes().some(([, options]) => options.name === "latest_state_session_unique"),
  );
});

test("Required indexes are declared without a telemetry TTL retention policy", () => {
  const indexes = TelemetryRecord.schema.indexes();
  assert.equal(
    indexes.some(([, options]) => options.expireAfterSeconds !== undefined),
    false,
  );
  assert.ok(
    MonitoringSession.schema.indexes().some(([, options]) => options.name === "sessions_one_open_per_patient"),
  );
  assert.ok(
    Patient.schema.indexes().some(([, options]) => options.name === "patients_ref_unique"),
  );
  assert.ok(
    MonitoringEvent.schema.indexes().some(([, options]) => options.name === "events_session_started"),
  );
});
