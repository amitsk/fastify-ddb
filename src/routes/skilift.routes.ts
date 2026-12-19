import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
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

/**
 * Register SkiLift routes.
 * Static path segments are registered before parametric ones so
 * `/by-riders` and `/static` are not captured by `:metadata`.
 *
 * Using `withTypeProvider<ZodTypeProvider>()` validates requests at runtime
 * AND automatically generates OpenAPI documentation at `/docs`.
 */
export async function skiLiftRoutes(fastify: FastifyInstance) {
  const app = fastify.withTypeProvider<ZodTypeProvider>();
  const service = fastify.skiLiftService;

  // --- Creates (static paths) ---

  app.post(
    "/api/skilifts/static",
    {
      schema: {
        tags: ["skilifts"],
        summary: "Create static ski lift data",
        body: createStaticDataSchema,
      },
    },
    async (request, reply) => {
      const result = await service.createStaticData(request.body);
      return reply.code(201).send(result);
    }
  );

  app.post(
    "/api/skilifts/dynamic",
    {
      schema: {
        tags: ["skilifts"],
        summary: "Create daily dynamic ski lift data",
        body: createDynamicDataSchema,
      },
    },
    async (request, reply) => {
      const result = await service.createDynamicData(request.body);
      return reply.code(201).send(result);
    }
  );

  app.post(
    "/api/skilifts/resort",
    {
      schema: {
        tags: ["skilifts"],
        summary: "Create daily resort-level data",
        body: createResortDataSchema,
      },
    },
    async (request, reply) => {
      const result = await service.createResortData(request.body);
      return reply.code(201).send(result);
    }
  );

  // --- List (before :lift) ---

  app.get(
    "/api/skilifts",
    {
      schema: {
        tags: ["skilifts"],
        summary: "List all ski lift records (paginated)",
        querystring: listQuerySchema,
      },
    },
    async (request, reply) => {
      const result = await service.listSkiLifts(request.query);
      return reply.send(result);
    }
  );

  // --- Lift-scoped static segments (before :lift/:metadata) ---

  app.get(
    "/api/skilifts/:lift/by-riders",
    {
      schema: {
        tags: ["skilifts"],
        summary: "Query lift records sorted by riders descending (GSI)",
        params: liftParamsSchema,
        querystring: queryByRidersSchema,
      },
    },
    async (request, reply) => {
      const result = await service.queryByRiders(request.params.lift, request.query);
      return reply.send(result);
    }
  );

  app.put(
    "/api/skilifts/:lift/static",
    {
      schema: {
        tags: ["skilifts"],
        summary: "Update static ski lift data",
        params: liftParamsSchema,
        body: updateStaticDataSchema,
      },
    },
    async (request, reply) => {
      const result = await service.updateStaticData(request.params.lift, request.body);
      return reply.send(result);
    }
  );

  // --- Lift collection ---

  app.get(
    "/api/skilifts/:lift",
    {
      schema: {
        tags: ["skilifts"],
        summary: "Get all records for a specific lift",
        params: liftParamsSchema,
        querystring: liftQuerySchema,
      },
    },
    async (request, reply) => {
      const result = await service.queryLiftData(request.params.lift, request.query);
      return reply.send(result);
    }
  );

  // --- Item-level (parametric metadata last) ---

  app.get(
    "/api/skilifts/:lift/:metadata",
    {
      schema: {
        tags: ["skilifts"],
        summary: "Get a specific ski lift record by metadata key",
        params: liftMetadataParamsSchema,
      },
    },
    async (request, reply) => {
      const result = await service.getSkiLift(request.params.lift, request.params.metadata);
      return reply.send(result);
    }
  );

  app.put(
    "/api/skilifts/:lift/:metadata",
    {
      schema: {
        tags: ["skilifts"],
        summary: "Update dynamic ski lift data",
        params: liftMetadataParamsSchema,
        body: updateDynamicDataSchema,
      },
    },
    async (request, reply) => {
      const result = await service.updateDynamicData(
        request.params.lift,
        request.params.metadata,
        request.body
      );
      return reply.send(result);
    }
  );

  app.delete(
    "/api/skilifts/:lift/:metadata",
    {
      schema: {
        tags: ["skilifts"],
        summary: "Delete a ski lift record",
        params: liftMetadataParamsSchema,
      },
    },
    async (request, reply) => {
      await service.deleteSkiLift(request.params.lift, request.params.metadata);
      return reply.code(204).send();
    }
  );
}
