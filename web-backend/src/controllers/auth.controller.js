import User from "../models/user.model.js";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  AuthConfigurationError,
  hashPassword,
  issueAccessToken,
  verifyPassword,
} from "../services/auth.service.js";
import { loginSchema, registerUserSchema } from "../validators/auth.schemas.js";

function validationResponse(response, issues) {
  return response.status(422).json({
    error: {
      code: "VALIDATION_ERROR",
      message: "Request validation failed.",
      details: issues.map((issue) => ({ field: issue.path.join("."), message: issue.message })),
    },
  });
}

function publicUser(user) {
  return {
    id: String(user._id),
    displayName: user.displayName,
    email: user.email,
    role: user.role,
  };
}

export async function login(request, response) {
  const parsed = loginSchema.safeParse(request.body);
  if (!parsed.success) return validationResponse(response, parsed.error.issues);

  const user = await User.findOne({ email: parsed.data.email }).select("+passwordHash");
  if (!user || user.status !== "active" || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
    return response.status(401).json({
      error: { code: "INVALID_CREDENTIALS", message: "Email or password is incorrect." },
    });
  }

  let accessToken;
  try {
    accessToken = issueAccessToken(user);
  } catch (error) {
    if (!(error instanceof AuthConfigurationError)) throw error;
    return response.status(503).json({
      error: {
        code: "AUTH_NOT_CONFIGURED",
        message: "Authentication is not available until the server is configured.",
      },
    });
  }

  response.set("Cache-Control", "no-store");
  return response.json({
    data: {
      accessToken,
      tokenType: "Bearer",
      expiresInSeconds: ACCESS_TOKEN_TTL_SECONDS,
      user: publicUser(user),
    },
  });
}

export async function registerUser(request, response) {
  const parsed = registerUserSchema.safeParse(request.body);
  if (!parsed.success) return validationResponse(response, parsed.error.issues);

  const existing = await User.exists({ email: parsed.data.email });
  if (existing) {
    return response.status(409).json({
      error: { code: "EMAIL_IN_USE", message: "An account with that email already exists." },
    });
  }

  try {
    const user = await User.create({
      displayName: parsed.data.displayName,
      email: parsed.data.email,
      passwordHash: await hashPassword(parsed.data.password),
      role: parsed.data.role,
      status: "active",
    });
    return response.status(201).json({ data: { user: publicUser(user) } });
  } catch (error) {
    if (error?.code === 11000) {
      return response.status(409).json({
        error: { code: "EMAIL_IN_USE", message: "An account with that email already exists." },
      });
    }
    throw error;
  }
}

export async function listActiveUsers(_request, response) {
  const records = await User.find({ status: "active" })
    .select("_id displayName email role status createdAt")
    .sort({ role: 1, displayName: 1, _id: 1 })
    .limit(201)
    .lean();
  const items = records.slice(0, 200).map((user) => ({
    ...publicUser(user),
    status: user.status,
    createdAt: user.createdAt,
  }));
  response.set("Cache-Control", "no-store");
  return response.json({ data: { items, truncated: records.length > 200 } });
}

export async function listStaffDirectory(_request, response) {
  const records = await User.find({ status: "active", role: { $in: ["doctor", "nurse"] } })
    .select("_id displayName role")
    .sort({ role: 1, displayName: 1, _id: 1 })
    .limit(201)
    .lean();
  const items = records.slice(0, 200).map((user) => ({
    id: String(user._id),
    displayName: user.displayName,
    role: user.role,
  }));
  response.set("Cache-Control", "no-store");
  return response.json({ data: { items, truncated: records.length > 200 } });
}

export function currentUser(request, response) {
  response.set("Cache-Control", "no-store");
  return response.json({ data: { user: request.authUser } });
}

export async function logout(request, response) {
  const result = await User.updateOne(
    { _id: request.authUser.id },
    { $inc: { tokenVersion: 1 } },
  );

  if (result.matchedCount !== 1) {
    return response.status(401).json({
      error: { code: "UNAUTHENTICATED", message: "Sign-in is required." },
    });
  }

  response.set("Cache-Control", "no-store");
  return response.json({ data: { loggedOut: true, revokedTokens: "all user access tokens" } });
}
