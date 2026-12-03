import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import {
  canEditPatient,
  canManageSession,
  canReadPatient,
} from "../src/services/patient-access.js";
import {
  createPatientSchema,
  patientListQuerySchema,
  sessionEndSchema,
  sessionStartSchema,
  updatePatientSchema,
} from "../src/validators/workflow.schemas.js";

const objectId = () => new mongoose.Types.ObjectId();

test("patient creation accepts the minimum record and rejects unsupported identity fields", () => {
  const doctorId = objectId();
  const accepted = createPatientSchema.safeParse({
    patientRef: "p001",
    displayName: "Patient A",
    age: "48",
    admissionDate: "2026-01-01",
    assignedDoctorId: String(doctorId),
  });
  assert.equal(accepted.success, true);
  assert.equal(accepted.data.patientRef, "P001");
  assert.deepEqual(accepted.data.assignedNurseIds, []);

  const unsupported = createPatientSchema.safeParse({
    patientRef: "P002",
    displayName: "Patient B",
    age: 50,
    admissionDate: "2026-01-01",
    assignedDoctorId: String(doctorId),
    governmentId: "not-allowed",
  });
  assert.equal(unsupported.success, false);
});

test("patient update requires at least one allowed field", () => {
  assert.equal(updatePatientSchema.safeParse({}).success, false);
  assert.equal(updatePatientSchema.safeParse({ age: 51 }).success, true);
  assert.equal(updatePatientSchema.safeParse({ status: "archived" }).success, false);
});

test("patient list validation rejects NoSQL operator-shaped input and invalid page sizes", () => {
  assert.equal(patientListQuerySchema.safeParse({ status: { $ne: "archived" } }).success, false);
  assert.equal(patientListQuerySchema.safeParse({ limit: "101" }).success, false);
  assert.equal(patientListQuerySchema.safeParse({ q: "P00", limit: "20" }).success, true);
});

test("session start defaults legacy schema version and rejects extra fields", () => {
  const parsed = sessionStartSchema.safeParse({ cvSourceId: "camera-pc-01" });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.schemaVersion, "1.0");
  assert.equal(sessionStartSchema.safeParse({ cvSourceId: "camera-pc-01", patient_id: "P001" }).success, false);
});

test("session closure accepts only an ended status", () => {
  assert.equal(sessionEndSchema.safeParse({ status: "ended" }).success, true);
  assert.equal(sessionEndSchema.safeParse({ status: "active" }).success, false);
  assert.equal(sessionEndSchema.safeParse({ status: "ended", endedAt: "now" }).success, false);
});

test("patient permissions are scoped to assignments and nurses remain read-only", () => {
  const doctorId = objectId();
  const nurseId = objectId();
  const otherId = objectId();
  const patient = { assignedDoctorId: doctorId, assignedNurseIds: [nurseId] };
  const doctor = { id: String(doctorId), role: "doctor" };
  const nurse = { id: String(nurseId), role: "nurse" };
  const otherDoctor = { id: String(otherId), role: "doctor" };
  const admin = { id: String(otherId), role: "admin" };

  assert.equal(canReadPatient(doctor, patient), true);
  assert.equal(canEditPatient(doctor, patient), true);
  assert.equal(canReadPatient(nurse, patient), true);
  assert.equal(canEditPatient(nurse, patient), false);
  assert.equal(canReadPatient(otherDoctor, patient), false);
  assert.equal(canReadPatient(admin, patient), true);
  assert.equal(canEditPatient(admin, patient), true);
  assert.equal(canManageSession(nurse, patient), true);
  assert.equal(canManageSession(admin, patient), false);
});
