import { mkdir, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_CONFIG_FILE = fileURLToPath(new URL("../../../outputs/active_patient.json", import.meta.url));

export class LocalSessionConfigSync {
  constructor({ apiBase, token, cvSourceId, configFile = process.env.FACE_EYE_SESSION_CONFIG_FILE || DEFAULT_CONFIG_FILE, fetchImpl = globalThis.fetch, pollIntervalMs = 1000, log = console.log }) {
    const api = new URL(apiBase);
    if (api.protocol !== "https:" && !(api.protocol === "http:" && ["127.0.0.1", "localhost", "::1", "[::1]"].includes(api.hostname))) {
      throw new Error("Session configuration API must use HTTPS or loopback HTTP.");
    }
    if (typeof token !== "string" || token.trim().length < 32) throw new Error("CV_SERVICE_TOKEN must contain at least 32 characters.");
    if (typeof cvSourceId !== "string" || !cvSourceId.trim() || cvSourceId.length > 120) throw new Error("FACE_EYE_CV_SOURCE_ID is invalid.");
    if (typeof fetchImpl !== "function") throw new Error("This synchronizer requires the Node.js fetch API.");

    this.url = new URL(`/api/v1/face-eye/session-config?sourceId=${encodeURIComponent(cvSourceId.trim())}`, api).toString();
    this.token = token.trim();
    this.configFile = resolve(configFile);
    this.fetchImpl = fetchImpl;
    this.pollIntervalMs = Math.min(Math.max(Number(pollIntervalMs) || 1000, 500), 10_000);
    this.log = log;
    this.running = false;
    this.timer = null;
    this.lastState = null;
    this.activeLease = null;
    this.leaseState = "unknown";
  }

  getActiveLease(now = Date.now()) {
    return this.activeLease && this.activeLease.expiresAtUnixMs > now
      ? { ...this.activeLease }
      : null;
  }

  _state(state, message) {
    if (this.leaseState !== state) {
      this.leaseState = state;
      this.log(message);
    }
  }

  async _writeState(state) {
    const content = `${JSON.stringify(state)}\n`;
    if (content === this.lastState) return;
    await mkdir(dirname(this.configFile), { recursive: true });
    const temporary = `${this.configFile}.${process.pid}.tmp`;
    await writeFile(temporary, content, { encoding: "utf8" });
    await rename(temporary, this.configFile);
    this.lastState = content;
  }

  async pollOnce() {
    let stage = "network";
    try {
      const response = await this.fetchImpl(this.url, {
        method: "GET",
        headers: { authorization: `Bearer ${this.token}`, accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(2500),
      });
      if (!response.ok) {
        this._state(`http-${response.status}`, `Session lease refresh failed (HTTP ${response.status}); uploads pause when the current lease expires.`);
        return;
      }
      const payload = await response.json();
      stage = "validation";
      const data = payload?.data;
      if (data?.active === true
        && typeof data.patientRef === "string"
        && /^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(data.patientRef)
        && typeof data.sessionId === "string"
        && /^[a-f\d]{24}$/i.test(data.sessionId)
        && Number.isFinite(data.startedAtUnixMs)
        && data.startedAtUnixMs >= 0
        && data.startedAtUnixMs <= Date.now() + 5000
        && Number.isFinite(data.expiresAtUnixMs)
        && data.expiresAtUnixMs > Date.now()
        && data.expiresAtUnixMs <= Date.now() + 10_000) {
        stage = "lease-file";
        await this._writeState({
          version: 1,
          active: true,
          patient_id: data.patientRef,
          session_id: data.sessionId,
          expires_at_unix_ms: data.expiresAtUnixMs,
        });
        this.activeLease = { sessionId: data.sessionId, patientRef: data.patientRef, startedAtUnixMs: data.startedAtUnixMs, expiresAtUnixMs: data.expiresAtUnixMs };
        this._state("active", "Session lease active; bridge can forward current-session data.");
      } else if (data?.active === false) {
        this.activeLease = null;
        stage = "lease-file";
        await this._writeState({ version: 1, active: false });
        this._state("idle", "No active monitoring session; uploads remain paused.");
      } else {
        this.activeLease = null;
        this._state("invalid", "Session lease response failed validation; uploads remain paused. Check API and bridge versions.");
      }
    } catch {
      // Fail closed if the lease cannot be refreshed or written locally.
      this.activeLease = null;
      const explanation = stage === "lease-file"
        ? "Session lease file could not be written; check the run-specific path and permissions."
        : stage === "validation"
          ? "Session lease response was not valid JSON; check the API version."
          : "Session lease network request failed; check Express connectivity.";
      this._state(`error-${stage}`, `${explanation} Uploads remain paused.`);
    }
  }

  async _loop() {
    while (this.running) {
      await this.pollOnce();
      if (!this.running) break;
      await new Promise((resolveTimer) => {
        this.timer = setTimeout(resolveTimer, this.pollIntervalMs);
      });
      this.timer = null;
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.log("Local patient-session configuration sync started; active references are leased and expire if synchronization stops.");
    void this._loop();
  }

  stop() {
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
