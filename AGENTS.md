# RegenAI project rules

These rules add project specifics to the owner's global rules, which stay authoritative and are referenced here by number. `CLAUDE.md` carries the same rules for Claude; change both together.

## Read at session start

1. Private `memory/MEMORY.md` and the checkpoint it names as current.
2. `PROJECT_PLAN.md`: the phases, acceptance rules and scope.
3. Private `TASKS.md` for task status.
4. Private `PROJECT-DOSSIER.md`: the summary at the top of sections 1–5; section 2 holds requirements and section 3 the architecture.
5. `docs/ARCHITECTURE.md` and `DESIGN.md` before changing structure or interface.

Documents orient; they do not prove current behaviour. Check source and tests, and treat dated evidence as historical until rerun (global rules 4, 25). Historical checkpoints contain historical permissions; obtain current evidence and apply current spending and external-action requirements.

## Phase order

The ten phases in `PROJECT_PLAN.md` are finished. New work follows the stages in `docs/ROADMAP.md`, one at a time and in order. Before a stage starts, list every owner-only action it needs and ask once (rule 26). Inside a stage, record a surprise blocker, keep working on the phase's other tasks and batch questions at the end. A phase closes only when each exit item is Verified or explicitly owner-Deferred (rule 15).

## Commands

Run from the repository root with Node 24 and npm 12 (`.nvmrc`). On this workstation use the Windows Node runtime.

| Purpose | Command |
|---|---|
| Clean install | `npm ci --ignore-scripts` |
| Tests | `npm test` |
| Types | `npm run typecheck` |
| Lint | `npm run lint` |
| Hydrogen build | `npm run build` |
| GraphQL contract | `npm run codegen` |
| Design preview | `npm run dev:frontend` |
| Functions | `cargo test --workspace` in `packages/app` |
| Assistant | `python -m pytest -q`, `python -m ruff check .`, `python -m mypy --no-incremental regenai_assistant`, `python -m bandit -r regenai_assistant -q` in `services/assistant` |

Run the checks that cover a change after every change (rule 15). A missing tool or skipped gate is reported, never counted as passed.

## Conventions

- One logical change per branch and pull request. Branch names `feat/`, `fix/`, `docs/`, `chore/`, `build/`; Conventional Commit messages. `main` is protected and needs one approving review.
- The root `package-lock.json` owns every workspace. No per-package lockfile, no forced audit fix, no blanket install-script approval.
- Add a dependency only for a stated need with no existing equivalent (rule 14).
- Keep the recorded stack and design. Propose a change of database, framework, pattern or visual style with reasons and record the decision in `docs/adr/` before implementing it (rule 25).
- Changeable values live in typed settings, `.env.example` files and maintained data files, not in business code (rule 12). Customer-facing copy and prompts stay in content files.
- Keep public APIs, webhook contracts and GraphQL documents compatible or versioned (rule 23).
- Write acceptance criteria before non-trivial code and get a fresh-context review before calling it done (rule 15). Escaped defects go in `DEFECT-LOG.md`.

## Protected areas

- `my-project-view/` and the linked Google Doc are locked until the owner explicitly asks for a document update (rule 6).
- `CREDENTIALS.md`, `PROJECT-DOSSIER.md`, `memory/`, `study/`, `TASKS.md`, `tests/manual/` and `.env*` files are private and Git-ignored. Verify the ignore rule before writing to a new private path. Never print secret values.
- Never delete or weaken manual scripts under `tests/manual/` (rule 13).
- Never disable, bypass or suppress the security hooks or pre-commit checks (rule 14).
- Live systems: no deployment over unexplained drift, no reuse of expired keys from old release trees, and post-release hash parity is required (rule 9). Use the release manifest named in the current checkpoint.
- Public ordering, real refunds, outbound email and paid model calls stay off unless the owner authorizes that exact action; any cost needs the rule 5 warning first.

## Where things are recorded

| Role | Owner |
|---|---|
| Requirements | Private dossier, section 2 |
| Architecture | Private dossier, section 3; public derivative `docs/ARCHITECTURE.md`; decisions in `docs/adr/` |
| Design | Token files named in `DESIGN.md` |
| Memory and checkpoints | Private `memory/` |
| Rules | This file and `CLAUDE.md` |
| Tracker | Private `TASKS.md` |
| Plan and phase gates | `PROJECT_PLAN.md` |
| Dated evidence | `docs/BUILD-STATUS.md` and `docs/EVIDENCE.md`, derived from the dossier |

Update the dossier first, then the derived public documents (rule 11). Update the tracker when a task starts, finishes or blocks, and memory at milestones and periodically during long work, so an interrupted session can be recovered.

## Current state

The ten phases in `PROJECT_PLAN.md` are finished; the next work is in `docs/ROADMAP.md`. Public ordering, live refunds and outgoing email are off, and uptime, capacity and legal compliance are not proven. Do not infer completion of new work from green unit tests or older release evidence. The detailed task contracts are kept privately in `memory/PROJECT_PLAN-full-20261222.md`.
