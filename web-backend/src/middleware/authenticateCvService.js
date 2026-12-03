import { timingSafeEqual } from "node:crypto";
import { config } from "../config.js";

export function serviceTokenMatches(expected, provided) {
  if (typeof expected !== "string" || expected.length < 32 || typeof provided !== "string") return false;
  const expectedBytes = Buffer.from(expected, "utf8");
  const providedBytes = Buffer.from(provided, "utf8");
  return expectedBytes.length === providedBytes.length && timingSafeEqual(expectedBytes, providedBytes);
}

export function authenticateCvService(request, response, next) {
  if (config.cvServiceToken.length < 32) {
    return response.status(503).json({
      error: { code: "CV_SERVICE_AUTH_NOT_CONFIGURED", message: "The CV service endpoint is not configured." },
    });
  }

  const header = request.get("authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match || !serviceTokenMatches(config.cvServiceToken, match[1])) {
    return response.status(401).json({
      error: { code: "UNAUTHORIZED", message: "CV service authentication is required." },
    });
  }

  return next();
}
