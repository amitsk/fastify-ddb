# Fastify DynamoDB API - Ski Lifts

A production-ready Fastify API with TypeScript that performs CRUD operations on a DynamoDB SkiLifts table.

## Features

- ✅ **Fastify 5.x** - Fast and low overhead web framework
- ✅ **TypeScript** - Full type safety with strict mode
- ✅ **AWS SDK v3** - DynamoDB Document Client
- ✅ **Zod 4** - Runtime schema validation + env config
- ✅ **ES Modules** - Modern JavaScript module system
- ✅ **Biome 2** - Fast linting and formatting
- ✅ **Middlewares** - Helmet, Compress, CORS, rate limiting
- ✅ **OpenAPI** - Swagger UI at `/docs` generated directly from Zod schemas via `fastify-type-provider-zod`
- ✅ **Plugin Architecture** - DynamoDB as a Fastify plugin
- ✅ **Layered Architecture** - Routes → Services → Repository → DynamoDB
- ✅ **Conditional writes** - Create conflicts (409), update/delete missing (404)
- ✅ **Health / ready** - Liveness (`/health`) and DynamoDB readiness (`/ready`)
- ✅ **Environment Configuration** - Validated env; IAM role-friendly AWS credentials
- ✅ **Comprehensive Testing** - Vitest with 80% coverage thresholds
- ✅ **AWS CDK Deployment** - ECS Fargate, DynamoDB table, optional HTTPS, alarms
- ✅ **Docker Support** - Multi-stage builds with Node.js 24 + compose app service

### Architecture Overview

Every HTTP request follows a clear layered flow:

```
HTTP Request
  → Fastify plugins & middleware (Helmet, Compress, CORS, Rate Limit)
  → Route handler (src/routes/) — parses & validates input with Zod
  → Service (src/services/) — enforces business rules
  → Repository (src/repositories/) — runs DynamoDB SDK commands
  → Response (or global error handler in src/utils/error-handler.ts)
```

Separating these layers makes each piece smaller, easier to read, and easier to test in isolation.

## Project Structure

```
fastify-ddb/
├── src/
│   ├── config/
│   │   └── env.ts                  # Validated environment config (lazy-parsed)
│   ├── db/
│   │   └── dynamodb.client.ts      # DynamoDB client factory
│   ├── plugins/
│   │   └── dynamodb.plugin.ts      # Fastify DynamoDB plugin
│   ├── repositories/
│   │   └── skilift.repository.ts   # DynamoDB access layer
│   ├── routes/
│   │   └── skilift.routes.ts       # API route handlers
│   ├── schemas/
│   │   └── skilift.schemas.ts      # Zod validation schemas
│   ├── services/
│   │   └── skilift.service.ts      # Business logic
│   ├── types/
│   │   └── skilift.types.ts        # TypeScript type definitions
│   ├── utils/
│   │   ├── error-handler.ts        # Error handling utilities
│   │   └── pagination.ts           # Opaque nextToken helpers
│   ├── app.ts                      # App builder helper (used in tests)
│   ├── server.ts                   # Fastify server setup
│   └── index.ts                    # Application entry point
├── test/
│   ├── helpers/                    # Test utilities and mock data
│   ├── unit/                       # Unit tests (config, db, schemas, services, utils)
│   └── integration/                # Integration tests (routes)
├── .github/
│   └── workflows/
│       └── ci.yml                  # GitHub Actions CI (typecheck, lint, build, test)
├── cdk/
│   ├── bin/                        # CDK app entry point
│   ├── lib/                        # CDK stack definitions
│   └── package.json                # CDK dependencies
├── datamodel/
│   └── skilifts.json               # DynamoDB data model
├── scripts/
│   ├── create-table.ts             # Script to create DynamoDB table locally
│   └── test-api.sh                 # Manual curl smoke-test script
├── Dockerfile                      # Multi-stage Docker build (Node.js 24)
├── docker-compose.yml              # Local DynamoDB + app services
├── build.mjs                       # esbuild configuration
├── vitest.config.ts                # Vitest test configuration
├── .env.example                    # Environment variables template (copy to .env)
├── package.json
├── tsconfig.json
├── biome.json
├── QUICKSTART.md
└── TESTING.md
```

## Data Model

Uses the Ski resort data model from the AWS documentation https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/workbench.SampleModels.html#workbench.SampleModels.SkiResortDataModel.

The SkiLifts table uses a composite key design:

- **Partition Key**: `Lift` (e.g., "Lift 3", "Resort Data")
- **Sort Key**: `Metadata` (e.g., "Static Data", "01/01/20")
- **GSI**: `SkiLiftsByRiders` - Query by lift and total unique riders

### Single-Table Design at a Glance

All three record types live in the **same** DynamoDB table (`SkiLifts`), distinguished by their composite key `(Lift, Metadata)`:

| Partition Key (`Lift`) | Sort Key (`Metadata`) | What it stores                                                        |
| ---------------------- | --------------------- | --------------------------------------------------------------------- |
| `"Lift 5"`             | `"Static Data"`       | Permanent lift specs (`VerticalFeet`, `LiftTime`, etc.)               |
| `"Lift 5"`             | `"01/15/24"`          | Daily operational stats (`TotalUniqueLiftRiders`, `LiftStatus`, etc.) |
| `"Resort Data"`        | `"01/15/24"`          | Daily resort-wide summary (`OpenLifts`, etc.)                         |

Why store them together? In DynamoDB there are no SQL `JOIN`s. Grouping related items under the same `Lift` partition key lets one `Query` fetch a lift's static info and daily history in a single fast request.

### Key Concepts Glossary

- **Partition Key vs. Sort Key**: DynamoDB uses the Partition Key (`Lift`) to decide _which storage partition_ holds an item, and the Sort Key (`Metadata`) to _order_ items inside that partition. Together they form a unique primary key.
- **GSI (Global Secondary Index)**: An alternate view of the table with a different sort key. `SkiLiftsByRiders` lets you query a lift's daily records ordered by `TotalUniqueLiftRiders` instead of by date.
- **Conditional Write**: A write with a `ConditionExpression` checked atomically by DynamoDB. We use `attribute_not_exists` on `POST` (returns `409 Conflict` if it already exists) and `attribute_exists` on `PUT`/`DELETE` (returns `404 Not Found` if it is missing).
- **Liveness vs. Readiness**: `/health` (liveness) answers "is the Node.js process running?". `/ready` (readiness) answers "can the app reach DynamoDB and serve traffic?". Load balancers use `/ready` before routing requests.
- **Opaque Cursor Token (`nextToken`)**: A base64url-encoded version of DynamoDB's `LastEvaluatedKey` passed back to continue pagination. _Important:_ base64url is **encoding, not encryption** — in production systems with untrusted clients, sign tokens with an HMAC to prevent tampering.
- **`dotenv` vs. Node 24 `--env-file`**: `src/index.ts` loads `.env` using `dotenv` so local scripts and tools work consistently, though Node 24 also supports `node --env-file-if-exists=.env dist/index.js` natively.

### Data Types

1. **Static Data** - Permanent lift characteristics
   - ExperiencedRidersOnly (boolean)
   - VerticalFeet (number)
   - LiftTime (string)

2. **Dynamic Data** - Daily operational data
   - TotalUniqueLiftRiders (number)
   - AverageSnowCoverageInches (number)
   - LiftStatus (Open | Closed | Pending)
   - AvalancheDanger (Low | Moderate | Considerable | High | Extreme)

3. **Resort Data** - Aggregated resort-level data
   - TotalUniqueLiftRiders (number)
   - AverageSnowCoverageInches (number)
   - AvalancheDanger (string)
   - OpenLifts (number array)

## Installation

```bash
npm install
```

## Configuration

Copy `.env.example` to `.env` and configure:

```bash
cp .env.example .env
```

### Local DynamoDB

```env
DYNAMODB_MODE=local
DYNAMODB_LOCAL_ENDPOINT=http://localhost:8000
DYNAMODB_LOCAL_REGION=us-east-1
DYNAMODB_TABLE_NAME=SkiLifts
```

### Remote DynamoDB (AWS)

Prefer IAM roles (ECS task role, instance profile, or AWS SSO) instead of static keys:

```env
DYNAMODB_MODE=remote
AWS_REGION=us-east-1
DYNAMODB_TABLE_NAME=SkiLifts
# Only set static keys for local testing against AWS; leave unset on Fargate:
# AWS_ACCESS_KEY_ID=your-access-key
# AWS_SECRET_ACCESS_KEY=your-secret-key
```

## Running Local DynamoDB

```bash
# Using Docker
docker run -p 8000:8000 amazon/dynamodb-local

# Or using Docker Compose (starts both DynamoDB Local and the API)
docker compose up -d
```

## Create DynamoDB Table

```bash
# Create the table locally
npm run create-table

# Or use AWS CLI
aws dynamodb create-table \
  --table-name SkiLifts \
  --attribute-definitions \
    AttributeName=Lift,AttributeType=S \
    AttributeName=Metadata,AttributeType=S \
    AttributeName=TotalUniqueLiftRiders,AttributeType=N \
  --key-schema \
    AttributeName=Lift,KeyType=HASH \
    AttributeName=Metadata,KeyType=RANGE \
  --global-secondary-indexes \
    "IndexName=SkiLiftsByRiders,KeySchema=[{AttributeName=Lift,KeyType=HASH},{AttributeName=TotalUniqueLiftRiders,KeyType=RANGE}],Projection={ProjectionType=ALL},ProvisionedThroughput={ReadCapacityUnits=5,WriteCapacityUnits=5}" \
  --provisioned-throughput ReadCapacityUnits=5,WriteCapacityUnits=5 \
  --endpoint-url http://localhost:8000
```

## Development

```bash
# Start development server with hot reload
npm run dev

# Type-check without emitting files
npm run typecheck

# Build for production
npm run build

# Start production server
npm start

# Lint code
npm run lint

# Auto-fix lint and formatting issues
npm run lint:fix

# Format code
npm run format
```

## API Endpoints

### Create Operations

- `POST /api/skilifts/static` - Create static ski lift data
- `POST /api/skilifts/dynamic` - Create dynamic ski lift data
- `POST /api/skilifts/resort` - Create resort-level data

### Read Operations

- `GET /api/skilifts` - List all ski lifts (paginated via `limit` and opaque `nextToken`)
- `GET /api/skilifts/:lift` - Get all data for a specific lift
- `GET /api/skilifts/:lift/:metadata` - Get specific lift data by metadata
- `GET /api/skilifts/:lift/by-riders` - Query lift data sorted by riders descending (GSI)

### Update Operations

- `PUT /api/skilifts/:lift/static` - Update static ski lift data
- `PUT /api/skilifts/:lift/:metadata` - Update dynamic ski lift data

### Delete Operations

- `DELETE /api/skilifts/:lift/:metadata` - Delete ski lift data

### Health, Readiness & Docs

- `GET /health` - Liveness check (process is up)
- `GET /ready` - Readiness check (DynamoDB is reachable; returns 503 if not)
- `GET /docs` - OpenAPI / Swagger UI
- `GET /` - API information

## Example Requests

### Create Static Data

```bash
curl -X POST http://localhost:3000/api/skilifts/static \
  -H "Content-Type: application/json" \
  -d '{
    "Lift": "Lift 5",
    "ExperiencedRidersOnly": true,
    "VerticalFeet": 1200,
    "LiftTime": "8:00"
  }'
```

### Create Dynamic Data

```bash
curl -X POST http://localhost:3000/api/skilifts/dynamic \
  -H "Content-Type: application/json" \
  -d '{
    "Lift": "Lift 5",
    "Metadata": "11/19/25",
    "TotalUniqueLiftRiders": 3500,
    "AverageSnowCoverageInches": 42,
    "LiftStatus": "Open",
    "AvalancheDanger": "Low"
  }'
```

### Get Lift Data

```bash
# Get specific data
curl http://localhost:3000/api/skilifts/Lift%205/11%2F19%2F25

# Get all data for a lift
curl http://localhost:3000/api/skilifts/Lift%205

# Query by riders (descending order)
curl "http://localhost:3000/api/skilifts/Lift%205/by-riders?minRiders=1000"
```

### Update Data

```bash
curl -X PUT http://localhost:3000/api/skilifts/Lift%205/11%2F19%2F25 \
  -H "Content-Type: application/json" \
  -d '{
    "LiftStatus": "Closed",
    "AvalancheDanger": "High"
  }'
```

### Delete Data

```bash
curl -X DELETE http://localhost:3000/api/skilifts/Lift%205/11%2F19%2F25
```

## Architecture

### Plugin Layer

- **DynamoDB Plugin** - Initializes and decorates the Fastify instance with the DynamoDB client and `SkiLiftService`

### Route Layer

- **Route Handlers** - Define API endpoints and handle HTTP requests/responses
- **Validation** - Zod schemas parse and validate body, params, and query strings

### Service Layer

- **Business Logic** - Enforces domain rules (e.g., rejecting empty updates or inverted rider ranges)

### Repository Layer

- **Data Access** - Runs AWS SDK v3 commands (`PutCommand`, `GetCommand`, `QueryCommand`, `UpdateCommand`, `DeleteCommand`, `ScanCommand`) and handles conditional writes and pagination tokens

### Database Layer

- **Client Factory** - Creates the DynamoDB Document Client
- **Configuration** - Validated, environment-based setup for local/remote

## Error Handling

The API uses custom error classes:

- `AppError` - Base error class
- `NotFoundError` - Resource not found (404)
- `ValidationError` - Validation failed (400)
- `ConflictError` - Resource already exists (409)
- `DynamoDBError` - Database operation failed (500)

All errors return a consistent JSON format:

```json
{
  "error": {
    "message": "Error message",
    "code": "ERROR_CODE",
    "statusCode": 400
  }
}
```

## Security

- **Helmet** - Sets security-related HTTP headers
- **CORS** - Configurable cross-origin resource sharing
- **Validation** - All inputs validated with Zod schemas

## Performance

- **Compress** - Gzip compression for responses > 1KB
- **DynamoDB Document Client** - Simplified data marshalling
- **Efficient Queries** - Uses GSI for optimized access patterns

## Testing

This project uses **Vitest** for testing with comprehensive unit and integration test coverage.

### Test Stack

- **Vitest** - Fast, modern test runner with native ESM support
- **aws-sdk-client-mock** - Mock AWS SDK v3 calls without AWS credentials
- **Coverage** - Built-in v8 coverage with 80% thresholds

### Running Tests

```bash
# Run all tests
npm test

# Run unit tests only
npm run test:unit

# Run integration tests only
npm run test:integration

# Watch mode (re-run on changes)
npm run test:watch

# Generate coverage report
npm run test:coverage

# Open Vitest UI
npm run test:ui
```

### Test Structure

```
test/
├── helpers/
│   ├── mock-data.ts          # Sample test data
│   └── test-utils.ts         # Shared utilities
├── unit/
│   ├── config/               # Environment config tests
│   ├── db/                   # DynamoDB client config tests
│   ├── schemas/              # Schema validation tests
│   ├── services/             # Service layer tests
│   └── utils/                # Error handler & pagination tests
└── integration/
    └── routes/               # API endpoint tests
```

### Coverage Requirements

- **Lines**: 80%
- **Functions**: 80%
- **Branches**: 80%
- **Statements**: 80%

For detailed testing documentation, see [TESTING.md](TESTING.md).

## Deployment

### AWS CDK Deployment

Deploy the API to AWS ECS Fargate using AWS CDK infrastructure as code.

#### Prerequisites

- AWS Account with configured credentials
- Docker installed and running
- Node.js 24 or higher
- Existing non-default VPC in your AWS account

The CDK stack **creates and owns** the DynamoDB tables (`SkiLifts-test` and `SkiLifts`) along with the `SkiLiftsByRiders` GSI, using on-demand (`PAY_PER_REQUEST`) billing.

#### Quick Start

```bash
# Install CDK dependencies
npm run cdk:install

# Bootstrap CDK (first time only)
cd cdk && npx cdk bootstrap

# Deploy to test environment
npm run cdk:deploy:test

# Deploy to production
npm run cdk:deploy:prod
```

#### Environments

**Test Environment**

- CPU: 0.5 vCPU, Memory: 1 GB
- Scaling: 1-2 tasks
- Table: `SkiLifts-test`
- Log Level: debug

**Production Environment**

- CPU: 1 vCPU, Memory: 2 GB
- Scaling: 2-10 tasks
- Table: `SkiLifts`
- Log Level: info

#### CDK Commands

```bash
# Synthesize CloudFormation template
npm run cdk:synth:test
npm run cdk:synth:prod

# Preview changes
npm run cdk:diff:test
npm run cdk:diff:prod

# Deploy
npm run cdk:deploy:test
npm run cdk:deploy:prod

# Destroy resources
npm run cdk:destroy:test
npm run cdk:destroy:prod
```

#### Architecture

- **ECS Fargate** - Serverless container orchestration
- **Application Load Balancer** - Public HTTP endpoint
- **Auto-scaling** - CPU and memory-based scaling
- **CloudWatch Logs** - Centralized logging
- **IAM Roles** - DynamoDB table access permissions

For detailed deployment documentation, see [cdk/README.md](cdk/README.md).

### Docker Deployment

Build and run the application using Docker:

```bash
# Build the image
docker build -t fastify-ddb .

# Run the container
docker run -p 3000:3000 \
  -e DYNAMODB_MODE=local \
  -e DYNAMODB_LOCAL_ENDPOINT=http://host.docker.internal:8000 \
  -e DYNAMODB_TABLE_NAME=SkiLifts \
  fastify-ddb
```

## License

MIT
