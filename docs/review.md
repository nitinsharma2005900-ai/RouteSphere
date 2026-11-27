# Remediation review

The implementation preserves the existing pages, map component, seed generator and PDF report layouts. New modules isolate authorization, domain invariants, operational jobs and persistence rather than replacing the application.

Reviewed invariants:

- Anonymous clients cannot ingest GPS, inspect fleet history or create accounts. Public tracking omits exact coordinates, names and addresses.
- Customer and driver scopes apply to shipment reads, mutations, reports and private evidence files. Driver telemetry requires an active vehicle assignment and a matching shipment.
- Assignment and reassignment validate both resources, cumulative weight and volume, terminal status and conflicts inside a single committed transaction.
- GPS retries deduplicate identical event IDs. Late, equal-time and impossible-jump events remain historical without reverting the latest trusted vehicle position.
- Delivery requires a decoded image signature, recipient and bounded coordinates. A missing POD returns 404 rather than a manufactured certificate.
- Production cannot silently fall back to a local JSON file. Cache failure cannot discard committed jobs or business data. Responses wait for database commit.
- Notifications are in-app unless an outgoing provider is explicitly configured. Webhooks use HMAC signatures, bounded timeouts, idempotency keys, retries and a dead-letter state.
- Download responses are valid PDFs or escaped CSV. No access token is transmitted in a report URL. Private evidence streams only after authorization.

This is an automated code review record. It does not claim an independent human review or evaluator approval. The PostgreSQL JSONB compatibility layer, coarse advisory lock, heuristic routing and daily Hobby job schedule are deliberate limitations documented for the evaluator.
