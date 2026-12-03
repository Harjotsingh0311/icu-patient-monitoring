import mongoose from "mongoose";
import Patient from "../models/patient.model.js";
import User from "../models/user.model.js";
import { createPatientSchema, patientListQuerySchema, updatePatientSchema } from "../validators/workflow.schemas.js";

function invalidInput(response, issues) {
  return response.status(422).json({
    error: {
      code: "VALIDATION_ERROR",
      message: "Request validation failed.",
      details: issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
    },
  });
}

function patientDto(patient) {
  return {
    id: String(patient._id),
    patientRef: patient.patientRef,
    displayName: patient.displayName,
    age: patient.age,
    admissionDate: patient.admissionDate,
    admissionReason: patient.admissionReason ?? null,
    assignedDoctorId: String(patient.assignedDoctorId),
    assignedNurseIds: (patient.assignedNurseIds || []).map(String),
    bedLabel: patient.bedLabel ?? null,
    status: patient.status,
    archivedAt: patient.archivedAt,
    createdBy: patient.createdBy ? String(patient.createdBy) : null,
    updatedBy: patient.updatedBy ? String(patient.updatedBy) : null,
    createdAt: patient.createdAt,
    updatedAt: patient.updatedAt,
  };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function validateAssignments(assignedDoctorId, assignedNurseIds) {
  const doctor = await User.exists({ _id: assignedDoctorId, role: "doctor", status: "active" });
  if (!doctor) return { field: "assignedDoctorId", message: "An active doctor account is required." };

  if (assignedNurseIds.length > 0) {
    const nurses = await User.countDocuments({
      _id: { $in: assignedNurseIds },
      role: "nurse",
      status: "active",
    });
    if (nurses !== assignedNurseIds.length) {
      return { field: "assignedNurseIds", message: "All assigned nurses must be active nurse accounts." };
    }
  }
  return null;
}

function duplicateReference(response) {
  return response.status(409).json({
    error: { code: "PATIENT_REF_IN_USE", message: "That patient reference is already in use." },
  });
}

export async function listPatients(request, response) {
  const parsed = patientListQuerySchema.safeParse(request.query);
  if (!parsed.success) return invalidInput(response, parsed.error.issues);

  const { q, bed, status, limit, cursor } = parsed.data;
  const filter = { status: status || "active" };
  if (request.authUser.role === "doctor") filter.assignedDoctorId = request.authUser.id;
  if (request.authUser.role === "nurse") filter.assignedNurseIds = request.authUser.id;
  if (bed) filter.bedLabel = bed;
  if (q) {
    const expression = new RegExp(escapeRegex(q), "i");
    filter.$or = [
      { patientRef: expression },
      { displayName: expression },
      { bedLabel: expression },
    ];
  }
  if (cursor) filter._id = { $gt: new mongoose.Types.ObjectId(cursor) };

  const records = await Patient.find(filter).sort({ _id: 1 }).limit(limit + 1).lean();
  const hasMore = records.length > limit;
  const page = hasMore ? records.slice(0, limit) : records;
  return response.json({
    data: {
      items: page.map(patientDto),
      nextCursor: hasMore ? String(page.at(-1)._id) : null,
    },
  });
}

export async function getPatient(request, response) {
  return response.json({ data: { patient: patientDto(request.patient) } });
}

export async function createPatient(request, response) {
  const parsed = createPatientSchema.safeParse(request.body);
  if (!parsed.success) return invalidInput(response, parsed.error.issues);

  const assignmentError = await validateAssignments(
    parsed.data.assignedDoctorId,
    parsed.data.assignedNurseIds,
  );
  if (assignmentError) return invalidInput(response, [{ path: [assignmentError.field], message: assignmentError.message }]);

  if (await Patient.exists({ patientRef: parsed.data.patientRef })) return duplicateReference(response);

  try {
    const patient = await Patient.create({
      ...parsed.data,
      createdBy: request.authUser.id,
      updatedBy: request.authUser.id,
    });
    return response.status(201).json({ data: { patient: patientDto(patient) } });
  } catch (error) {
    if (error?.code === 11000) return duplicateReference(response);
    throw error;
  }
}

export async function updatePatient(request, response) {
  const parsed = updatePatientSchema.safeParse(request.body);
  if (!parsed.success) return invalidInput(response, parsed.error.issues);

  const assignedDoctorId = parsed.data.assignedDoctorId ?? String(request.patient.assignedDoctorId);
  const assignedNurseIds = parsed.data.assignedNurseIds ?? request.patient.assignedNurseIds.map(String);
  if (parsed.data.assignedDoctorId !== undefined || parsed.data.assignedNurseIds !== undefined) {
    const assignmentError = await validateAssignments(assignedDoctorId, assignedNurseIds);
    if (assignmentError) return invalidInput(response, [{ path: [assignmentError.field], message: assignmentError.message }]);
  }

  const patient = await Patient.findByIdAndUpdate(
    request.patient._id,
    { $set: { ...parsed.data, updatedBy: request.authUser.id } },
    { new: true, runValidators: true },
  ).lean();
  if (!patient) {
    return response.status(404).json({
      error: { code: "PATIENT_NOT_FOUND", message: "Patient record was not found." },
    });
  }
  return response.json({ data: { patient: patientDto(patient) } });
}

export async function archivePatient(request, response) {
  const patient = await Patient.findByIdAndUpdate(
    request.patient._id,
    { $set: { status: "archived", archivedAt: request.patient.archivedAt ?? new Date(), updatedBy: request.authUser.id } },
    { new: true, runValidators: true },
  ).lean();
  return response.json({ data: { patient: patientDto(patient) } });
}
