import { describe, expect, it } from "vitest";
import { decodeNextToken, encodeNextToken } from "../../../src/utils/pagination.js";

describe("pagination tokens", () => {
  it("encodes and decodes a DynamoDB key", () => {
    const key = { Lift: "Lift 1", Metadata: "Static Data" };
    const token = encodeNextToken(key);
    expect(token).toBeDefined();
    expect(decodeNextToken(token)).toEqual(key);
  });

  it("returns undefined for empty key / token", () => {
    expect(encodeNextToken(undefined)).toBeUndefined();
    expect(encodeNextToken({})).toBeUndefined();
    expect(decodeNextToken(undefined)).toBeUndefined();
    expect(decodeNextToken("not-valid-base64!!!")).toBeUndefined();
  });

  it("encodes and decodes a GSI key with TotalUniqueLiftRiders", () => {
    const key = { Lift: "Lift 1", Metadata: "01/15/24", TotalUniqueLiftRiders: 1200 };
    const token = encodeNextToken(key);
    expect(decodeNextToken(token)).toEqual(key);
  });

  it("rejects decoded objects missing required key fields", () => {
    const bad = Buffer.from(JSON.stringify({ foo: "bar" }), "utf8").toString("base64url");
    expect(decodeNextToken(bad)).toBeUndefined();

    const nonFinite = Buffer.from(
      JSON.stringify({ Lift: "Lift 1", Metadata: "01/15/24", TotalUniqueLiftRiders: "abc" }),
      "utf8"
    ).toString("base64url");
    expect(decodeNextToken(nonFinite)).toBeUndefined();
  });
});
