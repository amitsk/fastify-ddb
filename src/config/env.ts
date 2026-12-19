import { z } from "zod";

/**
 * Validated application environment configuration.
 * Parsed lazily so dotenv can load before first access.
 */

const LOG_LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  HOST: z.string().default("0.0.0.0"),
  LOG_LEVEL: z.enum(LOG_LEVELS).default("info"),
  CORS_ORIGIN: z.string().default("*"),
  CORS_CREDENTIALS: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),

  DYNAMODB_MODE: z.enum(["local", "remote"]).default("local"),
  DYNAMODB_TABLE_NAME: z.string().min(1).default("SkiLifts"),
  DYNAMODB_LOCAL_ENDPOINT: z.url().default("http://localhost:8000"),
  DYNAMODB_LOCAL_REGION: z.string().default("us-east-1"),

  AWS_REGION: z.string().default("us-east-1"),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),

  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  RATE_LIMIT_TIME_WINDOW: z.string().default("1 minute"),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | null = null;

/**
 * Parse and cache environment configuration.
 * Call after dotenv.config() in the process entrypoint.
 */
export function getEnv(): Env {
  if (cached) {
    return cached;
  }
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const details = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  cached = result.data;
  return cached;
}

/** Reset cached env (for tests). */
export function resetEnv(): void {
  cached = null;
}

export function isDevelopment(): boolean {
  return getEnv().NODE_ENV === "development";
}

export function isProduction(): boolean {
  return getEnv().NODE_ENV === "production";
}

export function isTest(): boolean {
  return getEnv().NODE_ENV === "test";
}
