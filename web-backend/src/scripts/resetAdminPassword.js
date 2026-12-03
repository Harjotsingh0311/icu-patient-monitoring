import mongoose from "mongoose";
import { connectDatabase } from "../db.js";
import User from "../models/user.model.js";
import { hashPassword } from "../services/auth.service.js";
import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";

const rl = readline.createInterface({ input: stdin, output: stdout });

try {
  const email = "admin@fe.local";
  const password = await rl.question("Enter your new admin password: ");

  if (Buffer.byteLength(password, "utf8") < 12 ||
      Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("Password must be between 12 and 72 UTF-8 bytes.");
  }

  await connectDatabase();

  const user = await User.findOne({ email }).select("+passwordHash");

  if (!user || user.role !== "admin") {
    throw new Error("Active admin account was not found.");
  }

  if (user.status !== "active") {
    throw new Error("Admin account is not active.");
  }

  user.passwordHash = await hashPassword(password);
  user.tokenVersion += 1;

  await user.save();

  console.log("\nAdmin password updated successfully.");
  console.log("Email:", email);
  console.log("Role:", user.role);
} catch (error) {
  console.error("\nPassword reset failed:", error.message);
  process.exitCode = 1;
} finally {
  rl.close();
  await mongoose.disconnect().catch(() => {});
}