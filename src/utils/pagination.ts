/**
 * Opaque pagination tokens for DynamoDB ExclusiveStartKey / LastEvaluatedKey.
 */

export type DynamoDBKey = {
  Lift: string;
  Metadata: string;
  TotalUniqueLiftRiders?: number;
};

export function encodeNextToken(key: Record<string, unknown> | undefined): string | undefined {
  if (!key || Object.keys(key).length === 0) {
    return undefined;
  }
  return Buffer.from(JSON.stringify(key), "utf8").toString("base64url");
}

export function decodeNextToken(token: string | undefined): Record<string, unknown> | undefined {
  if (!token) {
    return undefined;
  }
  try {
    const parsed = JSON.parse(Buffer.from(token, "base64url").toString("utf8"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return undefined;
  } catch {
    return undefined;
  }
}
