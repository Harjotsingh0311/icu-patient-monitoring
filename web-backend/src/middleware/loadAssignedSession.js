import mongoose from "mongoose";
import Patient from "../models/patient.model.js";
import MonitoringSession from "../models/monitoring-session.model.js";
import { canManageSession } from "../services/patient-access.js";

function notFound(response) {
  return response.status(404).json({
    error: { code: "SESSION_NOT_FOUND", message: "Monitoring session was not found." },
  });
}

export async function loadAssignedSession(request, response, next) {
  const id = request.params.sessionId;
  if (!mongoose.isValidObjectId(id)) return notFound(response);

  try {
    const session = await MonitoringSession.findById(id);
    if (!session) return notFound(response);
    const patient = await Patient.findById(session.patientId);
    if (!patient || !canManageSession(request.authUser, patient)) return notFound(response);

    request.monitoringSession = session;
    request.patient = patient;
    return next();
  } catch (error) {
    return next(error);
  }
}
