import mongoose from "mongoose";

const sessionSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Patient",
      required: true,
    },
    startedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    cvSourceId: { type: String, required: true, trim: true, maxlength: 120 },
    startedAt: { type: Date, required: true, default: Date.now },
    endedAt: { type: Date, default: null },
    endedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    status: {
      type: String,
      enum: ["active", "offline", "ended"],
      default: "active",
      required: true,
    },
    lastPayloadAt: { type: Date, default: null },
    schemaVersion: { type: String, default: "1.0", maxlength: 20 },
    pipelineVersion: { type: String, trim: true, maxlength: 120 },
    baselineReady: { type: Boolean, default: undefined },
  },
  {
    collection: "monitoring_sessions",
    timestamps: true,
    strict: true,
    versionKey: false,
  },
);

sessionSchema.index({ patientId: 1, startedAt: -1 }, { name: "sessions_patient_started" });
sessionSchema.index(
  { patientId: 1 },
  {
    unique: true,
    name: "sessions_one_open_per_patient",
    partialFilterExpression: { status: { $in: ["active", "offline"] } },
  },
);
sessionSchema.index(
  { cvSourceId: 1 },
  {
    unique: true,
    name: "sessions_one_open_per_source",
    partialFilterExpression: { status: { $in: ["active", "offline"] } },
  },
);

const MonitoringSession =
  mongoose.models.MonitoringSession || mongoose.model("MonitoringSession", sessionSchema);
export default MonitoringSession;
