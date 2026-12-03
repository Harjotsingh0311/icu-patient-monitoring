const CONFLICT_EXPLANATIONS = Object.freeze({
  NO_ACTIVE_SESSION: "No open session matches this source and patient; check the dashboard session and CV source ID.",
  PATIENT_NOT_ACTIVE: "The session patient is inactive; review patient status before monitoring.",
  SESSION_ALREADY_ENDED: "The session is already closed; wait for the next lease.",
  SESSION_ID_MISMATCH: "The bridge lease belongs to a different session; confirm its run-specific path and source ID.",
});

export async function sanitizedConflict(response, channel) {
  let code = "UNKNOWN_CONFLICT";
  try {
    const value = await response.json();
    if (typeof value?.error?.code === "string" && /^[A-Z][A-Z0-9_]{0,63}$/.test(value.error.code)) {
      code = value.error.code;
    }
  } catch {
    // Never log response bodies, identifiers, tokens, or frame contents.
  }
  return `${channel} rejected (HTTP 409, ${code}). ${CONFLICT_EXPLANATIONS[code] || "Check the API session state and bridge source configuration."}`;
}
