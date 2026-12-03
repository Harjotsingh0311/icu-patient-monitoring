import mongoose from "mongoose";
import Patient from "../models/patient.model.js";
import { canEditPatient, canReadPatient } from "../services/patient-access.js";

function notFound(response) {
  return response.status(404).json({
    error: { code: "PATIENT_NOT_FOUND", message: "Patient record was not found." },
  });
}

export async function loadAccessiblePatient(request, response, next) {
  const id = request.params.patientId;
  if (!mongoose.isValidObjectId(id)) return notFound(response);

  try {
    const patient = await Patient.findById(id);
    if (!patient || !canReadPatient(request.authUser, patient)) return notFound(response);
    request.patient = patient;
    return next();
  } catch (error) {
    return next(error);
  }
}

export function requirePatientEditor(request, response, next) {
  if (!canEditPatient(request.authUser, request.patient)) {
    return response.status(403).json({
      error: { code: "FORBIDDEN", message: "You are not permitted to edit this patient record." },
    });
  }
  return next();
}
