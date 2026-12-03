import { createHash } from "node:crypto";
import { sanitizedConflict } from "./localBridgePolicy.js";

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

export class LocalVideoForwarder {
  constructor({
    sourceUrl = "http://127.0.0.1:8000/api/stream/face",
    apiBase = "http://127.0.0.1:4000",
    token,
    cvSourceId = "camera-pc-01",
    pollIntervalMs = 250,
    fetchImpl = globalThis.fetch,
    log = console.log,
    getActiveLease = null,
  }) {
    if (!isLoopbackHttp(sourceUrl)) throw new Error("Local FastAPI video source must use loopback HTTP.");
    if (!isAllowedApiBase(apiBase)) throw new Error("Video API target must use HTTPS or loopback HTTP.");
    if (typeof token !== "string" || token.trim().length < 32) throw new Error("CV_SERVICE_TOKEN must contain at least 32 characters.");
    if (typeof cvSourceId !== "string" || !cvSourceId.trim() || cvSourceId.length > 120) throw new Error("FACE_EYE_CV_SOURCE_ID is invalid.");
    if (typeof fetchImpl !== "function") throw new Error("This forwarder requires the Node.js fetch API.");

    const interval = Number(pollIntervalMs);
    this.sourceUrl = new URL(sourceUrl).toString();
    this.targetUrl = new URL("/api/v1/face-eye/video/frame", apiBase).toString();
    this.token = token.trim();
    this.cvSourceId = cvSourceId.trim();
    this.pollIntervalMs = Number.isFinite(interval) ? Math.min(Math.max(Math.round(interval), 150), 5000) : 250;
    this.fetchImpl = fetchImpl;
    this.log = log;
    this.getActiveLease = getActiveLease;
    this.leaseKey = null;
    this.baselineSignature = null;
    this.requireNewFrame = false;
    this.lastConflictCode = null;
    this.lastForwardedSignature = null;
    this.nextSendAt = 0;
    this.retryDelayMs = 500;
    this.running = false;
    this.timer = null;
  }

  async pollOnce() {
    const lease = this.getActiveLease?.() ?? null;
    const leaseKey = lease ? `${lease.sessionId}:${lease.patientRef}` : null;
    if (this.getActiveLease && leaseKey !== this.leaseKey) {
      this.leaseKey = leaseKey;
      this.lastForwardedSignature = null;
      this.lastConflictCode = null;
      this.nextSendAt = 0;
      this.requireNewFrame = Boolean(lease);
      this.log(lease ? "Video relay resumed for an active session; waiting for a new local frame." : "Video relay paused; no active session lease.");
    }
    let sourceResponse;
    try {
      sourceResponse = await this.fetchImpl(this.sourceUrl, {
        method: "GET",
        headers: { accept: "image/jpeg" },
        cache: "no-store",
        signal: AbortSignal.timeout(1500),
      });
    } catch {
      return;
    }
    if (!sourceResponse.ok || !(sourceResponse.headers.get("content-type") || "").toLowerCase().startsWith("image/jpeg")) return;

    let bytes;
    try {
      bytes = Buffer.from(await sourceResponse.arrayBuffer());
    } catch {
      return;
    }
    if (bytes.length < 4 || bytes.length > 2 * 1024 * 1024 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return;
    const signature = createHash("sha256").update(bytes).digest("hex");
    if (!lease && this.getActiveLease) {
      this.baselineSignature = signature;
      return;
    }
    if (this.getActiveLease && this.getActiveLease()?.sessionId !== lease.sessionId) return;
    if (this.requireNewFrame) {
      this.requireNewFrame = false;
      this.baselineSignature = signature;
      return;
    }
    if (this.getActiveLease && signature === this.baselineSignature) return;
    if (signature === this.lastForwardedSignature || Date.now() < this.nextSendAt) return;

    let response;
    try {
      response = await this.fetchImpl(this.targetUrl, {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.token}`,
          "content-type": "image/jpeg",
          "x-cv-source-id": this.cvSourceId,
          ...(lease ? { "x-cv-session-id": lease.sessionId } : {}),
        },
        body: bytes,
        cache: "no-store",
        signal: AbortSignal.timeout(3000),
      });
    } catch {
      this.nextSendAt = Date.now() + this.retryDelayMs;
      this.retryDelayMs = Math.min(this.retryDelayMs * 2, 10_000);
      return;
    }

    if (response.ok) {
      if (this.getActiveLease && this.getActiveLease()?.sessionId !== lease.sessionId) return;
      this.lastForwardedSignature = signature;
      this.lastConflictCode = null;
      this.baselineSignature = signature;
      this.nextSendAt = 0;
      this.retryDelayMs = 500;
      return;
    }
    if (response.status === 429 || response.status >= 500) {
      this.nextSendAt = Date.now() + this.retryDelayMs;
      this.retryDelayMs = Math.min(this.retryDelayMs * 2, 10_000);
      return;
    }
    if (response.status === 409) {
      const message = await sanitizedConflict(response, "Video relay");
      if (message !== this.lastConflictCode) this.log(message);
      this.lastConflictCode = message;
    } else {
      this.log(`Video relay declined a frame (HTTP ${response.status}); check API configuration.`);
    }
    this.lastForwardedSignature = signature;
    this.nextSendAt = Date.now() + 1000;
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
    this.log("Local video relay started. It forwards changed JPEG frames only; frames are held in API memory and are not persisted.");
    void this._loop();
  }

  stop() {
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
