# RouteSphere incident simulations and observed defects

These are controlled synthetic cases and actual audit findings. They are not claims of customer incidents.

## Incorrect vehicle position

Trigger: a delayed GPS packet arrives after a newer position, an event ID is retried, or a tracker jumps an impossible distance.

Cause: the original public ingestion interface permitted unscoped events and did not reject conflicting payload reuse or preserve a trustworthy anomaly projection.

Resolution: authenticate the sender, require an active vehicle assignment, validate coordinates/speed/time/heading and shipment ownership, preserve event history, deduplicate identical IDs, reject conflicting reuse, and avoid applying older/equal-time or impossible-jump events. Database coordinate constraints and transaction boundaries back the application checks.

Evidence: API GPS duplicate, collision, foreign-vehicle and teleportation tests; Python tracking tests; actual live duplicated/older events with fresh fleet reads.

## Delayed tracking and stale dashboards

Trigger: telemetry commits while a dispatcher has an open map; an old packet arrives later.

Cause: UI views used hardcoded API hosts and one-time loading; map initialization could capture empty vehicle data.

Resolution: same-origin requests, a map-ready refresh, periodic fleet refresh, explicit simulation controls, and monotonic projection. Production does not claim a hardware feed or traffic prediction.

Evidence: live driver GPS broadcast and authenticated fleet reads; browser map markers and filters. Polling adds a documented refresh delay rather than claiming WebSocket delivery.

## Route service outage or invalid route

Trigger: FastAPI is unavailable, cargo exceeds capacity, a time window cannot be met, or input contains impossible/nonfinite values.

Cause: Express swallowed upstream failures and returned a fabricated nearest-neighbor result with an inflated baseline and an OR-Tools label.

Resolution: bounded timeouts, explicit 422/503 responses, authenticated service calls, real persisted route results, same-stop baseline comparisons, capacity handling and window validation. No false success fallback remains.

Evidence: Python HTTP and route tests; controlled upstream failure test; real live route and ETA responses and report downloads.

## Queue backlog and notification outage

Trigger: an external notification endpoint fails repeatedly or cache state is lost.

Cause: the original README claimed Redis/BullMQ retries without an implemented durable queue.

Resolution: PostgreSQL owns an outbox with attempts, next-attempt timestamps, exponential retry, five-attempt dead-letter state and administrator recovery. In-app notifications are committed immediately. A separately runnable worker processes continuously; Vercel Hobby Cron handles bounded daily batches. Redis is a disposable KPI cache, never the only copy of a job.

Evidence: actual automated failing-provider retries, dead-letter transition, manual retry and in-app recovery. Hosted cache status is reported honestly; no SMS/email/carrier delivery is claimed without configuration.

## Assignment conflict and cancellation defect

Trigger: two dispatchers assign the same shipment; a driver/vehicle is reused for conflicting work; cancellation is sent with no JSON body.

Cause: independent file writes and incomplete resource/capacity checks allowed inconsistent state. The cancellation handler later uncovered by regression tests dereferenced an absent request body.

Resolution: advisory-lock-protected PostgreSQL transactions, cumulative cargo validation, canonical resource IDs, safe reassignment, guarded transitions and optional body access. Cancelling undelivered work records history and releases unused resources.

Evidence: concurrent assignment, valid reassignment, capacity, driver lifecycle and cancellation regression tests; PostgreSQL concurrent-update and rollback tests.

## Production PDF and migration failures

Observed: Vercel functions failed to load PDFKit's ESM-only transitive dependencies; bundled migration lookup initially targeted a nonexistent path. Some report footers created extra pages.

Resolution: use a tested CommonJS-compatible PDFKit release, pin the compatible font runtime, trace the migration from a stable project path, and render fixed-position footers without page flow. Local runtime checks, automated PDF parsing and independent Code128/QR decoding verify the output. Earlier failed deployments remain visible in platform history.

## Browser CI fixture deletion

Observed: valid CI logins failed while production browser workflows worked.

Cause: the seeded browser database lived under `test-results`, which Playwright clears before a run.

Resolution: isolate browser data under ignored `artifacts/private`, place the API proxy before Next.js filesystem routes, close Redis clients after tests, and scroll the signature pad into view before drawing in browser automation. Checks were repaired rather than skipped.

Evidence: GitHub Actions history and final run artifacts. A failed historical run is not relabeled as successful.
