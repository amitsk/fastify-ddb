import { z } from "zod";

/**
 * Validation schemas for SkiLifts API
 */

export const LiftStatusEnum = z.enum(["Open", "Closed", "Pending"]);
export const AvalancheDangerEnum = z.enum(["Low", "Moderate", "Considerable", "High", "Extreme"]);

function isValidShortDate(value: string): boolean {
  const match = /^(\d{2})\/(\d{2})\/(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }
  const month = Number(match[1]);
  const day = Number(match[2]);
  const year = 2000 + Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

const metadataDateSchema = z
  .string()
  .regex(/^\d{2}\/\d{2}\/\d{2}$/, "Metadata must be in format MM/DD/YY")
  .refine(isValidShortDate, "Metadata must be a valid calendar date");

const liftTimeSchema = z
  .string()
  .regex(/^([01]?\d|2[0-3]):[0-5]\d$/, "LiftTime must be in format HH:MM (00:00–23:59)");

const limitSchema = z.coerce.number().int().positive().max(100).optional().default(20);

export const createStaticDataSchema = z.object({
  Lift: z.string().min(1, "Lift name is required"),
  ExperiencedRidersOnly: z.boolean(),
  VerticalFeet: z.number().positive("Vertical feet must be positive"),
  LiftTime: liftTimeSchema,
});

export type CreateStaticDataInput = z.infer<typeof createStaticDataSchema>;

export const createDynamicDataSchema = z.object({
  Lift: z.string().min(1, "Lift name is required"),
  Metadata: metadataDateSchema,
  TotalUniqueLiftRiders: z.number().nonnegative("Total riders must be non-negative"),
  AverageSnowCoverageInches: z.number().nonnegative("Snow coverage must be non-negative"),
  LiftStatus: LiftStatusEnum,
  AvalancheDanger: AvalancheDangerEnum,
});

export type CreateDynamicDataInput = z.infer<typeof createDynamicDataSchema>;

export const createResortDataSchema = z.object({
  Metadata: metadataDateSchema,
  TotalUniqueLiftRiders: z.number().nonnegative("Total riders must be non-negative"),
  AverageSnowCoverageInches: z.number().nonnegative("Snow coverage must be non-negative"),
  AvalancheDanger: AvalancheDangerEnum,
  OpenLifts: z.array(z.number().int().positive("OpenLifts entries must be positive integers")),
});

export type CreateResortDataInput = z.infer<typeof createResortDataSchema>;

export const updateStaticDataSchema = z.object({
  ExperiencedRidersOnly: z.boolean().optional(),
  VerticalFeet: z.number().positive("Vertical feet must be positive").optional(),
  LiftTime: liftTimeSchema.optional(),
});

export type UpdateStaticDataInput = z.infer<typeof updateStaticDataSchema>;

export const updateDynamicDataSchema = z.object({
  TotalUniqueLiftRiders: z.number().nonnegative("Total riders must be non-negative").optional(),
  AverageSnowCoverageInches: z
    .number()
    .nonnegative("Snow coverage must be non-negative")
    .optional(),
  LiftStatus: LiftStatusEnum.optional(),
  AvalancheDanger: AvalancheDangerEnum.optional(),
});

export type UpdateDynamicDataInput = z.infer<typeof updateDynamicDataSchema>;

export const liftParamsSchema = z.object({
  lift: z.string().min(1, "Lift name is required"),
});

export const liftMetadataParamsSchema = z.object({
  lift: z.string().min(1, "Lift name is required"),
  metadata: z.string().min(1, "Metadata is required"),
});

/**
 * List / pagination query.
 * Prefer opaque nextToken; lastEvaluated* retained for backward compatibility.
 */
export const listQuerySchema = z
  .object({
    limit: limitSchema,
    nextToken: z.string().optional(),
    lastEvaluatedLift: z.string().optional(),
    lastEvaluatedMetadata: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const hasLift = Boolean(data.lastEvaluatedLift);
    const hasMeta = Boolean(data.lastEvaluatedMetadata);
    if (hasLift !== hasMeta) {
      ctx.addIssue({
        code: "custom",
        message: "lastEvaluatedLift and lastEvaluatedMetadata must both be provided",
        path: ["lastEvaluatedLift"],
      });
    }
  });

export type ListQueryInput = z.infer<typeof listQuerySchema>;

export const queryByRidersSchema = z
  .object({
    minRiders: z.coerce.number().nonnegative().optional(),
    maxRiders: z.coerce.number().nonnegative().optional(),
    limit: limitSchema,
    nextToken: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.minRiders !== undefined &&
      data.maxRiders !== undefined &&
      data.minRiders > data.maxRiders
    ) {
      ctx.addIssue({
        code: "custom",
        message: "minRiders cannot be greater than maxRiders",
        path: ["minRiders"],
      });
    }
  });

export type QueryByRidersInput = z.infer<typeof queryByRidersSchema>;

export const liftQuerySchema = z.object({
  limit: limitSchema,
  nextToken: z.string().optional(),
});

export type LiftQueryInput = z.infer<typeof liftQuerySchema>;
