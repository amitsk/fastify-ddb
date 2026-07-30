import { afterEach, describe, expect, it } from "vitest";
import { resetEnv } from "../../../src/config/env.js";
import { getDynamoDBConfig } from "../../../src/db/dynamodb.client.js";

describe("getDynamoDBConfig", () => {
  afterEach(() => {
    delete process.env.AWS_ACCESS_KEY_ID;
    delete process.env.AWS_SECRET_ACCESS_KEY;
    process.env.DYNAMODB_MODE = "local";
    resetEnv();
  });

  it("does not set empty credentials for remote mode (task role)", () => {
    process.env.DYNAMODB_MODE = "remote";
    process.env.AWS_ACCESS_KEY_ID = "";
    process.env.AWS_SECRET_ACCESS_KEY = "";
    resetEnv();

    const config = getDynamoDBConfig();
    expect(config.mode).toBe("remote");
    expect(config.credentials).toBeUndefined();
  });

  it("sets credentials when both keys are provided", () => {
    process.env.DYNAMODB_MODE = "remote";
    process.env.AWS_ACCESS_KEY_ID = "AKIAEXAMPLE";
    process.env.AWS_SECRET_ACCESS_KEY = "secret";
    resetEnv();

    const config = getDynamoDBConfig();
    expect(config.credentials).toEqual({
      accessKeyId: "AKIAEXAMPLE",
      secretAccessKey: "secret",
    });
  });

  it("uses local endpoint in local mode", () => {
    process.env.DYNAMODB_MODE = "local";
    resetEnv();

    const config = getDynamoDBConfig();
    expect(config.mode).toBe("local");
    expect(config.endpoint).toContain("8000");
  });
});
