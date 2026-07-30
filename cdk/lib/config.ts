export interface EnvironmentConfig {
    environmentName: string;
    region: string;

    // ECS Configuration
    cpu: number;
    memory: number;
    desiredCount: number;
    minCapacity: number;
    maxCapacity: number;

    // Application Configuration
    port: number;
    logLevel: string;
    nodeEnv: string;

    // DynamoDB Configuration
    dynamoDbTableName: string;
    dynamoDbMode: "remote";

    // CORS Configuration
    corsOrigin: string;

    // Optional ACM certificate ARN for HTTPS on the ALB
    certificateArn?: string;

    // Optional SNS topic ARN for CloudWatch alarms
    alarmTopicArn?: string;

    // VPC Configuration
    vpcLookupTags?: Record<string, string>;
}

export const testConfig: EnvironmentConfig = {
    environmentName: "test",
    region: process.env.AWS_REGION || "us-east-1",

    cpu: 512,
    memory: 1024,
    desiredCount: 1,
    minCapacity: 1,
    maxCapacity: 2,

    port: 3000,
    logLevel: "debug",
    nodeEnv: "production",

    dynamoDbTableName: "SkiLifts-test",
    dynamoDbMode: "remote",

    corsOrigin: "*",

    // certificateArn: process.env.TEST_ACM_CERTIFICATE_ARN,
    // vpcLookupTags: { Environment: 'test' },
};

export const prodConfig: EnvironmentConfig = {
    environmentName: "prod",
    region: process.env.AWS_REGION || "us-east-1",

    cpu: 1024,
    memory: 2048,
    desiredCount: 2,
    minCapacity: 2,
    maxCapacity: 10,

    port: 3000,
    logLevel: "info",
    nodeEnv: "production",

    dynamoDbTableName: "SkiLifts",
    dynamoDbMode: "remote",

    // Set a concrete origin in production (not *)
    corsOrigin: process.env.PROD_CORS_ORIGIN || "https://example.com",

    certificateArn: process.env.PROD_ACM_CERTIFICATE_ARN,
    alarmTopicArn: process.env.PROD_ALARM_TOPIC_ARN,

    // vpcLookupTags: { Environment: 'prod' },
};
