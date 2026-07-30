import { DynamoDBClient, type DynamoDBClientConfig } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { getEnv } from "../config/env.js";

/**
 * Configuration for DynamoDB client
 */
export interface DynamoDBConfig {
  mode: "local" | "remote";
  region: string;
  endpoint?: string;
  credentials?: {
    accessKeyId: string;
    secretAccessKey: string;
  };
}

/**
 * GSI name constant
 */
export const GSI_NAME = "SkiLiftsByRiders";

/**
 * Table name from validated environment (resolved at call time).
 */
export function getTableName(): string {
  return getEnv().DYNAMODB_TABLE_NAME;
}

/**
 * Create DynamoDB client based on configuration
 */
export function createDynamoDBClient(config: DynamoDBConfig): DynamoDBDocumentClient {
  const clientConfig: DynamoDBClientConfig = {
    region: config.region,
  };

  // Configure for local DynamoDB
  if (config.mode === "local" && config.endpoint) {
    clientConfig.endpoint = config.endpoint;
    clientConfig.credentials = {
      accessKeyId: "dummy",
      secretAccessKey: "dummy",
    };
  }

  // Only set explicit credentials when both are provided.
  // Omitting credentials lets the default provider chain use the ECS task role, SSO, etc.
  if (config.mode === "remote" && config.credentials) {
    clientConfig.credentials = config.credentials;
  }

  const client = new DynamoDBClient(clientConfig);

  const docClient = DynamoDBDocumentClient.from(client, {
    marshallOptions: {
      removeUndefinedValues: true,
      convertClassInstanceToMap: true,
    },
    unmarshallOptions: {
      wrapNumbers: false,
    },
  });

  return docClient;
}

/**
 * Get DynamoDB configuration from validated environment variables
 */
export function getDynamoDBConfig(): DynamoDBConfig {
  const env = getEnv();

  if (env.DYNAMODB_MODE === "local") {
    return {
      mode: "local",
      region: env.DYNAMODB_LOCAL_REGION,
      endpoint: env.DYNAMODB_LOCAL_ENDPOINT,
    };
  }

  const accessKeyId = env.AWS_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.AWS_SECRET_ACCESS_KEY?.trim();

  const config: DynamoDBConfig = {
    mode: "remote",
    region: env.AWS_REGION,
  };

  if (accessKeyId && secretAccessKey) {
    config.credentials = {
      accessKeyId,
      secretAccessKey,
    };
  }

  return config;
}
