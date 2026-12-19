/**
 * Test response factories and helpers for mocked DynamoDB commands.
 */

export interface MockDynamoDBError extends Error {
  name: string;
  code: string;
  $metadata: {
    httpStatusCode: number;
  };
}

/**
 * Create a successful DynamoDB GetCommand response
 */
export function createSuccessResponse<T>(item: T) {
  return {
    Item: item,
    $metadata: {
      httpStatusCode: 200,
    },
  };
}

/**
 * Create a successful QueryCommand / ScanCommand response
 */
export function createQueryResponse<T>(items: T[], lastEvaluatedKey?: Record<string, unknown>) {
  return {
    Items: items,
    Count: items.length,
    ScannedCount: items.length,
    LastEvaluatedKey: lastEvaluatedKey,
    $metadata: {
      httpStatusCode: 200,
    },
  };
}

/**
 * Create a successful PutCommand response
 */
export function createPutResponse() {
  return {
    $metadata: {
      httpStatusCode: 200,
    },
  };
}

/**
 * Create a successful UpdateCommand response with returned attributes
 */
export function createUpdateResponse<T>(attributes: T) {
  return {
    Attributes: attributes,
    $metadata: {
      httpStatusCode: 200,
    },
  };
}

/**
 * Create a successful DeleteCommand response
 */
export function createDeleteResponse() {
  return {
    $metadata: {
      httpStatusCode: 200,
    },
  };
}

/**
 * Create a DynamoDB-shaped error object
 */
export function createDynamoDBError(code: string, message: string): MockDynamoDBError {
  const error = new Error(message) as MockDynamoDBError;
  error.name = code;
  error.code = code;
  error.$metadata = {
    httpStatusCode: code === "ResourceNotFoundException" ? 404 : 500,
  };
  return error;
}
