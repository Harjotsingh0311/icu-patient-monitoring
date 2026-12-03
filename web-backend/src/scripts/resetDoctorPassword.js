import mongoose from "mongoose";
import { connectDatabase } from "../db.js";
import User from "../models/user.model.js";
import { hashPassword } from "../services/auth.service.js";
import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";

const rl = readline.createInterface({ input: stdin, output: stdout });

try {
  const email = "doctor@faceeye.local";

  const password = await rl.question("Enter your new doctor password: ");

  if (Buffer.byteLength(password, "utf8") < 12) {
    throw new Error("Password must contain at least 12 characters.");
  }

  if (Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("Password must not exceed 72 UTF-8 bytes.");
  }

  await connectDatabase();

  const user = await User.findOne({ email }).select("+passwordHash");

  if (!user) {
    throw new Error(`Account ${email} was not found.`);
  }

  if (user.role !== "doctor") {
    throw new Error("Account exists but does not have the doctor role.");
  }

  if (user.status !== "active") {
    throw new Error("Doctor account is not active.");
  }

  user.passwordHash = await hashPassword(password);
  user.tokenVersion += 1;

  await user.save();

  console.log("\nDoctor password updated successfully.");
  console.log("Email:", email);
  console.log("Role:", user.role);
  console.log("Existing patient records were not modified.");
} catch (error) {
  console.error("\nPassword reset failed:", error.message);
  process.exitCode = 1;
} finally {
  rl.close();
  await mongoose.disconnect().catch(() => {});
}