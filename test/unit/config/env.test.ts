import { afterEach, describe, expect, it } from "vitest";
import { getEnv, resetEnv } from "../../../src/config/env.js";

describe("env config", () => {
  afterEach(() => {
    resetEnv();
  });

  it("parses defaults", () => {
    const env = getEnv();
    expect(env.PORT).toBeTypeOf("number");
    expect(env.DYNAMODB_TABLE_NAME).toBeTruthy();
    expect(["local", "remote"]).toContain(env.DYNAMODB_MODE);
  });

  it("caches after first parse", () => {
    const a = getEnv();
    const b = getEnv();
    expect(a).toBe(b);
  });

  it("rejects invalid LOG_LEVEL values", () => {
    const prev = process.env.LOG_LEVEL;
    process.env.LOG_LEVEL = "debg";
    resetEnv();
    try {
      expect(() => getEnv()).toThrow(/LOG_LEVEL/);
    } finally {
      process.env.LOG_LEVEL = prev;
      resetEnv();
    }
  });
});
