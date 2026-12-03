import mongoose from "mongoose";
import { config } from "./config.js";

export async function connectDatabase() {
if (!config.mongoUri) {
throw new Error("MONGODB_URI is missing from the backend environment.");
}

await mongoose.connect(config.mongoUri, {
serverSelectionTimeoutMS: 10000,
autoIndex: false,
});

console.log("MongoDB Atlas connected successfully.");
}
