import mongoose from "mongoose";

const eventSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Patient",
      required: true,
    },
    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MonitoringSession",
      required: true,
    },
    eventType: {
      type: String,
      required: true,
      enum: ["PAIN", "AGITATION", "EYE_CLOSURE", "FATIGUE", "FEAR"],
    },
    startedAt: { type: Date, required: true },
    endedAt: { type: Date, default: null },
    durationSeconds: { type: Number, min: 0, default: undefined },
    peakValue: { type: Number, min: 0, max: 100, default: undefined },
    status: {
      type: String,
      enum: ["active", "completed"],
      default: "active",
      required: true,
    },
  },
  {
    collection: "monitoring_events",
    timestamps: true,
    strict: true,
    versionKey: false,
  },
);

eventSchema.index({ sessionId: 1, startedAt: 1 }, { name: "events_session_started" });
eventSchema.index({ patientId: 1, startedAt: 1 }, { name: "events_patient_started" });
eventSchema.index({ status: 1, startedAt: -1 }, { name: "events_status_started" });
eventSchema.index(
  { sessionId: 1, eventType: 1 },
  {
    unique: true,
    name: "events_one_active_type_per_session",
    partialFilterExpression: { status: "active" },
  },
);

const MonitoringEvent =
  mongoose.models.MonitoringEvent || mongoose.model("MonitoringEvent", eventSchema);
export default MonitoringEvent;
