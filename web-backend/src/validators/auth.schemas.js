import { z } from "zod";

const email = z
  .string()
  .trim()
  .max(254)
  .email()
  .transform((value) => value.toLowerCase());

const passwordInput = z
  .string()
  .min(12, "Password must contain at least 12 characters.")
  .max(128)
  .refine((value) => Buffer.byteLength(value, "utf8") <= 72, {
    message: "Password must be no more than 72 UTF-8 bytes for bcrypt.",
  });

const loginPassword = z
  .string()
  .min(1)
  .max(128)
  .refine((value) => Buffer.byteLength(value, "utf8") <= 72, {
    message: "Password is invalid.",
  });

export const loginSchema = z
  .object({
    email,
    password: loginPassword,
  })
  .strict();

export const registerUserSchema = z
  .object({
    displayName: z.string().trim().min(2).max(80),
    email,
    password: passwordInput,
    role: z.enum(["admin", "doctor", "nurse", "family"]),
  })
  .strict();
