# RouteSphere

RouteSphere manages shipments, dispatch, warehouse staging, fleet status, GPS events, delivery evidence, maintenance and operational reporting. This repository preserves and corrects the existing Antigravity implementation; it is not a replacement scaffold.

- Application: https://routesphere.vercel.app
- Python processing service: https://routesphere-optimizer.vercel.app/health
- Repository: https://github.com/nitinsharma2005900-ai/RouteSphere (private)
- Assessment audit and verified evidence: [documentation PDF](RouteSphere_Project_Documentation.pdf), [assessment matrix](docs/assessment-results.json), [test evidence](artifacts/verification.json).

## Architecture

Next.js App Router provides five role workspaces. Its `/api/*` Pages API adapter runs the existing Express application on Vercel. Express owns authentication, shipments, fleet, drivers, assignment, GPS history, delivery proof, notifications, jobs and maintenance. A separate authenticated FastAPI deployment sequences routes and calculates estimated travel times. Python GPS endpoints delegate persistence to Express; they do not create a second authoritative event history.

PostgreSQL through `pg` is the production system of record. The incremental migration stores each entity in an indexed JSONB domain table with primary keys, shipment references, cargo and coordinate checks, and unique tracking/POD constraints. Route stop sequences are embedded in versioned route-plan documents. The old Prisma file is retained as an original design artifact, not an active migration or ORM. This compatibility layer preserves the existing collection-based handlers. Transactions buffer responses until commit; a PostgreSQL advisory lock serializes mutations across instances. This favors correctness for a small deployment over high write throughput.

Private Vercel Blob stores signatures and photos; an authenticated API streams them to authorized users. A database file adapter supports deployments without Blob and isolated local tests. Redis provides a disposable five-second KPI cache, with a database fallback. A PostgreSQL outbox owns retry and dead-letter state so cache loss cannot lose jobs. In-app notifications appear immediately. Vercel Hobby Cron processes up to 100 queued jobs daily; `npm run worker` provides continuous processing in Docker or another separately hosted process.

## Run the existing application

Use Node.js 22+, Python 3.13 and npm. Install dependencies:

```sh
npm ci
python -m pip install -r services/optimizer/requirements.txt
```

Copy `.env.example` to `.env`. Generate private `JWT_SECRET`, `SERVICE_TOKEN` and `SEED_PASSWORD` values. Seed only an empty database; the seed refuses to overwrite existing users. The seed creates synthetic records and five role accounts (`admin`, `dispatcher`, `driver`, `warehouse`, `customer` at `routesphere.io`) using your private seed password.

```sh
npm run db:migrate
npm run seed
npm run server
python -m uvicorn services.optimizer.main:app --host 127.0.0.1 --port 8010
npm run dev
```

Run the last three commands in separate terminals. Open http://localhost:3000. For PostgreSQL, set `DATABASE_URL` to a TLS connection string. Production refuses a missing database or weak signing secret. There is no public administrator registration, demo-password bypass, or query-string JWT authentication.

## Verification

```sh
npm run lint
npm run typecheck
npm test
python -m pytest tests/test_pdf_reports.py -v
python -m pytest services/optimizer -v
npm run test:postgres
npm audit --audit-level=high
npm run build
npx playwright install chromium
npm run test:browser:local
```

The PostgreSQL suite requires a database and permission to create a temporary schema. It verifies constraints, rollback, fresh-client persistence, concurrent updates and backup validation, then drops only its generated audit schema. The browser runner creates isolated local data and starts ports 5010, 8010 and 3015. Stop other services on those ports before using it. For a live verification run, set `LIVE_URL` and keep deployment credentials only in the ignored local access file required by the test harness.

Tests cover all roles, resource ownership, assignment races, aggregate capacity, GPS duplicates/late packets/anomalies, warehouse staging, signatures, photo uploads, valid PDF downloads, CSV escaping, notification retries and revocation. The PDF and evidence files distinguish checks that ran from unverified or externally blocked work. They do not claim exhaustive coverage of every possible interaction or device.

## APIs and data lifecycle

[OpenAPI](docs/openapi.yaml) inventories 53 primary HTTP operations. [Postman](docs/routesphere.postman_collection.json) uses empty credential variables. FastAPI exposes its own OpenAPI behind service authentication. Public shipment tracking is redacted. Customers see only their own shipments, drivers see assigned work, warehouse operators stage cargo, and dispatchers/admins manage assignments. Access JWTs expire after 15 minutes; HttpOnly refresh cookies rotate, and logout revokes the server-side session.

Lifecycle: `PENDING → WAREHOUSE_RECEIVED / READY_FOR_DISPATCH → LOADING → DISPATCHED → IN_TRANSIT → OUT_FOR_DELIVERY → DELIVERED`. Assignment can dispatch pending cargo. Delivery requires the assigned driver's signed POD. Cancellation releases unneeded resources. Repeated identical assignment requests return the existing assignment; conflicting assignments return 409. GPS event IDs deduplicate identical events, reject conflicting reuse, retain late events, and do not project impossible jumps or equal/older timestamps over the latest trusted position.

All seven PDF reports use stored data. Shipping labels contain real Code128/QR symbols. POD reports require actual stored evidence and include its SHA256 digest. CSV output quotes embedded delimiters and neutralizes spreadsheet formulas. Photo/signature uploads accept decoded PNG/JPEG images under 2 MB. Geocoding is an explicit coordinate-entry sandbox, notifications default to in-app, and labels are educational labels without carrier certification.

## Deployment and operations

The Next.js/Express project and separate FastAPI project are deployed on Vercel. Their private environment variables include `DATABASE_URL`, `JWT_SECRET`, `SERVICE_TOKEN`, `OPTIMIZER_SERVICE_URL`, `CORE_API_URL`, `BLOB_READ_WRITE_TOKEN`, `CRON_SECRET` and optional cache/webhook settings. Store credentials through Vercel, never in Git. A private resource was provisioned specifically for RouteSphere on Neon Free, plus private Blob storage. No paid plan was purchased.

Docker Compose defines API, frontend, Python, PostgreSQL, Redis and worker services with persistent volumes and health checks. Local Docker execution was unavailable on the audit machine; see the GitHub Actions container results for actual build evidence. GitHub Actions runs lint, types, audit, Node/Python/PostgreSQL/Redis/browser tests and the production build, then publishes images on successful main pushes. Both Vercel projects are connected to this repository for production deployments from main. The full Compose smoke test also verifies a committed shipment and session survive an API restart.

```sh
node scripts/backup.js backup backups/private-snapshot.json
node scripts/backup.js restore backups/private-snapshot.json
```

Create the backup directory first. Backups contain account and location data: keep them private and encrypted at rest. Restore requires an empty target database and verifies the snapshot digest. Restore drills must target a new database/schema, never the running application.

## Limitations

- Hosted Redis provisioning still requires the Vercel account's marketplace terms flow to complete. The application works with its PostgreSQL outbox and uncached KPI fallback; no hosted Redis success is claimed.
- Route planning uses nearest-neighbor plus 2-Opt, a fixed road-distance factor and configurable average speed. It is not OR-Tools, traffic-aware navigation, or a proof of global optimality. Infeasible time windows fail explicitly. GPS is simulated.
- Hobby Cron runs daily. Frequent external notification delivery requires the supplied continuous worker on a suitable host; no paid worker was purchased.
- Independent human review is not claimed. GitHub rejected private branch protection with HTTP 403 because it requires an account upgrade or public repository. No upgrade was purchased; the repository stays private.
- The existing seeded historical deliveries have no fabricated POD certificates; such downloads return 404 until genuine evidence exists.

See [incident analysis](docs/incident_rca.md) and the documentation PDF for the full assessment-by-assessment findings and current evidence.
