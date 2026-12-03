import { z } from "zod";

const isoDateTime = z.string().trim().min(20).max(35).refine(
  (value) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
    && Number.isFinite(Date.parse(value)),
  "Must be a valid ISO date-time.",
);

export const historyQuerySchema = z
  .object({
    from: isoDateTime.optional(),
    to: isoDateTime.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    cursor: z.string().trim().min(1).max(256).regex(/^[A-Za-z0-9_-]+$/).optional(),
  })
  .strict()
  .refine((query) => !query.from || !query.to || Date.parse(query.from) <= Date.parse(query.to), {
    message: "The from time must be no later than the to time.",
    path: ["from"],
  });

export const historySummaryQuerySchema = z
  .object({ from: isoDateTime.optional(), to: isoDateTime.optional() })
  .strict()
  .refine((query) => !query.from || !query.to || Date.parse(query.from) <= Date.parse(query.to), {
    message: "The from time must be no later than the to time.",
    path: ["from"],
  });
