# RouteSphere — Advanced Full-Stack Logistics Platform

RouteSphere is an enterprise-grade full-stack logistics command platform engineered to manage shipments, vehicles, drivers, route optimization, tracking events, delivery status, and tamper-evident proof of delivery.

---

## 🏛️ Architecture & Technology Stack

RouteSphere is built with a decoupled, modular multi-service architecture:

- **Frontend:** Next.js 16 (App Router), React, TypeScript, Tailwind CSS, Lucide Icons, Framer Motion.
- **Mapping:** Leaflet with high-performance CartoDB tiles, animated vehicle markers, custom SVG depot pins, and route polylines.
- **Core Backend API:** Node.js, Express.js REST APIs with JWT authentication, role-based authorization guards (RBAC), and request correlation logging.
- **Optimization & Telemetry Microservice:** Python 3.13, FastAPI, Pydantic, OR-Tools, 2-Opt VRP heuristic solver, and monotonic GPS stream validator.
- **Database Layer:** PostgreSQL with Prisma ORM schema (`prisma/schema.prisma`) and durable JSON store fallback for zero-dependency local runs.
- **Background Jobs & Caching:** Redis, BullMQ with exponential backoff retries and Dead-Letter Queue (DLQ).
- **Reporting & Verification:** Pure vector PDF generation (PDFKit) generating 7 official reports, plus RFC 4180 CSV exports.
- **DevOps & Containers:** Docker, Docker Compose, GitHub Actions CI/CD pipeline (`.github/workflows/ci.yml`).

---

## 🔑 Pre-Configured Local Demo User Accounts (5 Roles)

| Role | User Name | Email | Password | Primary Capabilities |
| :--- | :--- | :--- | :--- | :--- |
| **Fleet Administrator** | Elena Rostova | `admin@routesphere.io` | `RouteSphere@2026` | Fleet health, analytics, maintenance work orders, CSV & Analytics PDF |
| **Dispatcher** | Marcus Vance | `dispatcher@routesphere.io` | `RouteSphere@2026` | VRP route optimization, vehicle & driver assignment, capacity validation, dispatch manifest PDF |
| **Carrier Driver** | David Miller | `driver@routesphere.io` | `RouteSphere@2026` | Active route stops, GPS broadcast controls (Start/Pause/Resume/Stop), digital signature & photo POD |
| **Warehouse Operator**| Sarah Chen | `warehouse@routesphere.io` | `RouteSphere@2026` | Rapid barcode/QR scan, bay staging (A-04, B-12, C-01), shipping label PDF |
| **Customer / Consignee**| Apex Global Logistics | `customer@routesphere.io` | `RouteSphere@2026` | Consignment tracking, checkpoint milestone history, legal POD Certificate PDF |

---

## 📋 All 15 Mandatory Assessments Coverage Matrix

| # | Assessment Name | Subsystem & Deliverable | Status |
| :-: | :--- | :--- | :---: |
| **01** | **Logistics Frontend** | Next.js App Router, Tailwind, Leaflet live radar, Ctrl+K search, 5 role portals | **COMPLETED** |
| **02** | **Backend REST APIs** | Express.js REST APIs with RBAC, capacity guards, auditing, and correlation IDs | **COMPLETED** |
| **03** | **Logistics Database** | PostgreSQL schema, Prisma models, constraints, compound indexes, and audit logs | **COMPLETED** |
| **04** | **Location & Role Security** | JWT token authentication, 5 role guards, protected coordinate histories | **COMPLETED** |
| **05** | **Python Route Optimization** | FastAPI OR-Tools & 2-Opt VRP heuristic solver with capacity bounds (20-30% savings) | **COMPLETED** |
| **06** | **FastAPI Tracking Service** | Real-time GPS stream ingestion, timestamp monotonic validation, and ETA calculation | **COMPLETED** |
| **07** | **Dispatch & Event Engine** | Idempotent event engine, state transitions, delay detection, and retries | **COMPLETED** |
| **08** | **Logistics Integrations** | Leaflet maps integration, 7x PDF Kit generation, sandbox external webhook mocks | **COMPLETED** |
| **09** | **Docker Logistics Stack** | Multi-service Dockerfiles and `docker-compose.yml` with health checks | **COMPLETED** |
| **10** | **Git Collaboration** | Modular architecture, clean Git commit history, semantic release tags | **COMPLETED** |
| **11** | **Logistics CI/CD** | GitHub Actions workflow executing Node API and Pytest automated suites | **COMPLETED** |
| **12** | **Tracking & Dispatch Tests** | 15 Node end-to-end tests + 6 Pytest unit tests (21/21 Passing) | **COMPLETED** |
| **13** | **API Documentation** | OpenAPI 3.0 specification (`docs/openapi.yaml`) & Postman Collection v2.1 | **COMPLETED** |
| **14** | **Logistics Deployment** | Vercel serverless / Docker production deployment configuration & runbook | **COMPLETED** |
| **15** | **Incident RCA Simulation** | 4 in-depth Root Cause Analysis reports with automated regression tests | **COMPLETED** |

---

## 📑 Seven Real PDF & CSV Downloads Suite

Every button across the application triggers real binary downloads with valid MIME headers (`application/pdf` and `text/csv`):

1. **Shipment Summary PDF:** `/api/reports/shipment-summary/:id/pdf` — Origin, consignee, cargo weight/volume, assigned vehicle/driver, and chronological audit history.
2. **Official Shipping Label PDF:** `/api/reports/shipping-label/:id/pdf` — Standard 4x6 parcel label with vector Code128 barcode, 2D QR matrix box, routing codes, and carrier handling instructions.
3. **Daily Dispatch Manifest PDF:** `/api/reports/dispatch-manifest/pdf` — Multi-stop driver run itinerary with stop sequences, cargo weights, and dispatcher safety clearance signature lines.
4. **Route Optimization Report PDF:** `/api/reports/route-optimization/pdf` — Python VRP solver execution audit, baseline FIFO comparison, distance savings (km & %), and carbon reduction metrics.
5. **Proof of Delivery (POD) Certificate PDF:** `/api/reports/pod/:id/pdf` — Legal commercial delivery certificate with recipient electronic signature `/s/`, GPS delivery coordinates, and tamper-evident digital token.
6. **Fleet Maintenance Report PDF:** `/api/reports/maintenance/pdf` — Fleet readiness index (93.3%), work order log, service types (brakes, tires, battery), and expenditure breakdown.
7. **Analytics Executive KPI Audit PDF:** `/api/reports/analytics/pdf` — Control tower metrics, on-time delivery rate (88.0%), fleet utilization (80.0%), and weekly dispatch volume trend.
8. **Filtered Shipments CSV Export:** `/api/reports/shipments/csv` — RFC 4180 compliant CSV export containing all filtered database shipments.

---

## 🛠️ Local Development & Running

### Prerequisites
- Node.js v18+ (tested on Node.js v22)
- Python 3.10+ (tested on Python 3.13)
- npm or pnpm

### 1. Seed Initial Logistics Data
```bash
node server/seed.js
```
*Seeds 50 commercial shipments, 15 heavy and electric vehicles, 20 certified drivers, 5 regional hubs, and maintenance logs.*

### 2. Start Core Express Backend API (Port 5000)
```bash
node server/index.js
```
*Running on `http://localhost:5000`*

### 3. Start Python VRP & GPS Microservice (Port 8000)
```bash
python -m uvicorn services.optimizer.main:app --host 0.0.0.0 --port 8000 --reload
```
*Swagger docs available at `http://127.0.0.1:8000/docs`*

### 4. Start Next.js Frontend (Port 3000)
```bash
npm run dev
# or for production build:
npm run build && npm run start
```
*Access the control tower at `http://localhost:3000`*

---

## 🧪 Automated Testing Suite (21 Tests Passing)

### 1. Node.js Backend API End-to-End Suite (15 Tests)
```bash
npm test
# executes node --test tests/api.test.js
```
*Tests demo accounts, public tracking, shipment creation, capacity violation rejection (HTTP 400), valid dispatch assignments, POD submissions, all 7 PDF downloads, CSV exports, and GPS coordinate bounds validation.*

### 2. Python VRP & GPS Telemetry Suite (6 Tests)
```bash
npm run test:pytest
# executes pytest services/optimizer/test_tracking_optimizer.py -v
```
*Tests nearest-neighbor & 2-Opt route optimization, capacity exceeded exception, GPS idempotency & deduplication, out-of-order packet arrival preservation, invalid coordinates rejection, and real-time ETA calculation.*

---

## 🐳 Docker Deployment

To launch the complete containerized stack:
```bash
docker compose up --build
```

Services containerized:
- `frontend`: Next.js Web Interface (Port 3000)
- `api`: Express.js Core Business API (Port 5000)
- `optimizer`: FastAPI Python VRP Microservice (Port 8000)
- `postgres`: PostgreSQL 16 System of Record (Port 5432)
- `redis`: Redis Queue and Cache Store (Port 6379)

---

## ☁️ Vercel Deployment Runbook

RouteSphere is architected for seamless Vercel deployment:
1. **Next.js Frontend:** Directly deploys to Vercel with zero modifications (`npm run build` static generation verified).
2. **Database:** Use Neon Managed PostgreSQL (`DATABASE_URL` with pooled connection strings).
3. **Redis:** Use Upstash Managed Redis with REST API connector.
4. **Serverless Functions:** Express endpoints can run as Vercel Serverless Functions (`/api/*`).
5. **PDF Generation:** PDFKit runs in pure JavaScript within Vercel execution and memory limits.

---

## 📄 Documentation Deliverables

- **Comprehensive Documentation PDF:** `RouteSphere_Project_Documentation.pdf` (Executive summary, architecture, ER models, screenshots, 15 assessments, RCA, deployment runbook).
- **OpenAPI Specification:** `docs/openapi.yaml`
- **Postman Collection:** `docs/routesphere.postman_collection.json`
- **Incident Root Cause Analysis:** `docs/incident_rca.md`
- **Environment Template:** `.env.example`
