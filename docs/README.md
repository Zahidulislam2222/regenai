# RegenAI documentation

New here? Clients start with the [client guide](CLIENT-GUIDE.md), developers with the [architecture](ARCHITECTURE.md).

## Understand it

| Document | What it covers |
|---|---|
| [CLIENT-GUIDE.md](CLIENT-GUIDE.md) | What the system does for a store, what the client supplies, steps to open, responsibilities and costs |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Parts, data flows, trust boundaries, data stores, failure domains |
| [ASSISTANT.md](ASSISTANT.md) | Operating the support assistant: approvals, connections, installation, recovery |
| [ASSISTANT-SPEC.md](ASSISTANT-SPEC.md) | What the assistant must do and must never do |
| [adr/](adr/) | Why each larger technical choice was made |

## Status and direction

| Document | What it covers |
|---|---|
| [BUILD-STATUS.md](BUILD-STATUS.md) | Current state, before and after, and the history of milestones |
| [EVIDENCE.md](EVIDENCE.md) | Every claim with its source, check, result and limits |
| [ROADMAP.md](ROADMAP.md) | What comes next and what each step must prove |
| [CHANGELOG.md](CHANGELOG.md) | Notable changes, newest first |

## Run and grow it

| Document | What it covers |
|---|---|
| [SCALABILITY.md](SCALABILITY.md) | Path from 10k to 1M+ people active at the same time |
| [RELIABILITY.md](RELIABILITY.md) | 99.9% uptime target, error budget, monitoring, backup, incidents |
| [WORKLOAD-CONTRACT.md](WORKLOAD-CONTRACT.md) | How load tests are defined and limited |
| [RELEASE.md](RELEASE.md) | Release, rollback and recovery |
| [FRONTEND-DEPLOYMENT.md](FRONTEND-DEPLOYMENT.md) | Release history of the live site |
| [Hydrogen container](../deploy/hydrogen/README.md) · [Static storefront](../deploy/frontend/README.md) | Container setup for each storefront build |

## Security, privacy and law

| Document | What it covers |
|---|---|
| [SECURITY-MODEL.md](SECURITY-MODEL.md) | Threats, controls, open gaps |
| [PRIVACY.md](PRIVACY.md) | What data is processed, where, and for how long |
| [ASSISTANT-DATA-HANDLING.md](ASSISTANT-DATA-HANDLING.md) | What each AI and email provider does with data |
| [COMPLIANCE.md](COMPLIANCE.md) | US and EU law that can apply, and what is prepared |
| [PRODUCTION-APPLICABILITY.md](PRODUCTION-APPLICABILITY.md) | Decisions to take before launch, and who takes them |
| [ACCESSIBILITY.md](ACCESSIBILITY.md) | WCAG 2.2 AA target, tests and known limits |
| [../SECURITY.md](../SECURITY.md) | Reporting a vulnerability |

## Working on it

| Document | What it covers |
|---|---|
| [../CONTRIBUTING.md](../CONTRIBUTING.md) | Setup, branches, required checks |
| [../DESIGN.md](../DESIGN.md) | Colors, type, motion and where they are defined |
| [AI_GOVERNANCE.md](AI_GOVERNANCE.md) | How AI coding tools are used and controlled |
| [../DEFECT-LOG.md](../DEFECT-LOG.md) | Mistakes that slipped through and the check added for each |
| [../PROJECT_PLAN.md](../PROJECT_PLAN.md) | Phases, acceptance rules, scope and load-test limits |
| [FRONTEND-SPEC.md](FRONTEND-SPEC.md) · [FRONTEND-REVIEW.md](FRONTEND-REVIEW.md) | First design specification and review, September 2026 |

## Status words

**Live**: running on the public site and checked there · **Verified**: proven in staging or on a test store · **Built**: in the source with tests, not released · **Planned**: designed, not built · **Not measured**: no figure yet
