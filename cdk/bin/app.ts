#!/usr/bin/env node
import * as cdk from "aws-cdk-lib";
import { prodConfig, testConfig } from "../lib/config.js";
import { FargateStack } from "../lib/fargate-stack.js";

const app = new cdk.App();

// Account is required; per-stack region comes from lib/config.ts
const account = process.env.CDK_DEFAULT_ACCOUNT;

if (!account) {
  throw new Error("CDK_DEFAULT_ACCOUNT environment variable must be set");
}

// Test Environment Stack
new FargateStack(app, "FastifyDdbStack-test", {
  config: testConfig,
  env: {
    account,
    region: testConfig.region,
  },
  description: "Fastify DynamoDB API - Test Environment",
});

// Production Environment Stack
new FargateStack(app, "FastifyDdbStack-prod", {
  config: prodConfig,
  env: {
    account,
    region: prodConfig.region,
  },
  description: "Fastify DynamoDB API - Production Environment",
});

app.synth();
