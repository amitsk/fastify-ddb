# Fastify DynamoDB API - Quick Start Guide

## Prerequisites

- Node.js 24+ installed
- Docker (for local DynamoDB)
- npm

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Start Local DynamoDB

```bash
# Option 1: Docker
docker run -p 8000:8000 amazon/dynamodb-local

# Option 2: Docker Compose (starts DynamoDB Local and the API)
docker compose up -d
```

### 3. Create DynamoDB Table

```bash
npm run create-table
```

### 4. Start the Server

```bash
# Development (with hot reload)
npm run dev

# Production
npm run build
npm start
```

### 5. Test the API

```bash
# Make the script executable
chmod +x scripts/test-api.sh

# Run tests
./scripts/test-api.sh
```

## Environment Variables

Copy `.env.example` to `.env` and configure:

```env
# Server
PORT=3000
HOST=0.0.0.0
NODE_ENV=development

# DynamoDB (Local)
DYNAMODB_MODE=local
DYNAMODB_LOCAL_ENDPOINT=http://localhost:8000
DYNAMODB_LOCAL_REGION=us-east-1
DYNAMODB_TABLE_NAME=SkiLifts
```

For remote DynamoDB, prefer IAM roles (ECS task role, SSO, etc.) and set:

```env
DYNAMODB_MODE=remote
AWS_REGION=us-east-1
# Optional: only set static keys for local AWS testing
# AWS_ACCESS_KEY_ID=your-key
# AWS_SECRET_ACCESS_KEY=your-secret
```

## API Endpoints

### Base URL

```
http://localhost:3000
```

### Health, Readiness & Docs

```bash
# Liveness check
curl http://localhost:3000/health

# Readiness check (verifies DynamoDB is reachable)
curl http://localhost:3000/ready

# Interactive OpenAPI / Swagger UI (open in browser)
http://localhost:3000/docs
```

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

# List all lifts
curl http://localhost:3000/api/skilifts?limit=10
```

### Query by Riders (GSI)

```bash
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

## Project Structure

```
src/
├── config/             # Validated environment config
├── db/                 # DynamoDB client factory
├── plugins/            # Fastify plugins
├── repositories/       # DynamoDB access layer
├── routes/             # API routes
├── schemas/            # Zod validation
├── services/           # Business logic
├── types/              # TypeScript types
├── utils/              # Error handler & pagination helpers
├── app.ts              # App builder for tests
├── server.ts           # Server setup
└── index.ts            # Entry point
```

## Development Commands

```bash
# Development server
npm run dev

# Build for production
npm run build

# Start production server
npm start

# Create DynamoDB table
npm run create-table

# Lint code
npm run lint

# Auto-fix linting issues
npm run lint:fix

# Format code
npm run format
```

## Troubleshooting

### Port Already in Use

```bash
# Change PORT in .env
PORT=3001
```

### DynamoDB Connection Error

```bash
# Verify DynamoDB is running
docker ps | grep dynamodb

# Check endpoint in .env
DYNAMODB_LOCAL_ENDPOINT=http://localhost:8000
```

### Table Already Exists

```bash
# Delete table first
aws dynamodb delete-table \
  --table-name SkiLifts \
  --endpoint-url http://localhost:8000

# Then recreate
npm run create-table
```

## Next Steps

1. Review [README.md](README.md) for architecture and detailed documentation
2. Read [TESTING.md](TESTING.md) to learn how unit and integration tests work
3. Explore the source code in `src/` following a request: `routes/` → `services/` → `repositories/`
4. Run `./scripts/test-api.sh` (with the server running) to verify all endpoints work

## Support

For issues or questions, refer to:

- [Fastify Documentation](https://fastify.dev/)
- [AWS SDK v3 Documentation](https://docs.aws.amazon.com/AWSJavaScriptSDK/v3/latest/)
- [Zod Documentation](https://zod.dev/)
