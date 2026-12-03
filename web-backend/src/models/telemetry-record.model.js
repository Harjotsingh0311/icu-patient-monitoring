import mongoose from "mongoose";

const { Schema } = mongoose;
const score = { type: Number, min: 0, max: 100, default: undefined };
const ratio = { type: Number, min: 0, max: 1, default: undefined };

const pipelinePayloadSchema = new Schema(
  {
    patient_id: { type: String, required: true, trim: true, maxlength: 32 },
    timestamp_unix: { type: Number, required: true, min: 0 },
    baseline_ready: { type: Boolean, default: undefined },
    global_distress: score,
    pain_index: score,
    fear_index: score,
    fatigue_index: score,
    agitation_index: score,
    tension_index: score,
    respiratory_index: score,
    behavior_state: {
      type: String,
      enum: ["alert", "drowsy", "eye_closed", "fixation", "scanning"],
      default: undefined,
    },
    gaze_yaw: { type: Number, default: undefined },
    gaze_pitch: { type: Number, default: undefined },
    gaze_variance: { type: Number, min: 0, default: undefined },
    fixation_duration: { type: Number, min: 0, default: undefined },
    recent_saccades: {
      type: Number,
      min: 0,
      validate: Number.isInteger,
      default: undefined,
    },
    eye_contact_ratio: ratio,
    face_confidence: ratio,
    episode_pain: { type: Boolean, default: undefined },
    episode_agitation: { type: Boolean, default: undefined },
    episode_fatigue: { type: Boolean, default: undefined },
    episode_fear: { type: Boolean, default: undefined },
    episode_eye_closure: { type: Boolean, default: undefined },
  },
  { _id: false, strict: true, minimize: false },
);

const telemetryRecordSchema = new Schema(
  {
    patientId: {
      type: Schema.Types.ObjectId,
      ref: "Patient",
      required: true,
    },
    sessionId: {
      type: Schema.Types.ObjectId,
      ref: "MonitoringSession",
      required: true,
    },
    sequence: {
      type: Number,
      min: 0,
      validate: Number.isInteger,
      default: undefined,
    },
    capturedAt: { type: Date, required: true },
    receivedAt: { type: Date, required: true, default: Date.now },
    schemaVersion: { type: String, default: "1.0", maxlength: 20 },
    units: {
      gazeAngles: {
        type: String,
        enum: ["radians", "degrees"],
        default: "radians",
      },
    },
    payload: { type: pipelinePayloadSchema, required: true },
  },
  {
    collection: "face_eye_snapshots",
    timestamps: true,
    strict: true,
    versionKey: false,
  },
);

telemetryRecordSchema.index({ sessionId: 1, receivedAt: 1 }, { name: "snapshots_session_received" });
telemetryRecordSchema.index({ patientId: 1, receivedAt: 1 }, { name: "snapshots_patient_received" });
telemetryRecordSchema.index(
  { sessionId: 1, sequence: 1 },
  {
    unique: true,
    name: "snapshots_session_sequence_unique",
    partialFilterExpression: { sequence: { $exists: true } },
  },
);
telemetryRecordSchema.index(
  { sessionId: 1, capturedAt: 1 },
  { unique: true, name: "snapshots_session_capture_unique" },
);

const TelemetryRecord =
  mongoose.models.TelemetryRecord || mongoose.model("TelemetryRecord", telemetryRecordSchema);
export default TelemetryRecord;
