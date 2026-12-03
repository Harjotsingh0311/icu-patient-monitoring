import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { config } from "../config.js";

export const PASSWORD_HASH_COST = 12;
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const TOKEN_ISSUER = "face-eye-web-api";
const TOKEN_AUDIENCE = "face-eye-web-client";

export class AuthConfigurationError extends Error {
  constructor() {
    super("Authentication is not configured.");
    this.name = "AuthConfigurationError";
  }
}

function getSecret(secret = config.jwtSecret) {
  if (typeof secret !== "string" || Buffer.byteLength(secret, "utf8") < 32) {
    throw new AuthConfigurationError();
  }
  return secret;
}

export function hashPassword(plainTextPassword) {
  return bcrypt.hash(plainTextPassword, PASSWORD_HASH_COST);
}

export function verifyPassword(plainTextPassword, passwordHash) {
  return bcrypt.compare(plainTextPassword, passwordHash);
}

export function issueAccessToken(user, secret) {
  return jwt.sign(
    {
      role: user.role,
      tokenVersion: Number.isInteger(user.tokenVersion) ? user.tokenVersion : 0,
    },
    getSecret(secret),
    {
      algorithm: "HS256",
      audience: TOKEN_AUDIENCE,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      issuer: TOKEN_ISSUER,
      subject: String(user._id),
    },
  );
}

export function verifyAccessToken(token, secret) {
  return jwt.verify(token, getSecret(secret), {
    algorithms: ["HS256"],
    audience: TOKEN_AUDIENCE,
    issuer: TOKEN_ISSUER,
  });
}
