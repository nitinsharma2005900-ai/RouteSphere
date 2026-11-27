# RouteSphere delivery constraints

- Hosted Redis: Vercel still reports marketplace terms acceptance as pending. A free Render alternative requires confirmation of the connected workspace; no paid resource will be selected. The PostgreSQL outbox and uncached KPI fallback remain functional.
- Vercel Hobby jobs: notifications are immediately visible in-app. External notification retries run daily through Cron or continuously through the supplied worker on a separately configured host.
- Routing: the implemented nearest-neighbor/2-Opt heuristic uses estimated distances and speed, not live traffic or an optimality proof. GPS is simulated.
- Private repository governance: feature branches, PR history, CI and automated review are delivered. Independent human review is not claimed. GitHub rejected private main protection with HTTP 403 because the account requires an upgrade or public repository. The repository stays private and no upgrade was purchased.
- Docker: the audit workstation has no Docker installation. GitHub Actions is the execution environment for container builds and the full Compose restart-persistence smoke test; final run status is recorded in the evidence PDF.
- Existing seed deliveries without signed evidence correctly return 404 for POD. No certificate is fabricated for those historical rows.

See the assessment matrix, final CI links and documentation PDF for observed results rather than assumed completion.
