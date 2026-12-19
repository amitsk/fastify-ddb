/**
 * Opaque pagination tokens for DynamoDB ExclusiveStartKey / LastEvaluatedKey.
 *
 * Note: base64url is encoding, NOT encryption. In production APIs with untrusted
 * clients, sign cursor tokens with an HMAC so callers cannot forge keys.
 */

export type DynamoDBKey = {
  Lift: string;
  Metadata: string;
  TotalUniqueLiftRiders?: number;
};

function isValidKey(value: unknown): value is DynamoDBKey {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.Lift !== "string" || candidate.Lift.length === 0) {
    return false;
  }
  if (typeof candidate.Metadata !== "string" || candidate.Metadata.length === 0) {
    return false;
  }
  if (
    candidate.TotalUniqueLiftRiders !== undefined &&
    (typeof candidate.TotalUniqueLiftRiders !== "number" ||
      !Number.isFinite(candidate.TotalUniqueLiftRiders))
  ) {
    return false;
  }
  return true;
}

export function encodeNextToken(key: Record<string, unknown> | undefined): string | undefined {
  if (!key || Object.keys(key).length === 0) {
    return undefined;
  }
  return Buffer.from(JSON.stringify(key), "utf8").toString("base64url");
}

export function decodeNextToken(token: string | undefined): DynamoDBKey | undefined {
  if (!token) {
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(Buffer.from(token, "base64url").toString("utf8"));
    return isValidKey(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}
