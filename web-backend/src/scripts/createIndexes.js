import "dotenv/config";
import mongoose from "mongoose";
import { connectDatabase } from "../db.js";
import { LatestState, MonitoringEvent, MonitoringSession, Patient, TelemetryRecord, User } from "../models/index.js";

const models = [User, Patient, MonitoringSession, TelemetryRecord, MonitoringEvent, LatestState];

try {
  await connectDatabase();
  for (const model of models) {
    await model.createIndexes();
  }
  console.log("Declared non-TTL indexes created. Review existing database indexes separately.");
} catch (error) {
  console.error(`Index creation failed (${error?.name ?? "Error"}).`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
