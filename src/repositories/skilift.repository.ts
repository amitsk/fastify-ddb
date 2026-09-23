import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import {
  DeleteCommand,
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { GSI_NAME, getTableName } from "../db/dynamodb.client.js";
import type {
  PaginatedResponse,
  ResortData,
  SkiLiftDynamicData,
  SkiLiftRecord,
  SkiLiftStaticData,
} from "../types/skilift.types.js";
import { ConflictError, mapAwsError, ValidationError } from "../utils/error-handler.js";
import { decodeNextToken, encodeNextToken } from "../utils/pagination.js";

type UpdateFieldMap = Record<string, unknown>;

/**
 * DynamoDB access layer for SkiLifts.
 * Domain rules live in SkiLiftService; this class owns table I/O only.
 */
export class SkiLiftRepository {
  constructor(private readonly dynamodb: DynamoDBDocumentClient) {}

  private get tableName(): string {
    return getTableName();
  }

  async putItem(item: SkiLiftRecord, options?: { failIfExists?: boolean }): Promise<void> {
    try {
      await this.dynamodb.send(
        new PutCommand({
          TableName: this.tableName,
          Item: item,
          ...(options?.failIfExists
            ? {
                ConditionExpression:
                  "attribute_not_exists(Lift) AND attribute_not_exists(Metadata)",
              }
            : {}),
        })
      );
    } catch (error) {
      const name =
        error && typeof error === "object" && "name" in error
          ? String((error as { name: string }).name)
          : "";
      if (name === "ConditionalCheckFailedException") {
        throw new ConflictError(`Ski lift data already exists for ${item.Lift} - ${item.Metadata}`);
      }
      mapAwsError(error, "Failed to put ski lift data");
    }
  }

  async getItem(lift: string, metadata: string): Promise<SkiLiftRecord | null> {
    try {
      const result = await this.dynamodb.send(
        new GetCommand({
          TableName: this.tableName,
          Key: { Lift: lift, Metadata: metadata },
        })
      );
      return (result.Item as SkiLiftRecord | undefined) ?? null;
    } catch (error) {
      mapAwsError(error, "Failed to get ski lift data");
    }
  }

  async queryByLift(
    lift: string,
    limit: number,
    nextToken?: string
  ): Promise<PaginatedResponse<SkiLiftRecord>> {
    const exclusiveStartKey = this.decodeToken(nextToken);
    try {
      const result = await this.dynamodb.send(
        new QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression: "Lift = :lift",
          ExpressionAttributeValues: { ":lift": lift },
          Limit: limit,
          ...(exclusiveStartKey ? { ExclusiveStartKey: exclusiveStartKey } : {}),
        })
      );

      return this.toPaginated(result.Items as SkiLiftRecord[] | undefined, result);
    } catch (error) {
      mapAwsError(error, "Failed to query lift data");
    }
  }

  async updateItem<T extends SkiLiftRecord>(
    lift: string,
    metadata: string,
    fields: UpdateFieldMap
  ): Promise<T> {
    const entries = Object.entries(fields).filter(([, v]) => v !== undefined);
    if (entries.length === 0) {
      throw new ValidationError("No fields to update");
    }

    const updateExpressions: string[] = [];
    const expressionAttributeValues: Record<string, unknown> = {};
    const expressionAttributeNames: Record<string, string> = {};

    for (const [attr, value] of entries) {
      const nameKey = `#${attr}`;
      const valueKey = `:${attr}`;
      updateExpressions.push(`${nameKey} = ${valueKey}`);
      expressionAttributeNames[nameKey] = attr;
      expressionAttributeValues[valueKey] = value;
    }

    try {
      const result = await this.dynamodb.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: { Lift: lift, Metadata: metadata },
          UpdateExpression: `SET ${updateExpressions.join(", ")}`,
          ExpressionAttributeNames: expressionAttributeNames,
          ExpressionAttributeValues: expressionAttributeValues,
          ConditionExpression: "attribute_exists(Lift) AND attribute_exists(Metadata)",
          ReturnValues: "ALL_NEW",
        })
      );
      return result.Attributes as T;
    } catch (error) {
      mapAwsError(error, "Failed to update ski lift data");
    }
  }

  async deleteItem(lift: string, metadata: string): Promise<void> {
    try {
      await this.dynamodb.send(
        new DeleteCommand({
          TableName: this.tableName,
          Key: { Lift: lift, Metadata: metadata },
          ConditionExpression: "attribute_exists(Lift) AND attribute_exists(Metadata)",
        })
      );
    } catch (error) {
      mapAwsError(error, "Failed to delete ski lift data");
    }
  }

  /**
   * Full-table scan for listing.
   * Acceptable for small demo datasets; prefer Query + access-pattern design at scale.
   */
  async scanAll(
    limit: number,
    nextToken?: string,
    exclusiveStartKey?: Record<string, unknown>
  ): Promise<PaginatedResponse<SkiLiftRecord>> {
    const startKey = exclusiveStartKey ?? this.decodeToken(nextToken);
    try {
      const result = await this.dynamodb.send(
        new ScanCommand({
          TableName: this.tableName,
          Limit: limit,
          ...(startKey ? { ExclusiveStartKey: startKey } : {}),
        })
      );
      return this.toPaginated(result.Items as SkiLiftRecord[] | undefined, result);
    } catch (error) {
      mapAwsError(error, "Failed to list ski lifts");
    }
  }

  async queryByRiders(
    lift: string,
    options: {
      minRiders?: number;
      maxRiders?: number;
      limit: number;
      nextToken?: string;
    }
  ): Promise<PaginatedResponse<SkiLiftRecord>> {
    const exclusiveStartKey = this.decodeToken(options.nextToken);
    try {
      let keyConditionExpression = "Lift = :lift";
      const expressionAttributeValues: Record<string, unknown> = {
        ":lift": lift,
      };

      if (options.minRiders !== undefined && options.maxRiders !== undefined) {
        keyConditionExpression += " AND TotalUniqueLiftRiders BETWEEN :minRiders AND :maxRiders";
        expressionAttributeValues[":minRiders"] = options.minRiders;
        expressionAttributeValues[":maxRiders"] = options.maxRiders;
      } else if (options.minRiders !== undefined) {
        keyConditionExpression += " AND TotalUniqueLiftRiders >= :minRiders";
        expressionAttributeValues[":minRiders"] = options.minRiders;
      } else if (options.maxRiders !== undefined) {
        keyConditionExpression += " AND TotalUniqueLiftRiders <= :maxRiders";
        expressionAttributeValues[":maxRiders"] = options.maxRiders;
      }

      const result = await this.dynamodb.send(
        new QueryCommand({
          TableName: this.tableName,
          IndexName: GSI_NAME,
          KeyConditionExpression: keyConditionExpression,
          ExpressionAttributeValues: expressionAttributeValues,
          Limit: options.limit,
          ScanIndexForward: false,
          ...(exclusiveStartKey ? { ExclusiveStartKey: exclusiveStartKey } : {}),
        })
      );

      return this.toPaginated(result.Items as SkiLiftRecord[] | undefined, result);
    } catch (error) {
      mapAwsError(error, "Failed to query by riders");
    }
  }

  /** Lightweight connectivity check for readiness probes. */
  async ping(): Promise<void> {
    try {
      await this.dynamodb.send(
        new ScanCommand({
          TableName: this.tableName,
          Limit: 1,
          ProjectionExpression: "Lift",
        })
      );
    } catch (error) {
      mapAwsError(error, "DynamoDB readiness check failed");
    }
  }

  /** Decode a client token; a present-but-malformed token is a client error, not "start over". */
  private decodeToken(token: string | undefined): Record<string, unknown> | undefined {
    if (!token) {
      return undefined;
    }
    const key = decodeNextToken(token);
    if (!key) {
      throw new ValidationError("Invalid nextToken");
    }
    return key;
  }

  private toPaginated(
    items: SkiLiftRecord[] | undefined,
    result: { LastEvaluatedKey?: Record<string, unknown>; Count?: number }
  ): PaginatedResponse<SkiLiftRecord> {
    const lastKey = result.LastEvaluatedKey;
    const nextToken = encodeNextToken(lastKey);
    return {
      items: items ?? [],
      nextToken,
      lastEvaluatedKey: lastKey
        ? {
            Lift: String(lastKey.Lift ?? ""),
            Metadata: String(lastKey.Metadata ?? ""),
          }
        : undefined,
      count: result.Count ?? items?.length ?? 0,
    };
  }
}

export type { ResortData, SkiLiftDynamicData, SkiLiftStaticData };
