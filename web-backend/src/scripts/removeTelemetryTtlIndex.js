import "dotenv/config";
import mongoose from "mongoose";
import { connectDatabase } from "../db.js";
import TelemetryRecord from "../models/telemetry-record.model.js";

const indexName = "snapshots_received_ttl";

try {
  await connectDatabase();
  const indexes = await TelemetryRecord.collection.indexes();
  const ttlIndex = indexes.find((index) => index.name === indexName);

  if (!ttlIndex) {
    console.log(`No ${indexName} TTL index exists; no database change was needed.`);
  } else if (ttlIndex.expireAfterSeconds === undefined) {
    console.log(`Index ${indexName} exists without TTL expiry; no database change was needed.`);
  } else {
    await TelemetryRecord.collection.dropIndex(indexName);
    console.log(`Dropped TTL index ${indexName}. No documents were modified or deleted.`);
  }
} catch (error) {
  console.error(`TTL-index migration failed (${error?.name ?? "Error"}). No documents are intentionally modified by this script.`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
