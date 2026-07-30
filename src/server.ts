import compress from "@fastify/compress";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import Fastify from "fastify";
import { getEnv, isDevelopment, isTest } from "./config/env.js";
import dynamoDBPlugin from "./plugins/dynamodb.plugin.js";
import { skiLiftRoutes } from "./routes/skilift.routes.js";
import { formatErrorResponse, getStatusCodeFromError } from "./utils/error-handler.js";

/**
 * Build Fastify server
 */
export async function buildServer() {
  const env = getEnv();

  const fastify = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      transport:
        isDevelopment() && !isTest()
          ? {
              target: "pino-pretty",
              options: {
                translateTime: "HH:MM:ss Z",
                ignore: "pid,hostname",
              },
            }
          : undefined,
    },
    genReqId: (req) => {
      const existing = req.headers["x-request-id"];
      if (typeof existing === "string" && existing.length > 0) {
        return existing;
      }
      return crypto.randomUUID();
    },
    requestIdHeader: "x-request-id",
  });

  // Global error handler (Zod, AppError, Fastify errors)
  fastify.setErrorHandler((error, request, reply) => {
    const body = formatErrorResponse(error);
    const statusCode = getStatusCodeFromError(error);

    if (statusCode >= 500) {
      request.log.error({ err: error }, "Request failed");
    } else {
      request.log.info({ err: error }, "Request rejected");
    }

    reply.header("x-request-id", request.id);
    return reply.code(statusCode).send(body);
  });

  fastify.setNotFoundHandler((request, reply) => {
    return reply.code(404).send({
      error: {
        message: `Route ${request.method} ${request.url} not found`,
        code: "NOT_FOUND",
        statusCode: 404,
      },
    });
  });

  await fastify.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
      },
    },
  });

  await fastify.register(compress, {
    global: true,
    threshold: 1024,
  });

  // credentials:true is invalid with origin:* — force credentials off for wildcard
  const allowAllOrigins = env.CORS_ORIGIN === "*";
  await fastify.register(cors, {
    origin: allowAllOrigins ? true : env.CORS_ORIGIN,
    credentials: allowAllOrigins ? false : env.CORS_CREDENTIALS,
  });

  if (!isTest()) {
    await fastify.register(rateLimit, {
      max: env.RATE_LIMIT_MAX,
      timeWindow: env.RATE_LIMIT_TIME_WINDOW,
    });
  }

  await fastify.register(swagger, {
    openapi: {
      info: {
        title: "Fastify DynamoDB API",
        description: "Ski Lift CRUD API with DynamoDB",
        version: "1.0.0",
      },
      servers: [
        {
          url: `http://${env.HOST === "0.0.0.0" ? "localhost" : env.HOST}:${env.PORT}`,
        },
      ],
      tags: [
        { name: "health", description: "Health and readiness" },
        { name: "skilifts", description: "Ski lift operations" },
      ],
    },
  });

  await fastify.register(swaggerUi, {
    routePrefix: "/docs",
    uiConfig: {
      docExpansion: "list",
      deepLinking: true,
    },
  });

  await fastify.register(dynamoDBPlugin);
  await fastify.register(skiLiftRoutes);

  // Liveness: process is up
  fastify.get(
    "/health",
    {
      schema: {
        tags: ["health"],
        response: {
          200: {
            type: "object",
            properties: {
              status: { type: "string" },
              timestamp: { type: "string" },
              uptime: { type: "number" },
            },
          },
        },
      },
    },
    async () => ({
      status: "ok",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    })
  );

  // Readiness: DynamoDB reachable
  fastify.get(
    "/ready",
    {
      schema: {
        tags: ["health"],
      },
    },
    async (_request, reply) => {
      try {
        await fastify.skiLiftService.checkReadiness();
        return {
          status: "ready",
          timestamp: new Date().toISOString(),
        };
      } catch {
        return reply.code(503).send({
          error: {
            message: "DynamoDB is not reachable",
            code: "NOT_READY",
            statusCode: 503,
          },
        });
      }
    }
  );

  fastify.get("/", async () => ({
    name: "Fastify DynamoDB API",
    version: "1.0.0",
    description: "Ski Lift CRUD API with DynamoDB",
    endpoints: {
      health: "/health",
      ready: "/ready",
      docs: "/docs",
      api: "/api/skilifts",
    },
  }));

  return fastify;
}

/**
 * Start the server
 */
export async function startServer() {
  const env = getEnv();
  const fastify = await buildServer();

  const host = env.HOST;
  const port = env.PORT;

  try {
    await fastify.listen({ host, port });
    fastify.log.info(`Server listening on http://${host}:${port}`);
    fastify.log.info(`OpenAPI docs at http://${host}:${port}/docs`);
  } catch (error) {
    fastify.log.error(error);
    process.exit(1);
  }

  const signals = ["SIGINT", "SIGTERM"] as const;
  for (const signal of signals) {
    process.on(signal, async () => {
      fastify.log.info(`Received ${signal}, closing server gracefully`);
      await fastify.close();
      process.exit(0);
    });
  }

  return fastify;
}
