import {
  CreateTableCommand,
  DynamoDBClient,
  ResourceInUseException,
} from "@aws-sdk/client-dynamodb";
import dotenv from "dotenv";
import { GSI_NAME } from "../src/db/dynamodb.client.js";

// Load environment variables
dotenv.config();

const client = new DynamoDBClient({
  region: process.env.DYNAMODB_LOCAL_REGION || "us-east-1",
  endpoint: process.env.DYNAMODB_LOCAL_ENDPOINT || "http://localhost:8000",
  credentials: {
    accessKeyId: "dummy",
    secretAccessKey: "dummy",
  },
});

const tableName = process.env.DYNAMODB_TABLE_NAME || "SkiLifts";

async function createTable() {
  const command = new CreateTableCommand({
    TableName: tableName,
    AttributeDefinitions: [
      {
        AttributeName: "Lift",
        AttributeType: "S",
      },
      {
        AttributeName: "Metadata",
        AttributeType: "S",
      },
      {
        AttributeName: "TotalUniqueLiftRiders",
        AttributeType: "N",
      },
    ],
    KeySchema: [
      {
        AttributeName: "Lift",
        KeyType: "HASH",
      },
      {
        AttributeName: "Metadata",
        KeyType: "RANGE",
      },
    ],
    GlobalSecondaryIndexes: [
      {
        IndexName: GSI_NAME,
        KeySchema: [
          {
            AttributeName: "Lift",
            KeyType: "HASH",
          },
          {
            AttributeName: "TotalUniqueLiftRiders",
            KeyType: "RANGE",
          },
        ],
        // ALL so queryByRiders returns full items (not sparse projection)
        Projection: {
          ProjectionType: "ALL",
        },
        // ProvisionedThroughput is used for local DynamoDB; CDK uses PAY_PER_REQUEST in AWS.
        ProvisionedThroughput: {
          ReadCapacityUnits: 5,
          WriteCapacityUnits: 5,
        },
      },
    ],
    ProvisionedThroughput: {
      ReadCapacityUnits: 5,
      WriteCapacityUnits: 5,
    },
  });

  try {
    const response = await client.send(command);
    console.log("Table created successfully!");
    console.log(`Table Name: ${tableName}`);
    console.log(`Table Status: ${response.TableDescription?.TableStatus}`);
    console.log(`Table ARN: ${response.TableDescription?.TableArn}`);
  } catch (error) {
    if (error instanceof ResourceInUseException) {
      console.log(`Table "${tableName}" already exists`);
    } else {
      console.error("Error creating table:", error);
      throw error;
    }
  }
}

createTable()
  .then(() => {
    console.log("\nSetup complete!");
  })
  .catch((error) => {
    console.error("\nSetup failed:", error);
    process.exitCode = 1;
  })
  .finally(() => {
    client.destroy();
  });
