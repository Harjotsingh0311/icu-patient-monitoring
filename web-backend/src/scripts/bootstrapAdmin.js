import "dotenv/config";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import mongoose from "mongoose";
import User from "../models/user.model.js";
import { connectDatabase } from "../db.js";
import { hashPassword } from "../services/auth.service.js";
import { registerUserSchema } from "../validators/auth.schemas.js";

function readHidden(prompt) {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
    return Promise.reject(new Error("An interactive terminal is required for the hidden password prompt."));
  }

  stdout.write(prompt);
  stdin.setRawMode(true);
  stdin.resume();

  return new Promise((resolve, reject) => {
    let value = "";
    const cleanup = () => {
      stdin.removeListener("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
    };
    const onData = (chunk) => {
      for (const character of chunk.toString("utf8")) {
        if (character === "\u0003") {
          cleanup();
          reject(new Error("Bootstrap cancelled."));
          return;
        }
        if (character === "\r" || character === "\n") {
          cleanup();
          resolve(value);
          return;
        }
        if (character === "\u007f" || character === "\b") {
          value = value.slice(0, -1);
        } else if (character >= " ") {
          value += character;
        }
      }
    };
    stdin.on("data", onData);
  });
}

let prompt;
try {
  await connectDatabase();
  if (await User.exists({ role: "admin" })) {
    throw new Error("An administrator already exists; bootstrap refused.");
  }

  prompt = createInterface({ input: stdin, output: stdout });
  const displayName = await prompt.question("Administrator display name: ");
  const email = await prompt.question("Administrator email: ");
  prompt.close();
  prompt = undefined;

  const password = await readHidden("Password (hidden): ");
  const confirmation = await readHidden("Confirm password (hidden): ");
  if (password !== confirmation) throw new Error("Passwords do not match.");

  const parsed = registerUserSchema.safeParse({
    displayName,
    email,
    password,
    role: "admin",
  });
  if (!parsed.success) {
    throw new Error("Administrator details failed validation; check the name, email, and password policy.");
  }

  const emailExists = await User.exists({ email: parsed.data.email });
  if (emailExists) throw new Error("That email is already registered.");

  await User.create({
    displayName: parsed.data.displayName,
    email: parsed.data.email,
    passwordHash: await hashPassword(parsed.data.password),
    role: "admin",
    status: "active",
  });
  console.log("Initial administrator created. No password or token was displayed.");
} catch (error) {
  console.error("Administrator bootstrap failed:", error?.message ?? error);
  process.exitCode = 1;
} finally {
  prompt?.close();
  await mongoose.disconnect();
}

