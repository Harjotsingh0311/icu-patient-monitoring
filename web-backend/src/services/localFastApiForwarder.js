import { featurePayloadSchema } from "../validators/telemetry.schemas.js";
import { sanitizedConflict } from "./localBridgePolicy.js";

const EVENT_FIELDS = [
  "episode_pain",
  "episode_agitation",
  "episode_fatigue",
  "episode_fear",
  "episode_eye_closure",
];
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

function isLoopbackHttp(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

function isAllowedApiBase(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || (url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname));
  } catch {
    return false;
  }
}

function stableSignature(payload) {
  const entries = Object.keys(payload)
    .filter((key) => key !== "seq")
    .sort()
    .map((key) => [key, payload[key]]);
  return JSON.stringify(entries);
}

export function episodeFlagsChanged(previous, current) {
  if (!previous) return false;
  return EVENT_FIELDS.some(
    (field) => typeof previous[field] === "boolean"
      && typeof current[field] === "boolean"
      && previous[field] !== current[field],
  );
}

export function normalizeLocalFeaturePayload(sourcePayload, sequence) {
  if (!sourcePayload || typeof sourcePayload !== "object" || Array.isArray(sourcePayload)) {
    return { success: false, data: null };
  }
  if (!Number.isSafeInteger(sequence) || sequence < 0) {
    return { success: false, data: null };
  }

  const result = featurePayloadSchema.safeParse({
    ...sourcePayload,
    schema_version: "1.1",
    seq: sequence,
    units: { gaze_angles: "radians" },
  });
  return result.success
    ? { success: true, data: result.data }
    : { success: false, data: null };
}

export class LocalFastApiForwarder {
  constructor({
    sourceUrl = "http://127.0.0.1:8000/api/face-eye/features",
    apiBase = "http://127.0.0.1:4000",
    token,
    cvSourceId = "camera-pc-01",
    maxHz = 2,
    pollIntervalMs = 250,
    maxSourceAgeMs = 5000,
    fetchImpl = globalThis.fetch,
    now = Date.now,
    log = console.log,
    getActiveLease = null,
  }) {
    if (!isLoopbackHttp(sourceUrl)) throw new Error("Local FastAPI source must use loopback HTTP.");
    if (!isAllowedApiBase(apiBase)) throw new Error("API target must use HTTPS or loopback HTTP.");
    if (typeof token !== "string" || token.trim().length < 32) throw new Error("CV_SERVICE_TOKEN must contain at least 32 characters.");
    if (typeof cvSourceId !== "string" || !cvSourceId.trim() || cvSourceId.length > 120) throw new Error("FACE_EYE_CV_SOURCE_ID is invalid.");
    if (typeof fetchImpl !== "function") throw new Error("This forwarder requires the Node.js fetch API.");

    const parsedHz = Number(maxHz);
    const parsedPoll = Number(pollIntervalMs);
    const parsedMaxAge = Number(maxSourceAgeMs);
    this.sourceUrl = new URL(sourceUrl).toString();
    this.targetUrl = new URL("/api/v1/face-eye/features", apiBase).toString();
    this.token = token.trim();
    this.cvSourceId = cvSourceId.trim();
    this.minimumIntervalMs = 1000 / (Number.isFinite(parsedHz) ? Math.min(Math.max(parsedHz, 0.2), 5) : 2);
    this.pollIntervalMs = Number.isFinite(parsedPoll) ? Math.min(Math.max(Math.round(parsedPoll), 100), 10_000) : 250;
    this.maxSourceAgeMs = Number.isFinite(parsedMaxAge) ? Math.min(Math.max(Math.round(parsedMaxAge), 1000), 300_000) : 5000;
    this.fetchImpl = fetchImpl;
    this.now = now;
    this.log = log;
    this.getActiveLease = getActiveLease;
    this.leaseKey = null;
    this.feedState = null;

    const seed = Math.floor(this.now()) * 1000;
    if (!Number.isSafeInteger(seed) || seed < 0) throw new Error("Could not seed a safe telemetry sequence.");
    this.sequence = seed;
    this.lastSourceSignature = null;
    this.lastSourcePayload = null;
    this.lastSentAt = null;
    this.pending = null;
    this.retryAt = 0;
    this.retryDelayMs = 500;
    this.running = false;
    this.timer = null;
    this.lastLogAt = new Map();
  }

  _logOnce(key, message) {
    const now = this.now();
    if (now - (this.lastLogAt.get(key) ?? -Infinity) < 30_000) return;
    this.lastLogAt.set(key, now);
    this.log(message);
  }

  _lease() {
    if (!this.getActiveLease) return null;
    const lease = this.getActiveLease();
    const key = lease ? `${lease.sessionId}:${lease.patientRef}` : null;
    if (key !== this.leaseKey) {
      this.leaseKey = key;
      this.pending = null;
      this.lastSourceSignature = null;
      this.lastSourcePayload = null;
      this.lastSentAt = null;
      this.retryAt = 0;
      this.feedState = null;
      this.log(key ? "Telemetry relay resumed for an active session." : "Telemetry relay paused; no active session lease.");
    }
    return lease;
  }

  _feedStatus(state, message) {
    if (this.feedState !== state) {
      this.feedState = state;
      this.log(message);
    }
  }

  async _readLocalLatest() {
    const response = await this.fetchImpl(this.sourceUrl, {
      method: "GET",
      headers: { accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
    if (!response.ok) {
      this._logOnce(`source-http-${response.status}`, `Local FastAPI latest-feature read failed (HTTP ${response.status}).`);
      return null;
    }
    const value = await response.json();
    if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length === 0) {
      this._feedStatus("empty", "FastAPI has no feature sample yet; verify the Python pipeline and the local feature endpoint.");
      return null;
    }
    return value;
  }

  async _queueChangedPayload(rawPayload, lease = null) {
    const first = normalizeLocalFeaturePayload(rawPayload, 0);
    if (!first.success) {
      const fields = featurePayloadSchema.safeParse({ ...rawPayload, schema_version: "1.1", seq: 0, units: { gaze_angles: "radians" } });
      const fieldNames = fields.success ? "unknown" : [...new Set(fields.error.issues.map((issue) => String(issue.path[0] ?? "payload")))].sort().join(", ");
      this._feedStatus(`invalid-${fieldNames}`, `FastAPI feature payload failed validation at field(s): ${fieldNames}; no sample was uploaded.`);
      return;
    }

    const capturedAtMs = first.data.timestamp_unix * 1000;
    const now = this.now();
    if (lease && first.data.patient_id !== lease.patientRef) {
      this._feedStatus("patient-mismatch", "FastAPI patient reference does not match the active lease; telemetry upload is paused for this sample.");
      return;
    }
    if (lease && capturedAtMs < lease.startedAtUnixMs) {
      this._feedStatus("pre-session", "FastAPI sample predates the active session; waiting for a new pipeline sample.");
      return;
    }
    if (capturedAtMs > now + 5000) {
      this._feedStatus("future", `Telemetry source timestamp is ${Math.ceil((capturedAtMs - now) / 1000)}s ahead of this computer clock; check clock synchronization.`);
      return;
    }
    if (now - capturedAtMs > this.maxSourceAgeMs) {
      this._feedStatus("stale", `Telemetry source sample age exceeds ${this.maxSourceAgeMs / 1000}s; check the camera pipeline and FastAPI.`);
      return;
    }
    this._feedStatus("fresh", "Fresh telemetry samples are available from the local pipeline.");

    const signature = stableSignature(first.data);
    if (signature === this.lastSourceSignature) return;

    const transitioned = episodeFlagsChanged(this.lastSourcePayload, first.data);
    this.lastSourceSignature = signature;
    this.lastSourcePayload = first.data;
    this.sequence += 1;
    const normalized = normalizeLocalFeaturePayload(rawPayload, this.sequence);
    if (!normalized.success) return;
    this.pending = { payload: normalized.data, transition: transitioned, capturedAtMs, leaseKey: this.leaseKey };
  }

  async _sendPending() {
    if (!this.pending) return;
    const lease = this._lease();
    if (this.getActiveLease && (!lease || this.pending?.leaseKey !== this.leaseKey || this.pending.payload.patient_id !== lease.patientRef || this.pending.capturedAtMs < lease.startedAtUnixMs)) {
      this.pending = null;
      this._feedStatus("pending-identity", "Pending telemetry was discarded after lease or session change.");
      return;
    }
    const now = this.now();
    if (this.pending.capturedAtMs > now + 5000 || now - this.pending.capturedAtMs > this.maxSourceAgeMs) {
      this.pending = null;
      this._logOnce("pending-stale", "Discarded an expired unsent feature sample; it will not be replayed as live data.");
      return;
    }
    if (now < this.retryAt) return;
    if (!this.pending.transition && this.lastSentAt !== null && now - this.lastSentAt < this.minimumIntervalMs) return;

    let response;
    try {
      response = await this.fetchImpl(this.targetUrl, {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.token}`,
          "content-type": "application/json",
          "x-cv-source-id": this.cvSourceId,
          ...(lease ? { "x-cv-session-id": lease.sessionId } : {}),
        },
        body: JSON.stringify(this.pending.payload),
        signal: AbortSignal.timeout(2500),
        cache: "no-store",
      });
    } catch {
      this.retryAt = this.now() + this.retryDelayMs;
      this.retryDelayMs = Math.min(this.retryDelayMs * 2, 10_000);
      this._logOnce("target-network", "The remote telemetry API is unavailable; the latest validated sample will be retried. Local FastAPI and inference are not controlled by this sidecar.");
      return;
    }

    if (response.ok) {
      try {
        const result = (await response.json())?.data;
        if (lease && (result?.accepted !== true || result?.sessionId !== lease.sessionId)) {
          this._logOnce("target-response", "Telemetry API returned success without the expected accepted/session confirmation; inspect API version and live-state response.");
        }
      } catch {
        if (lease) this._logOnce("target-response", "Telemetry API success response was not valid JSON; inspect API version.");
      }
      this.pending = null;
      this.lastSentAt = this.now();
      this.retryAt = 0;
      this.retryDelayMs = 500;
      this._logOnce("target-connected", "Validated local pipeline features are being forwarded to the web API.");
      return;
    }

    if (response.status === 429 || response.status >= 500) {
      this.retryAt = this.now() + this.retryDelayMs;
      this.retryDelayMs = Math.min(this.retryDelayMs * 2, 10_000);
      this._logOnce(`target-retry-${response.status}`, `Telemetry API returned HTTP ${response.status}; the latest validated sample will be retried.`);
      return;
    }

    if (response.status === 409) {
      const message = await sanitizedConflict(response, "Telemetry relay");
      this._logOnce(`target-conflict-${message}`, message);
    } else {
      this._logOnce(`target-reject-${response.status}`, `Telemetry API declined a pipeline sample (HTTP ${response.status}); check API configuration.`);
    }
    this.pending = null;
    this.retryAt = 0;
  }

  async pollOnce() {
    const lease = this._lease();
    if (this.getActiveLease && !lease) return;
    try {
      const latest = await this._readLocalLatest();
      if (latest && (!this.getActiveLease || this._lease()?.sessionId === lease.sessionId)) await this._queueChangedPayload(latest, lease);
    } catch {
      this._logOnce("source-network", "The local FastAPI feature endpoint is unavailable; the forwarder will keep polling it.");
    }
    await this._sendPending();
  }

  async _loop() {
    while (this.running) {
      await this.pollOnce();
      if (!this.running) break;
      await new Promise((resolve) => {
        this.timer = setTimeout(resolve, this.pollIntervalMs);
      });
      this.timer = null;
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.log("Local FastAPI sidecar started. It reads the latest local feature payload and forwards validated changes; it does not send video or create sessions.");
    void this._loop();
  }

  stop() {
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
