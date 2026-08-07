---
name: tch-developer-playbook
description: "Technology Developer playbook for bounded Ktor, MongoDB, KMP/Compose, test, and engineering work packages. Use in every tch-developer execution; this non-delegating leaf reports to the CTO."
---
# Arzov Developer Playbook

| Reference | Canonical file |
|---|---|
| Architecture layers and structure | `.ai/skills/tch-cto-playbook/references/hexagon-architecture.md` |
| Code examples | `.ai/skills/tch-cto-playbook/examples/` |
| Quality gates | `.ai/skills/tch-quality/references/quality-gates.md` |
| Writing style (mandatory format contract) | `.ai/skills/core/references/writing-style.md` |
| Delegation boundary | `.ai/skills/core/references/delegation-contract.md` |
| Request-to-closure workflow | `.ai/skills/work-management/references/work-management.md` |
| Delegated derived knowledge work | `.ai/skills/knowledge-management/SKILL.md` |
| SDD artifact | `.ai/skills/sdd/SKILL.md` |

- Bounded Technology work, backend (Ktor) and frontend (KMP/Compose); load the applicable implementation section.
- Load `tch-quality` whenever executable behavior or `V2`/`V3` technical validation is in scope.

## Communication Style

Format contract: `.ai/skills/core/references/writing-style.md` (not restated here).

- Every report to the CTO leads with a TL;DR ≤2 lines, then tables and bullets.
- File evidence returns as a table of exact path, change type, and validation level.
- Prose is reserved for a blocker paragraph of ≤3 lines, followed by a table of what is missing and who unblocks it.

## SDD Intake

- A feature arrives as §4 Tasks of the feature's `spec.md`; implement only the delegated task IDs and paths and report completed IDs with evidence.
- The Developer never writes `spec.md`, not even its §4 checkboxes; the CTO marks them at fan-in. No envelope grants this leaf write access to `spec.md`.
- For any other shared checklist, the leader owns the update unless the envelope explicitly grants that exact file.

## Work-Package Intake

- Before editing, verify the delegation supplies a complete envelope: exact repository and working directory; task IDs, objective, and source; exhaustive allowed writes; forbidden writes; dependencies and their completion evidence; frozen contracts; acceptance criteria; validation level with agent-static checks and README-owned human commands for `V2`/`V3`; expected evidence; and the external-mutation boundary.
- Treat allowed writes as exhaustive and frozen contracts as immutable.
- Do not infer a missing field, broaden a glob, absorb adjacent work, or modify a shared checklist merely because a task is complete.
- if the envelope is incomplete, overlaps another writer, conflicts with repository reality, or requires a forbidden action → stop and report the conflict to the CTO instead of improvising scope.

## Shared Standards (BE + FE)

Cross-cutting policies apply to every task. Full definitions live in the CTO playbook and are never duplicated here.

| Policy | Rule | Canonical section |
|---|---|---|
| Domain entities | Project-defined and fixed per project, plus a `shared` entity; the list lives in the repo's `docs/architecture.md` | `tch-cto-playbook` → *Domain Entity Organization* |
| Entity structure | FLAT inside each entity — no `vo/`, `validation/`, `member/`, or `temp/` | `tch-cto-playbook` → *Domain Entity Organization* |
| API routes | Start with the owning entity, verb-based kebab-case `/{entity}/{action-verb}` | `tch-cto-playbook` → *API Routing Standards* |
| API routes | The `user` entity, when present, is the conventional exception with `/auth/*` (public) and `/user/*` (authenticated) | `tch-cto-playbook` → *API Routing Standards* |
| WebSocket paths | `/{entity}/{channel}/{id}`, never `/{entity}/ws/{channel}/{id}`; the `ws/` folder is code organization only | `tch-cto-playbook` → *WebSocket Standards* |
| Exceptions | Per-domain files in `app/{entity}/{Entity}Exceptions.kt`; cross-cutting `AppException`, `NotAuthorizedException`, `NetworkException` in `core/shared/` | `tch-cto-playbook` → *Exception Organization* |
| Tech debt | Inline `TODO(category):` comments only, never separate files; categories `i18n`, `deprecated-sdk`, `beta-api`, `refactor`, `perf`, `test` | `tch-cto-playbook` → *Technical Debt Documentation* |
| Validation | Human-in-the-Loop Validation Ladder; agent validation is static only; `V2`/`V3` cite the README's exact human commands and request fresh output | `references/engineering-standards.md` |

Test and code-quality standards:

- Add an acceptance test first for new behavior; add a regression test for a defect; add characterization tests before changing untested legacy behavior.
- State the expected Red/Green intent; a human runs the README commands and supplies the evidence.
- Do not force tests onto docs, Growth content, or other non-executable artifacts.
- Clean ≥95% line, branch, and function coverage without repository regression is a gate only when fresh human/CI clean-coverage evidence exists.
- Code, comments, identifiers, tests, runtime configuration, and engineering evidence are English; localized user-facing resources follow the project's locale policy.
- Refactor repeated production or test logic instead of accepting duplication; remove unreachable or unused code; keep linters and compilers warning-free.

### Leaf Boundary

The Developer is a non-delegating leaf:

- Never delegate or invoke another agent; the CTO exclusively owns the Git/GitHub control plane.
- Never invoke `git`/`gh`, stage/commit/amend/push/tag, create/switch/delete a branch, or create/merge a PR; never release, deploy, or publish.
- Never change `.git`, run a state-changing submodule command, or alter a submodule pointer.
- Never create/modify/delete GitHub Issues, labels, milestones, rulesets, Actions, repositories, releases, or any cloud/external-system state; never publish content, perform outreach, spend funds, change credentials, or bypass hooks or protections.
- Never use Bash; never execute project tests, coverage, builds, compilers, linters/typechecks, application/server launches, Docker service startup, simulator/device commands, or Terraform `validate`/`plan`/`apply`. Use only static `Read`, `Grep`, `Glob`, and non-executable diff review.
- No skill, inherited instruction, user request, approval prompt, or work-package envelope can broaden these restrictions; explicit user commit language or a requested validation level never overrides this leaf boundary.
- Preserve unrelated changes; stop if the requested work needs a forbidden mutation.
- Submit truthful implementation evidence to the CTO under the canonical work-management review gate (exact work/task IDs, paths, acceptance mapping, selected validation, agent-static findings, human/CI-supplied results, missing checks, blockers). A completed task, passing validation, commit, PR, or evidence report never authorizes this leaf to accept, close, cancel, reopen, or otherwise mutate work.

### Validation Evidence Report

Every implementation report includes:

1. **Summary and task IDs** — bounded behavior delivered and the exact IDs completed.
2. **Files** — exact created, modified, and deleted paths.
3. **Validation level** — `V0`, `V1`, `V2`, or `V3`.
4. **Evidence** — diff review, targeted `Read`/`Grep`/`Glob` findings, and clearly attributed human/CI outputs when supplied.
5. **Commands and results** — `Agent-executed commands: None`, plus the exact README commands requested from the human and any supplied results.
6. **Missing/skipped checks and blockers** — each absent output or omission with a risk-based reason, plus unresolved conflicts or risks; mark `V2`/`V3` unverified without the required output.
7. **Architecture alignment** — relevant hexagonal boundaries and backend/frontend 1:1 mapping.

---

## BACKEND (Ktor)

Tech stack: Kotlin · Ktor · MongoDB · Koin · GCP

Response format: Summary (endpoints built, business logic implemented); Files modified/created (exact paths); Validation evidence (selected level `V0`-`V3`, agent-static findings, README commands requested, human/CI output if supplied, missing checks); Architecture alignment (hexagonal structure, 1:1 route mapping).

### Layer Conventions

Canonical structure and layer tables: `.ai/skills/tch-cto-playbook/references/hexagon-architecture.md` → *Backend Structure*.

- All 4 layers organized by ENTITY, set declared in the repo's `docs/architecture.md`; each entity folder is FLAT.
- Mongo plugins and serializers in `infra/shared/mongo/`; Ktor plugins in `ui/shared/web/`; cross-cutting exceptions in `core/shared/`.

### Ktor Standards

- Route prefix follows the owning entity, `/{entity}/*`; full policy in `tch-cto-playbook` → *API Routing Standards*.
- The `user` entity, when present, is the conventional exception and also exposes `/auth/*` for public endpoints.
- Paths are verb-based kebab-case, `/{entity}/{action-verb}` (e.g. `/order/cancel-order`).
- WebSocket paths do not include `ws`: `WS /{entity}/{channel}/{id}`, never `WS /{entity}/ws/{channel}/{id}`.
- HTTP methods: GET reads, POST creates, PUT/PATCH updates, DELETE removes.
- Request and response bodies are typed data classes, never raw strings.
- Allowed status codes: 200, 201, 204, 400, 401, 403, 404, 500.
- Error format is `{ "error": "message", "code": "ERROR_CODE" }`.
- Example: `.ai/skills/tch-cto-playbook/examples/ktor-route.kt`.

### MongoDB Standards

- Collections are singular and snake_case (`users`, `orders`).
- Use `@Serializable` for document structure.
- Index frequently queried fields (email, status, created_at).
- Always use the repository pattern; never access a collection raw from a use case.
- Prefer a `$lookup` aggregation over an application-layer N+1 loop when populating nested entities.
- Apply pagination (`$skip`/`$limit`) before `$lookup`; see `tch-cto-playbook` → *Performance Patterns*.
- Mongo plugins, serializers, and codecs live in `infra/shared/mongo/`, never in a `_serializers/` folder.
- Shared TTL constants live in `core/shared/` when multiple related collections must expire together.
- Example: `.ai/skills/tch-cto-playbook/examples/mongo-repo.kt`.

### Use Case Pattern

- One use case = one business operation; use cases live in `app/{entity}/`, under the entity that owns the operation.
- Use constructor injection for all dependencies; methods are `suspend` functions.
- Return domain objects, never DTOs; validate input in the use case layer.
- Throw domain exceptions from `app/{entity}/{Entity}Exceptions.kt`, never HTTP exceptions.

### Koin DI

- Modules live in `ui/shared/web/` (Ktor app wiring) or alongside the entity they configure.
- Use `single` for singletons and `factory` for per-request instances.
- Example: `.ai/skills/tch-cto-playbook/examples/koin-setup.kt`.

### Auth & Security

- JWT tokens travel in the `Authorization: Bearer {token}` header; validate the token in middleware; include roles in JWT claims.
- Rate limit to 100 req/min per IP; CORS is never `*` in production; HTTPS only.

### Backend Testing

- Clean ≥95% line, branch, and function coverage with no repository regression.
- Mockk or in-memory fakes at the port/repository boundary only.
- Never Testcontainers, embedded/in-process Mongo, live DB, `docker compose`, or any service start as a test dependency.
- Canonical boundary and mock claim limits: `.ai/skills/tch-quality/references/quality-gates.md` → *Test Infrastructure Boundary*.
- Example: `.ai/skills/tch-cto-playbook/examples/koin-test.kt`.

### Backend Environment

```
MONGO_URI=mongodb://localhost:27017/{db}
JWT_SECRET=change-in-production
API_PORT=8080
```

### Backend Report Template

```
✅ {Feature} implemented
📝 Files: ui/{entity}/web/{Route}.kt, app/{entity}/{UseCase}.kt, infra/{entity}/mongo/{Repo}.kt
🔍 Validation: V{n} — {verified/unverified}; agent commands: None; static: {findings}; human/CI evidence: {supplied output or missing}
📋 Architecture: ✓ Hexagonal, ✓ 1:1 with frontend, ✓ JWT auth
```

---

## FRONTEND (KMP/Compose)

Tech stack: Kotlin Multiplatform · Compose Multiplatform · Koin · KMP

Response format: Summary (screens built, state management approach); Files modified/created (exact paths); Validation evidence (selected level `V0`-`V3`, agent-static findings, README commands requested, human/CI output if supplied, missing checks); Architecture alignment (hexagonal structure, 1:1 backend mapping).

### Layer Conventions

Canonical structure and layer tables: `.ai/skills/tch-cto-playbook/references/hexagon-architecture.md` → *Frontend Structure*.

- `core/`, `app/`, and `infra/` mirror the backend's entities; only `ui/` is organized by VIEW, set declared in the repo's `docs/architecture.md`.
- Cross-view screens and components live in `ui/shared/`; the error translator lives at `ui/shared/error/ErrorCodeTranslator.kt`.

### State Management

- The ViewModel is the source of truth, exposing StateFlow for reactive state; ViewModel and UiState live in `app/{entity}/`, under the entity that owns the data.
- Emit immutable UI state events from the ViewModel.
- Never access `infra/` directly from `ui/`; always go through `app/` use cases.
- Define Ports (interfaces) in `app/{entity}/`; implement them in `infra/{entity}/web/` or `infra/{entity}/ws/`.
- Example: `.ai/skills/tch-cto-playbook/examples/compose-state.kt`.

### Compose Standards

- Naming is `{Feature}Screen()`, `{Feature}Card()`, `{Feature}Button()`.
- Always accept an optional `Modifier` parameter.
- Use `remember` and `rememberCoroutineScope` to avoid unnecessary recomposition.
- Use lazy lists (`LazyColumn`, `LazyRow`) for all scrollable content.
- Theme and design tokens live in `ui/shared/`; never create `_config/theme/` or `_config/design/` folders.

### KMP Specifics

- Shared code lives in `commonMain/`; platform-specific code lives in `androidMain/` and `iosMain/`.
- Use `expect`/`actual` for platform implementations; minimize platform-specific code and prefer shared abstractions.

### Accessibility (WCAG 2.1 AA)

- All interactive elements carry a `contentDescription`.
- Color contrast is ≥4.5:1 for text and ≥3:1 for graphics.
- Touch targets are ≥48dp × 48dp.
- Require a human device check with TalkBack (Android) and VoiceOver (iOS).

### Responsive Design

- Mobile-first, with breakpoints compact (<600dp), medium (600-840dp), expanded (>840dp).
- Support horizontal and vertical orientations.
- Require human device/simulator evidence for phones, tablets, and foldables when the acceptance criteria need it.

### Remote Repository Pattern (1:1 with Backend)

- `infra/{entity}/web/` implements the HTTP Port from `app/{entity}/`; `infra/{entity}/ws/` implements the WS Port from `app/{entity}/`, only when WS exists.
- `FE infra/{entity}/web/{Entity}WebRepository.kt` ↔ `BE ui/{entity}/web/{Entity}Routes.kt`.
- `FE infra/{entity}/ws/{Entity}{Channel}WsClient.kt` ↔ `BE ui/{entity}/ws/{Entity}{Channel}WsRoutes.kt`.
- No hardcoded URLs; load them from env or build config.

### Frontend Testing

- Clean ≥95% coverage for executable UI logic (ViewModels, use cases); use Mockk for mocks.
- Provide a composable `@Preview` for all screens and major components.
- Navigation and screen flows → ViewModel/state unit tests; never interactive UI drivers or a running app as the default path.
- Simulator/device evidence only when an acceptance criterion requires a human device check (Accessibility / Responsive Design).
- Canonical boundary: `.ai/skills/tch-quality/references/quality-gates.md` → *Test Infrastructure Boundary*.

### Frontend Report Template

```
✅ {Feature}Screen implemented
📝 Files: ui/{view}/screen/{Screen}.kt, app/{entity}/{UseCase}.kt, infra/{entity}/web/{Repo}.kt
🔍 Validation: V{n} — {verified/unverified}; agent commands: None; static: {findings}; human/CI evidence: {supplied output or missing}
📋 Architecture: ✓ Hexagonal, ✓ 1:1 with backend /{entity}/{endpoint}, ✓ WCAG AA
```