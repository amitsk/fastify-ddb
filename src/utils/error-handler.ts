import { ZodError } from "zod";

/**
 * Custom error classes for the application
 */

export class AppError extends Error {
  constructor(
    message: string,
    public statusCode: number = 500,
    public code?: string,
    public details?: unknown
  ) {
    super(message);
    this.name = this.constructor.name;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found") {
    super(message, 404, "NOT_FOUND");
  }
}

export class ValidationError extends AppError {
  constructor(message = "Validation failed", details?: unknown) {
    super(message, 400, "VALIDATION_ERROR", details);
  }
}

export class ConflictError extends AppError {
  constructor(message = "Resource already exists") {
    super(message, 409, "CONFLICT");
  }
}

export class DynamoDBError extends AppError {
  public cause?: unknown;

  constructor(message: string, originalError?: unknown) {
    super(message, 500, "DYNAMODB_ERROR");
    if (originalError) {
      this.cause = originalError;
      if (originalError instanceof Error && originalError.stack) {
        this.stack = originalError.stack;
      }
    }
  }
}

/**
 * Map known AWS / DynamoDB errors to application errors.
 */
export function mapAwsError(error: unknown, fallbackMessage: string): never {
  const name =
    error && typeof error === "object" && "name" in error
      ? String((error as { name: string }).name)
      : "";

  if (name === "ConditionalCheckFailedException") {
    throw new NotFoundError("Resource not found or condition failed");
  }
  if (name === "ResourceNotFoundException") {
    throw new NotFoundError("DynamoDB table or resource not found");
  }
  if (name === "ProvisionedThroughputExceededException" || name === "ThrottlingException") {
    throw new AppError("Request throttled by DynamoDB", 503, "THROTTLED");
  }

  throw new DynamoDBError(fallbackMessage, error);
}

export type ErrorResponseBody = {
  error: {
    message: string;
    code: string;
    statusCode: number;
    details?: unknown;
  };
};

/**
 * Format error response for HTTP clients.
 * Never includes stack traces or full raw error objects.
 */
export function formatErrorResponse(error: unknown): ErrorResponseBody {
  if (error instanceof AppError) {
    return {
      error: {
        message: error.message,
        code: error.code ?? "APP_ERROR",
        statusCode: error.statusCode,
        ...(error.details !== undefined ? { details: error.details } : {}),
      },
    };
  }

  if (error instanceof ZodError) {
    return {
      error: {
        message: "Validation failed",
        code: "VALIDATION_ERROR",
        statusCode: 400,
        details: error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
          code: issue.code,
        })),
      },
    };
  }

  // Fastify validation / malformed JSON
  if (
    error &&
    typeof error === "object" &&
    "statusCode" in error &&
    typeof (error as { statusCode: unknown }).statusCode === "number"
  ) {
    const statusCode = (error as { statusCode: number }).statusCode;
    const message =
      "message" in error && typeof (error as { message: unknown }).message === "string"
        ? (error as { message: string }).message
        : "Request error";
    return {
      error: {
        message,
        code: statusCode >= 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR",
        statusCode,
      },
    };
  }

  const message = error instanceof Error && error.message ? error.message : "Internal server error";

  return {
    error: {
      message,
      code: "INTERNAL_ERROR",
      statusCode: 500,
    },
  };
}

export function getStatusCodeFromError(error: unknown): number {
  return formatErrorResponse(error).error.statusCode;
}
