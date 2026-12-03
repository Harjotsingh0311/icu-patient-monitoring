import { Router } from "express";
import {
  archivePatient,
  createPatient,
  getPatient,
  listPatients,
  updatePatient,
} from "../controllers/patient.controller.js";
import { getPatientLiveState } from "../controllers/live.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { loadAccessiblePatient, requirePatientEditor } from "../middleware/loadPatient.js";
import { requireRole } from "../middleware/requireRole.js";

const router = Router();
const clinicalStaff = requireRole("admin", "doctor", "nurse");

router.get("/", authenticate, clinicalStaff, listPatients);
router.post("/", authenticate, requireRole("admin", "doctor"), createPatient);
router.get("/:patientId/live", authenticate, requireRole("doctor", "nurse"), loadAccessiblePatient, getPatientLiveState);
router.get("/:patientId", authenticate, clinicalStaff, loadAccessiblePatient, getPatient);
router.patch(
  "/:patientId",
  authenticate,
  requireRole("admin", "doctor"),
  loadAccessiblePatient,
  requirePatientEditor,
  updatePatient,
);
router.delete(
  "/:patientId",
  authenticate,
  requireRole("admin"),
  loadAccessiblePatient,
  archivePatient,
);

export default router;
