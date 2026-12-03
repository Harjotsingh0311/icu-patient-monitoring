import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Must be a valid record ID.");
const optionalLabel = (maximum) => z.string().trim().max(maximum).nullable().optional();
const nurseIds = z.array(objectId).max(20).refine(
  (ids) => new Set(ids.map((value) => value.toLowerCase())).size === ids.length,
  "Nurse assignments must be unique.",
);

export const createPatientSchema = z
  .object({
    patientRef: z.string().trim().toUpperCase().min(1).max(32).regex(/^[A-Z0-9][A-Z0-9_-]*$/),
    displayName: z.string().trim().min(1).max(120),
    age: z.coerce.number().int().min(0).max(120),
    admissionDate: z.coerce.date(),
    admissionReason: optionalLabel(500),
    assignedDoctorId: objectId,
    assignedNurseIds: nurseIds.default([]),
    bedLabel: optionalLabel(50),
  })
  .strict();

export const updatePatientSchema = z
  .object({
    displayName: z.string().trim().min(1).max(120),
    age: z.coerce.number().int().min(0).max(120),
    admissionDate: z.coerce.date(),
    admissionReason: optionalLabel(500),
    assignedDoctorId: objectId,
    assignedNurseIds: nurseIds,
    bedLabel: optionalLabel(50),
  })
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, "At least one field must be provided.");

export const patientListQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(80).optional(),
    bed: z.string().trim().min(1).max(50).optional(),
    status: z.enum(["active", "discharged", "archived"]).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    cursor: objectId.optional(),
  })
  .strict();

export const sessionStartSchema = z
  .object({
    cvSourceId: z.string().trim().min(1).max(120),
    schemaVersion: z.string().trim().min(1).max(20).default("1.0"),
    pipelineVersion: z.string().trim().max(120).optional(),
  })
  .strict();

export const sessionListQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    cursor: objectId.optional(),
  })
  .strict();

export const sessionEndSchema = z
  .object({ status: z.literal("ended") })
  .strict();
