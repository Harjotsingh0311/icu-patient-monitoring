function integerSetting(name, fallback, minimum, maximum) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${name} must be an integer from ${minimum} to ${maximum}.`);
  }
  return value;
}

const port = integerSetting("PORT", 4000, 1, 65535);
const telemetryHistoryIntervalMs = integerSetting("TELEMETRY_HISTORY_INTERVAL_MS", 1000, 1000, 60000);
const sessionOfflineAfterSeconds = integerSetting("SESSION_OFFLINE_AFTER_SECONDS", 30, 5, 3600);
const liveFreshnessSeconds = integerSetting("LIVE_FRESHNESS_SECONDS", 5, 1, 300);
const trustProxyHops = integerSetting("TRUST_PROXY_HOPS", 0, 0, 5);

export const config = Object.freeze({
  host: process.env.HOST || "127.0.0.1",
  port,
  trustProxyHops,
  corsOrigins: (process.env.CORS_ORIGINS || "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  mongoUri: process.env.MONGODB_URI || "",
  telemetryHistoryIntervalMs,
  sessionOfflineAfterSeconds,
  liveFreshnessSeconds,
  jwtSecret: process.env.JWT_SECRET || "",
  cvServiceToken: process.env.CV_SERVICE_TOKEN || "",
});
