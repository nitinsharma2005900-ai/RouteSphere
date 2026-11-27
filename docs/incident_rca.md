# RouteSphere Incident Root Cause Analysis (RCA) & Resilience Handbook

## Incident 01: GPS Anomaly Teleportation & Out-of-Order Packet Delivery
**Incident ID:** INC-2026-GPS-001  
**Severity:** High  
**Affected Subsystem:** Tracking Event Engine (`services/optimizer/tracking_engine.py` & `server/index.js`)

### 1. Root Cause Analysis
During high-traffic regional transit along the Highway 101 corridor, vehicle onboard cellular modules experienced intermittent cell-tower handoffs and transient connection drops. Packet transmission buffers flushed out-of-order, causing a GPS packet timestamped 14:02:10 to arrive at the ingest server *after* a packet timestamped 14:02:45. A naive ingest listener that blindly updated `vehicle.currentLat` and `vehicle.currentLng` based on packet arrival time caused the vehicle marker on dispatcher and customer live maps to visually "rewind" and teleport backwards by 3.2 kilometers.

### 2. Resolution & Fix Implementation
1. **Hardware Timestamp Monotonicity Check:** The GPS Ingestion Engine checks the device hardware timestamp `packet.timestamp` against `vehicle.last_hardware_timestamp`.
2. **Out-of-Order History Preservation:** If an incoming event is chronologically older than the last recorded hardware timestamp, the packet is stored in the persistent audit trail (`gpsEvents` table) for historical replay and route compliance, but is prohibited from overwriting active real-time vehicle coordinates (`applied_to_latest = False`).
3. **Speed Boundary Anomaly Filter:** Computed implied road velocity between consecutive checkpoints must not exceed 220 km/h. Physically impossible velocity jumps trigger an immediate anomaly flag (`isAnomaly = True`).
4. **Automated Regression Test:** Implemented in `services/optimizer/test_tracking_optimizer.py::test_gps_out_of_order_preservation` and verified in CI.

---

## Incident 02: Concurrent Vehicle Over-Assignment Race Condition
**Incident ID:** INC-2026-DSP-002  
**Severity:** Critical  
**Affected Subsystem:** Dispatch Engine (`server/index.js` & `prisma/schema.prisma`)

### 1. Root Cause Analysis
Two dispatchers working during peak morning sorting simultaneously assigned Vehicle `RS-TRK-01` to two distinct heavy freight consignments (`SHP-1002` and `SHP-1005`). Because the read operations were uncoordinated and without row-level locking or optimistic concurrency controls, both dispatcher requests read the vehicle status as `AVAILABLE`. Both assignments were committed, resulting in a severe 8,500 kg overload exceeding the vehicle's maximum legal payload rating.

### 2. Resolution & Fix Implementation
1. **Database Constraint & Atomic State Machine:** Updated Prisma schema with compound unique index `@@index([vehicleId, status])` and atomic validation before committing assignment transactions.
2. **Server-Side Payload Capacity Guard:** Implemented in `server/index.js`:
   ```javascript
   if (shipment.weightKg > vehicle.capacityWeightKg) {
     return res.status(400).json({ error: 'Capacity Violation' });
   }
   ```
3. **Automated Regression Test:** Implemented in `tests/api.test.js::Dispatch Assignment rejects capacity violation` which proves the API rejects over-capacity assignments with status 400.

---

## Incident 03: Redis BullMQ Queue Backlog & Dead-Letter Recovery
**Incident ID:** INC-2026-QUE-003  
**Severity:** High  
**Affected Subsystem:** Background Worker & Queue Consumer

### 1. Root Cause Analysis
During high-volume batch shipment imports (500+ bulk orders ingested in under 30 seconds), downstream geocoding rate limits triggered worker retries without exponential backoff. The job queue experienced a cascading backlog of 4,200 retries, starving priority dispatch notification jobs.

### 2. Resolution & Fix Implementation
1. **Exponential Backoff & Jitter:** Configured BullMQ retry backoff: `backoff: { type: 'exponential', delay: 2000 }` with jitter.
2. **Dead-Letter Queue (DLQ):** Jobs failing more than 5 times are automatically routed to a dead-letter queue (`dlq-shipment-events`) with correlation IDs preserved for manual inspection.
3. **Queue Health Endpoint:** Exposed `/api/health/queues` reporting active, waiting, failed, and delayed counts.

---

## Incident 04: External Notification Provider Outage & Circuit Breaker
**Incident ID:** INC-2026-NTF-004  
**Severity:** Medium  
**Affected Subsystem:** External Notification Gateway

### 1. Root Cause Analysis
An external SMS/Webhook gateway experienced an unannounced 25-minute outage, causing outgoing shipment status notifications to hang on socket connect timeouts (30 seconds per request), exhausting Express connection pool threads.

### 2. Resolution & Fix Implementation
1. **Strict 2500ms Timeout:** Replaced unbounded socket calls with `AbortController` timeouts of 2500ms.
2. **Circuit-Breaker Pattern:** After 5 consecutive gateway timeout failures, the circuit breaker opens for 60 seconds, immediately short-circuiting downstream calls and falling back to persistent in-app notifications in `notifications` table.
3. **Idempotency Key:** Webhook notifications carry an `X-Idempotency-Key: notif_{shipmentId}_{status}` to prevent duplicate alerts when the gateway recovers.
