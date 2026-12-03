import mongoose from "mongoose";

const { Schema } = mongoose;

const latestStateSchema = new Schema(
  {
    patientId: { type: Schema.Types.ObjectId, ref: "Patient", required: true },
    sessionId: { type: Schema.Types.ObjectId, ref: "MonitoringSession", required: true },
    snapshotId: { type: Schema.Types.ObjectId, ref: "TelemetryRecord", default: null },
    capturedAt: { type: Date, default: null },
    snapshotReceivedAt: { type: Date, default: null },
    receivedAt: { type: Date, required: true },
    snapshot: { type: Schema.Types.Mixed, default: undefined },
    lastSequence: { type: Number, min: 0, validate: Number.isInteger, default: undefined },
    baselineReady: { type: Boolean, default: undefined },
    pipelineVersion: { type: String, trim: true, maxlength: 120, default: undefined },
    cameraState: { type: String, enum: ["connected", "disconnected"], default: undefined },
    faceDetected: { type: Boolean, default: undefined },
  },
  {
    collection: "latest_states",
    timestamps: true,
    strict: true,
    versionKey: false,
  },
);

latestStateSchema.index({ sessionId: 1 }, { unique: true, name: "latest_state_session_unique" });
latestStateSchema.index({ patientId: 1, receivedAt: -1 }, { name: "latest_state_patient_received" });

const LatestState = mongoose.models.LatestState || mongoose.model("LatestState", latestStateSchema);
export default LatestState;
