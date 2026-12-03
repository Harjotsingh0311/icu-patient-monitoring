import User from "../models/user.model.js";
import { AuthConfigurationError, verifyAccessToken } from "../services/auth.service.js";

function sendAuthError(response) {
  return response.status(401).json({
    error: {
      code: "UNAUTHENTICATED",
      message: "Authentication is required or the access token is no longer valid.",
    },
  });
}

export async function authenticate(request, response, next) {
  const authorization = request.get("authorization") || "";
  const match = authorization.match(/^Bearer\s+([^\s]+)$/i);
  if (!match) return sendAuthError(response);

  let claims;
  try {
    claims = verifyAccessToken(match[1]);
  } catch (error) {
    if (error instanceof AuthConfigurationError) {
      return response.status(503).json({
        error: {
          code: "AUTH_NOT_CONFIGURED",
          message: "Authentication is not available until the server is configured.",
        },
      });
    }
    return sendAuthError(response);
  }

  try {
    const user = await User.findById(claims.sub).select("displayName email role status tokenVersion");
    const currentVersion = Number.isInteger(user?.tokenVersion) ? user.tokenVersion : 0;

    if (
      !user ||
      user.status !== "active" ||
      claims.role !== user.role ||
      claims.tokenVersion !== currentVersion
    ) {
      return sendAuthError(response);
    }

    request.authUser = {
      id: String(user._id),
      displayName: user.displayName,
      email: user.email,
      role: user.role,
    };
    return next();
  } catch (error) {
    return next(error);
  }
}
