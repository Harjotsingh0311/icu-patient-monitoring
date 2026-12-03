import { z } from "zod";

const score = z.number().finite().min(0).max(100);
const ratio = z.number().finite().min(0).max(1);
const optionalNumber = z.number().finite().nullable().optional();

export const cvSourceIdSchema = z.string().trim().min(1).max(120);

export const featurePayloadSchema = z
  .object({
    patient_id: z.string().trim().toUpperCase().min(1).max(32).regex(/^[A-Z0-9][A-Z0-9_-]*$/),
    timestamp_unix: z.number().finite().min(0),
    schema_version: z.string().trim().regex(/^\d+\.\d+$/).max(20).default("1.0"),
    seq: z.number().int().min(0).optional(),
    pipeline_version: z.string().trim().max(120).optional(),
    baseline_ready: z.boolean().optional(),
    units: z.object({ gaze_angles: z.enum(["radians", "degrees"]).default("radians") }).strict().optional(),
    global_distress: score,
    pain_index: score,
    fear_index: score,
    fatigue_index: score,
    agitation_index: score,
    tension_index: score,
    respiratory_index: score,
    behavior_state: z.enum(["alert", "drowsy", "eye_closed", "fixation", "scanning"]),
    gaze_yaw: optionalNumber,
    gaze_pitch: optionalNumber,
    gaze_variance: z.number().finite().min(0).nullable().optional(),
    fixation_duration: z.number().finite().min(0).nullable().optional(),
    recent_saccades: z.number().int().min(0).nullable().optional(),
    eye_contact_ratio: ratio.nullable().optional(),
    face_confidence: ratio,
    episode_pain: z.boolean().optional(),
    episode_agitation: z.boolean().optional(),
    episode_fatigue: z.boolean().optional(),
    episode_fear: z.boolean().optional(),
    episode_eye_closure: z.boolean().optional(),
  })
  .strip();
