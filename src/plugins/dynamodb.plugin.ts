import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import type { FastifyPluginAsync } from "fastify";
import fp from "fastify-plugin";
import { createDynamoDBClient, getDynamoDBConfig } from "../db/dynamodb.client.js";
import { SkiLiftRepository } from "../repositories/skilift.repository.js";
import { SkiLiftService } from "../services/skilift.service.js";

/**
 * Extend Fastify instance with DynamoDB client and shared services
 */
declare module "fastify" {
  interface FastifyInstance {
    dynamodb: DynamoDBDocumentClient;
    skiLiftService: SkiLiftService;
  }
}

/**
 * DynamoDB plugin for Fastify
 * Initializes and decorates the Fastify instance with a DynamoDB client
 */
const dynamoDBPlugin: FastifyPluginAsync = async (fastify) => {
  const config = getDynamoDBConfig();

  fastify.log.info(
    `Initializing DynamoDB client in ${config.mode} mode (region: ${config.region})`
  );

  const dynamodbClient = createDynamoDBClient(config);
  const skiLiftRepository = new SkiLiftRepository(dynamodbClient);
  const skiLiftService = new SkiLiftService(skiLiftRepository);

  fastify.decorate("dynamodb", dynamodbClient);
  fastify.decorate("skiLiftService", skiLiftService);

  fastify.addHook("onClose", async (instance) => {
    instance.log.info("Closing DynamoDB client");
    instance.dynamodb.destroy();
  });

  fastify.log.info("DynamoDB client initialized successfully");
};

export default fp(dynamoDBPlugin, {
  name: "dynamodb-plugin",
});
