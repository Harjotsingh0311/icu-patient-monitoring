import { Router } from "express";
import {
  endSession,
  getSession,
  listPatientSessions,
  startSession,
} from "../controllers/session.controller.js";
import {
  getSessionHistorySummary,
  listSessionEvents,
  listSessionHistory,
} from "../controllers/history.controller.js";
import { getSessionVideoFrame } from "../controllers/video.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { loadAccessiblePatient } from "../middleware/loadPatient.js";
import { loadAssignedSession } from "../middleware/loadAssignedSession.js";
import { requireRole } from "../middleware/requireRole.js";

const router = Router();
const assignedStaff = requireRole("doctor", "nurse");

router.post(
  "/patients/:patientId/sessions",
  authenticate,
  assignedStaff,
  loadAccessiblePatient,
  startSession,
);
router.get(
  "/patients/:patientId/sessions",
  authenticate,
  assignedStaff,
  loadAccessiblePatient,
  listPatientSessions,
);
router.get("/sessions/:sessionId", authenticate, assignedStaff, loadAssignedSession, getSession);
router.get("/sessions/:sessionId/history", authenticate, assignedStaff, loadAssignedSession, listSessionHistory);
router.get("/sessions/:sessionId/events", authenticate, assignedStaff, loadAssignedSession, listSessionEvents);
router.get("/sessions/:sessionId/summary", authenticate, assignedStaff, loadAssignedSession, getSessionHistorySummary);
router.get("/sessions/:sessionId/video/latest", authenticate, assignedStaff, loadAssignedSession, getSessionVideoFrame);
router.patch("/sessions/:sessionId", authenticate, assignedStaff, loadAssignedSession, endSession);

export default router;
