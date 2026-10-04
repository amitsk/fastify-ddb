# SkiLifts polyglot ports — design

Date: 2026-10-04 · Status: approved (all six sections)
Goal: behavior-compatible SkiLifts CRUD APIs in Python (FastAPI) and Go (Gin),
mirroring the TypeScript/Fastify `fastify-ddb` design, runnable against local DynamoDB.

## Decisions

- Parity model **A**: behavioral parity proven by tests. One fixture-vector set is
  duplicated per repo in the native test framework (no shared runner; §C below is the
  fallback if drift appears).
- Frameworks: **FastAPI** (Pydantic v2 mirrors Zod; native `/docs`) + **Gin**
  (most widely recognized Go demo framework).
- Layout: **separate local repos** — `python/fastify-ddb`, `go/fastify-ddb` —
  each with a self-contained language spec vendored at creation.
- Scope: **full parity** per repo (API + Dockerfile + compose + table script + tests +
  native-language CDK stack).
- Each repo's spec is self-contained; where any spec and the TS code disagree,
  the TS code wins and the spec must be amended.

## 1. Contract source of truth

The TS code is truth — not `datamodel/skilifts.json`, whose GSI projection
(`INCLUDE [Metadata]`) and `OpenLifts: NS` contradict the code, the table script,
and the CDK stack (projection `ALL`, `OpenLifts` List). Non-negotiables for both ports:
the 14-route table and registration order (static segments before `:lift/:metadata`);
the `{error:{message,code,statusCode,details?}}` envelope with all eight codes and 5xx
masking; every Zod rule verbatim (MM/DD/YY, H:MM, enums, limit default-20/max-100,
paired `lastEvaluated*`, non-empty update, min≤max riders); conditional writes
(409 create / 404 update-delete); opaque `nextToken`; `x-request-id` echo;
Routes → Service → Repository layering; identical env names/defaults;
table keys `Lift`/`Metadata`, GSI `SkiLiftsByRiders` with `ALL`.

## 2. Python mapping (FastAPI)

`app/config.py` (pydantic-settings) · `app/db/dynamodb.py` (boto3, dummy creds locally,
`GSI_NAME`, `get_table_name`) · `app/models/` · `app/schemas/` (Pydantic) ·
`app/repositories/` (Put/Get/Query/Scan/Update/Delete + `ping`) · `app/services/`
(domain rules only) · `app/routes/` (APIRouter) · `app/errors.py` · `app/pagination.py` ·
`app/main.py` (factory: CORS incl. wildcard-forces-no-credentials, GZip ≥1024, helmet-
equivalent headers, slowapi 100/min disabled in test, request-id, envelope handlers,
native `/docs`) · `scripts/create_table.py` · Dockerfile · compose with
`dynamodb-local` · pytest unit+integration mirroring TS · native Python CDK stack.
Python 3.13, Pydantic v2. Full detail: `python/fastify-ddb` spec §3–§15.

## 3. Go mapping (Gin)

`internal/config` · `internal/db` (aws-sdk-go-v2) · `internal/models` ·
`internal/schemas` (validator + same regexes) · `internal/repository` (behind a narrow
DynamoDB interface for fakes) · `internal/service` · `internal/handlers`
(incl. health/ready/root) · `internal/middleware` + central envelope writer
(`NoRoute`/`NoMethod` included) · `internal/server` (engine assembly, `/docs`) ·
`cmd/api/main.go` (graceful shutdown) · `scripts/createtable` · Dockerfile · compose ·
`go test` + httptest suites mirroring TS · native Go CDK stack (jsii sidecar at synth).
Go 1.24+. Full detail: `go/fastify-ddb` spec §3–§15.

## 4. Deliberate parity decisions

- `nextToken` is **canonical**: keys sorted alphabetically, compact JSON, UTF-8,
  base64url unpadded. Conformance compares **decoded equivalence**, not raw strings.
  Requires a small TS change (sort keys before encoding) — see prerequisites.
- Numbers cross DDB→JSON without format drift (Python `Decimal`→int when integral;
  Go `json.Number`/explicit types, never `2500.0`).
- Timestamps/`uptime` assert shape/recency only; request-ids assert echo, not value.
- Documented divergence, not chased: JS-style `limit` coercions (`0x10`→16) differ
  across `z.coerce`, `int()`, `Atoi`; decimal integers only.

## 5. Testing & acceptance

Per repo, duplicated natively: unit (schemas, service, errors, tokens incl. malformed,
env) + HTTP-level integration with mocked DDB asserting status codes, envelope codes,
and the shared fixture vectors; 80% thresholds; header assertions (§§9–11 of each spec).
Live-local: `compose up` → create-table → identical curl smoke set (modulo §4 carve-outs).
Cross-repo check is a human-run diff of the three suites against the fixture list.

## 6. Non-goals & CDK

No auth, no pagination redesign, no seed script, no TS changes beyond token
canonicalization, no shared runner. CDK stacks mirror `fargate-stack.ts`
resource-for-resource (table+GSI, VPC lookup, Fargate service, `/ready` ALB check,
scaling, alarms) in native Python/Go CDK.

## TS-repo prerequisites (before or alongside port implementation)

1. Canonicalize token encoding in `src/utils/pagination.ts` (sort keys) + test.
2. Resolve stale `datamodel/skilifts.json` (GSI projection, `OpenLifts` type): fix or
   annotate as superseded by code.

## Next step

`writing-plans` produces **two separate implementation plans** (Python, Go) —
one plan spanning two ecosystems is not reviewable.
