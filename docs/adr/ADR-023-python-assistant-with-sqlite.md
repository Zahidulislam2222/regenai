# ADR-023 — Support assistant is a separate Python service with SQLite

**Status:** Accepted (written 2026-12-11 to record a decision implemented 2026-10-08); review triggers confirmed by the owner 2026-12-12
**Supersedes:** —

## Context

On 2026-10-08 the owner asked for an always-on support assistant that matches the storefront, written in Python. It needs conversation memory, a rulebook, recommendations, owner approval before any refund or message, durable background work and a spend limit. It serves one client deployment. It must not change the storefront's hosting or reopen public ordering.

## Decision

Build an isolated package under `services/assistant`: FastAPI for the API and static pages, one worker for background jobs, and one SQLite database in WAL mode on a host volume. Payloads are encrypted with Fernet before storage; identifiers and timestamps stay as plain metadata. Jobs use leases with bounded attempts and quarantine. A reservation ledger holds uncertain model charges and enforces the budget. Approvals are bound to the exact ticket version, reply, recipient, amount and policy. The service is reached on a same-origin path through the existing reverse proxy and runs as a non-root, read-only container.

## Alternatives considered

- Adding the assistant inside the Hydrogen application: rejected; the owner asked for Python, and a separate service keeps a model or connector failure away from the storefront.
- A server database (for example PostgreSQL) with a queue service: not needed for one instance and one client, and it would add operations and possible cost. Recorded as the growth path, not the starting point.
- No durable store: rejected; approvals, audit and spend records must survive a restart.

## Consequences

- One writer process and one file: the service cannot be scaled by adding replicas, and it is not a shared multi-client system.
- Payload encryption is not disk encryption; the key must be recoverable separately from the database backup.
- The database shares the host's failure domain with the storefront. Backup is host-local today.
- Open work: a schema version marker with a tested upgrade path, scheduled consistent backups, an encrypted off-host copy, and a timed restore that re-applies deletions.

## Evidence

Automated tests cover isolation, budgets, leases, approvals and reconciliation. A host-local snapshot and restore drill passed on 2026-10-15. Real refunds and outbound messages remain disabled and unverified.

## Review triggers

Move to a server database and a shared queue when a second assistant instance, a second tenant, or measured write contention appears, or before the service holds real customer data that needs off-host recovery guarantees.
