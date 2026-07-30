import type { FastifyInstance } from "fastify";
import {
  createDynamicDataSchema,
  createResortDataSchema,
  createStaticDataSchema,
  liftMetadataParamsSchema,
  liftParamsSchema,
  liftQuerySchema,
  listQuerySchema,
  queryByRidersSchema,
  updateDynamicDataSchema,
  updateStaticDataSchema,
} from "../schemas/skilift.schemas.js";
import { SkiLiftService } from "../services/skilift.service.js";

/**
 * Register SkiLift routes.
 * Static path segments are registered before parametric ones so
 * `/by-riders` and `/static` are not captured by `:metadata`.
 */
export async function skiLiftRoutes(fastify: FastifyInstance) {
  const service = new SkiLiftService(fastify.dynamodb);

  // --- Creates (static paths) ---

  fastify.post("/api/skilifts/static", async (request, reply) => {
    const data = createStaticDataSchema.parse(request.body);
    const result = await service.createStaticData(data);
    return reply.code(201).send(result);
  });

  fastify.post("/api/skilifts/dynamic", async (request, reply) => {
    const data = createDynamicDataSchema.parse(request.body);
    const result = await service.createDynamicData(data);
    return reply.code(201).send(result);
  });

  fastify.post("/api/skilifts/resort", async (request, reply) => {
    const data = createResortDataSchema.parse(request.body);
    const result = await service.createResortData(data);
    return reply.code(201).send(result);
  });

  // --- List (before :lift) ---

  fastify.get("/api/skilifts", async (request, reply) => {
    const query = listQuerySchema.parse(request.query);
    const result = await service.listSkiLifts(query);
    return reply.send(result);
  });

  // --- Lift-scoped static segments (before :lift/:metadata) ---

  fastify.get("/api/skilifts/:lift/by-riders", async (request, reply) => {
    const { lift } = liftParamsSchema.parse(request.params);
    const query = queryByRidersSchema.parse(request.query);
    const result = await service.queryByRiders(lift, query);
    return reply.send(result);
  });

  fastify.put("/api/skilifts/:lift/static", async (request, reply) => {
    const { lift } = liftParamsSchema.parse(request.params);
    const data = updateStaticDataSchema.parse(request.body);
    const result = await service.updateStaticData(lift, data);
    return reply.send(result);
  });

  // --- Lift collection ---

  fastify.get("/api/skilifts/:lift", async (request, reply) => {
    const { lift } = liftParamsSchema.parse(request.params);
    const query = liftQuerySchema.parse(request.query);
    const result = await service.queryLiftData(lift, query);
    return reply.send(result);
  });

  // --- Item-level (parametric metadata last) ---

  fastify.get("/api/skilifts/:lift/:metadata", async (request, reply) => {
    const { lift, metadata } = liftMetadataParamsSchema.parse(request.params);
    const result = await service.getSkiLift(lift, metadata);
    return reply.send(result);
  });

  fastify.put("/api/skilifts/:lift/:metadata", async (request, reply) => {
    const { lift, metadata } = liftMetadataParamsSchema.parse(request.params);
    const data = updateDynamicDataSchema.parse(request.body);
    const result = await service.updateDynamicData(lift, metadata, data);
    return reply.send(result);
  });

  fastify.delete("/api/skilifts/:lift/:metadata", async (request, reply) => {
    const { lift, metadata } = liftMetadataParamsSchema.parse(request.params);
    await service.deleteSkiLift(lift, metadata);
    return reply.code(204).send();
  });
}
