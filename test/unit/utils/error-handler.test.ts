import { describe, expect, it } from "vitest";
import { ZodError, z } from "zod";
import {
  AppError,
  ConflictError,
  DynamoDBError,
  formatErrorResponse,
  getStatusCodeFromError,
  mapAwsError,
  NotFoundError,
  ValidationError,
} from "../../../src/utils/error-handler.js";

describe("Error Handlers", () => {
  describe("DynamoDBError", () => {
    it("should create error with message", () => {
      const error = new DynamoDBError("Database operation failed");
      expect(error.message).toBe("Database operation failed");
      expect(error.name).toBe("DynamoDBError");
      expect(error.statusCode).toBe(500);
    });

    it("should preserve own stack and set standard cause", () => {
      const cause = new Error("Connection timeout");
      const error = new DynamoDBError("Database operation failed", cause);
      expect(error.message).toBe("Database operation failed");
      expect(error.cause).toBe(cause);
      expect(error.stack).not.toBe(cause.stack);
      expect(error.stack).toContain("DynamoDBError");
    });

    it("should be instance of Error", () => {
      const error = new DynamoDBError("Test error");
      expect(error).toBeInstanceOf(Error);
      expect(error).toBeInstanceOf(DynamoDBError);
    });
  });

  describe("NotFoundError", () => {
    it("should create error with message", () => {
      const error = new NotFoundError("Resource not found");
      expect(error.message).toBe("Resource not found");
      expect(error.name).toBe("NotFoundError");
      expect(error.statusCode).toBe(404);
    });
  });

  describe("ValidationError", () => {
    it("should create error with message", () => {
      const error = new ValidationError("Invalid input data");
      expect(error.message).toBe("Invalid input data");
      expect(error.name).toBe("ValidationError");
      expect(error.statusCode).toBe(400);
    });
  });

  describe("ConflictError", () => {
    it("should create 409 conflict", () => {
      const error = new ConflictError("Already exists");
      expect(error.statusCode).toBe(409);
      expect(error.code).toBe("CONFLICT");
    });
  });

  describe("formatErrorResponse", () => {
    it("formats AppError", () => {
      const body = formatErrorResponse(new NotFoundError("missing"));
      expect(body.error.statusCode).toBe(404);
      expect(body.error.code).toBe("NOT_FOUND");
      expect(body.error.message).toBe("missing");
    });

    it("formats ZodError with issue details only", () => {
      const schema = z.object({ name: z.string().min(1) });
      const parsed = schema.safeParse({ name: "" });
      expect(parsed.success).toBe(false);
      if (parsed.success) return;

      const body = formatErrorResponse(parsed.error);
      expect(body.error.statusCode).toBe(400);
      expect(body.error.code).toBe("VALIDATION_ERROR");
      expect(Array.isArray(body.error.details)).toBe(true);
      expect(body.error.details).not.toBeInstanceOf(ZodError);
    });

    it("masks message and stack for generic errors", () => {
      const err = new Error("boom");
      const body = formatErrorResponse(err);
      expect(body.error.message).toBe("Internal server error");
      expect(body.error.statusCode).toBe(500);
      expect(JSON.stringify(body)).not.toContain("stack");
    });
  });

  describe("mapAwsError", () => {
    it("maps ConditionalCheckFailedException to NotFoundError", () => {
      const err = Object.assign(new Error("cond"), {
        name: "ConditionalCheckFailedException",
      });
      expect(() => mapAwsError(err, "fail")).toThrow(NotFoundError);
    });

    it("maps ConditionalCheckFailedException to ConflictError when requested", () => {
      const err = Object.assign(new Error("cond"), {
        name: "ConditionalCheckFailedException",
      });
      expect(() =>
        mapAwsError(err, "fail", {
          onConditionFailed: "conflict",
          conditionFailedMessage: "already exists",
        })
      ).toThrow(ConflictError);
    });

    it("maps throttling to 503", () => {
      const err = Object.assign(new Error("slow"), {
        name: "ThrottlingException",
      });
      try {
        mapAwsError(err, "fail");
        expect.unreachable();
      } catch (e) {
        expect(e).toBeInstanceOf(AppError);
        expect((e as AppError).statusCode).toBe(503);
      }
    });

    it("maps unknown to DynamoDBError", () => {
      const err = new Error("other");
      expect(() => mapAwsError(err, "fail")).toThrow(DynamoDBError);
    });
  });

  describe("getStatusCodeFromError", () => {
    it("returns status from formatted body", () => {
      expect(getStatusCodeFromError(new ValidationError("x"))).toBe(400);
    });
  });

  describe("Error hierarchy", () => {
    it("should be distinguishable by type", () => {
      const dbError = new DynamoDBError("DB error");
      const notFoundError = new NotFoundError("Not found");
      const validationError = new ValidationError("Validation error");

      expect(dbError).toBeInstanceOf(DynamoDBError);
      expect(notFoundError).toBeInstanceOf(NotFoundError);
      expect(validationError).toBeInstanceOf(ValidationError);
    });
  });
});
