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
});
