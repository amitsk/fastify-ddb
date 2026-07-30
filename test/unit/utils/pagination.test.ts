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
});
