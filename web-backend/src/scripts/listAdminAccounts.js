import mongoose from "mongoose";
import { connectDatabase } from "../db.js";
import User from "../models/user.model.js";

try {
  await connectDatabase();

  const admins = await User.find({ role: "admin" })
    .select("displayName email status");

  console.log("\nAdmin accounts:");

  for (const admin of admins) {
    console.log({
      name: admin.displayName,
      email: admin.email,
      status: admin.status,
    });
  }

  if (admins.length === 0) {
    console.log("No admin accounts found.");
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect().catch(() => {});
}