import test from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import {
  AuthConfigurationError,
  ACCESS_TOKEN_TTL_SECONDS,
  hashPassword,
  issueAccessToken,
  verifyAccessToken,
  verifyPassword,
} from "../src/services/auth.service.js";
import { loginSchema, registerUserSchema } from "../src/validators/auth.schemas.js";
import { login } from "../src/controllers/auth.controller.js";
import { authenticate } from "../src/middleware/authenticate.js";
import { requireRole } from "../src/middleware/requireRole.js";

const testSecret = "phase-c-test-secret-only-not-for-deployment-0123456789";

function mockResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test("passwords use bcrypt cost 12 and verify without storing plaintext", async () => {
  const plainText = "correct-horse-battery-staple";
  const passwordHash = await hashPassword(plainText);

  assert.notEqual(passwordHash, plainText);
  assert.equal(bcrypt.getRounds(passwordHash), 12);
  assert.equal(await verifyPassword(plainText, passwordHash), true);
  assert.equal(await verifyPassword("not-the-password", passwordHash), false);
});

test("login validation normalizes email and rejects unexpected fields", () => {
  const parsed = loginSchema.safeParse({
    email: "  Staff.User@Example.org ",
    password: "some-password",
  });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.email, "staff.user@example.org");

  const withExtraField = loginSchema.safeParse({
    email: "staff@example.org",
    password: "some-password",
    isAdmin: true,
  });
  assert.equal(withExtraField.success, false);
});

test("user creation validation requires a strong password and supported role", () => {
  const valid = registerUserSchema.safeParse({
    displayName: "Demo Staff",
    email: "demo@example.org",
    password: "correct-horse-battery-staple",
    role: "nurse",
  });
  assert.equal(valid.success, true);

  const invalid = registerUserSchema.safeParse({
    displayName: "Demo Staff",
    email: "demo@example.org",
    password: "short",
    role: "root",
  });
  assert.equal(invalid.success, false);
});

test("JWT identifies user and role, expires in 15 minutes, and verifies signature", () => {
  const user = {
    _id: new mongoose.Types.ObjectId(),
    role: "doctor",
    tokenVersion: 3,
  };
  const token = issueAccessToken(user, testSecret);
  const claims = verifyAccessToken(token, testSecret);

  assert.equal(claims.sub, String(user._id));
  assert.equal(claims.role, "doctor");
  assert.equal(claims.tokenVersion, 3);
  assert.equal(claims.exp - claims.iat, ACCESS_TOKEN_TTL_SECONDS);
  const [header, payload, signature] = token.split(".");
  const tampered = `${header}.${payload}.${signature[0] === "a" ? "b" : "a"}${signature.slice(1)}`;
  assert.throws(() => verifyAccessToken(tampered, testSecret));
});

test("login controller rejects invalid input before any database query", async () => {
  const response = mockResponse();
  await login({ body: { email: "invalid", password: "x" } }, response);

  assert.equal(response.statusCode, 422);
  assert.equal(response.body.error.code, "VALIDATION_ERROR");
});

test("authentication middleware rejects a missing bearer token", async () => {
  const response = mockResponse();
  let nextCalled = false;
  await authenticate({ get: () => undefined }, response, () => { nextCalled = true; });

  assert.equal(response.statusCode, 401);
  assert.equal(response.body.error.code, "UNAUTHENTICATED");
  assert.equal(nextCalled, false);
});

test("role middleware rejects non-admin user creation and permits admin role", () => {
  const middleware = requireRole("admin");
  const denied = mockResponse();
  let nextCalled = false;
  middleware({ authUser: { role: "nurse" } }, denied, () => { nextCalled = true; });
  assert.equal(denied.statusCode, 403);
  assert.equal(nextCalled, false);

  const allowed = mockResponse();
  middleware({ authUser: { role: "admin" } }, allowed, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
});

test("JWT helpers reject missing or short secrets", () => {
  const user = { _id: new mongoose.Types.ObjectId(), role: "nurse", tokenVersion: 0 };
  assert.throws(() => issueAccessToken(user, "too-short"), AuthConfigurationError);
});
