import mongoose from "mongoose";

const patientSchema = new mongoose.Schema(
  {
    patientRef: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 32,
      match: /^[A-Z0-9][A-Z0-9_-]*$/,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 120,
    },
    age: {
      type: Number,
      required: true,
      min: 0,
      max: 120,
      validate: {
        validator: Number.isInteger,
        message: "Age must be a whole number of years.",
      },
    },
    admissionDate: { type: Date, required: true },
    admissionReason: { type: String, trim: true, maxlength: 500 },
    assignedDoctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    assignedNurseIds: [
      { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    ],
    bedLabel: { type: String, trim: true, maxlength: 50 },
    status: {
      type: String,
      enum: ["active", "discharged", "archived"],
      default: "active",
      required: true,
    },
    archivedAt: { type: Date, default: null },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    collection: "patients",
    timestamps: true,
    strict: true,
    versionKey: false,
  },
);

patientSchema.index({ patientRef: 1 }, { unique: true, name: "patients_ref_unique" });
patientSchema.index({ status: 1, displayName: 1 }, { name: "patients_status_name" });
patientSchema.index({ assignedDoctorId: 1, status: 1 }, { name: "patients_doctor_status" });
patientSchema.index({ assignedNurseIds: 1, status: 1 }, { name: "patients_nurse_status" });

const Patient = mongoose.models.Patient || mongoose.model("Patient", patientSchema);
export default Patient;
