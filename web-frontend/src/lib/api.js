const apiOrigin = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message, status = 0, code = "REQUEST_FAILED") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest(path, { token, method = "GET", body, signal } = {}) {
  const headers = new Headers({ Accept: "application/json" });
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let response;
  try {
    response = await fetch(`${apiOrigin}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new ApiError("The API could not be reached. Check the Express service and connection.");
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(
      payload?.error?.message || `The API returned HTTP ${response.status}.`,
      response.status,
      payload?.error?.code || "REQUEST_FAILED",
    );
  }
  return payload?.data ?? payload;
}

export async function checkApiHealth(signal) {
  try {
    const response = await fetch(`${apiOrigin}/api/v1/health`, { cache: "no-store", signal });
    if (!response.ok) return { available: false, checkedAt: new Date().toISOString() };
    const payload = await response.json();
    return { available: payload?.status === "ok", checkedAt: new Date().toISOString() };
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    return { available: false, checkedAt: new Date().toISOString() };
  }
}
