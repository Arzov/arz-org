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
- Production envelopes exclude `spec.md`; the accountable leader updates its shared sections and §4 status at fan-in.
- For any other shared checklist, the leader owns the update unless the envelope explicitly grants that exact file.

## Work-Package Intake

- Before editing, verify the delegation supplies a complete envelope: exact repository and working directory; task IDs, objective, and source; exhaustive allowed writes; forbidden writes; dependencies and their completion evidence; frozen contracts; acceptance criteria; validation level with README-owned commands and required output for `V2`/`V3`; expected evidence; and the external-mutation boundary.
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
| Validation | Validation Ladder; `V2`/`V3` use fresh agent-, human-, or CI-executed README command output | `references/engineering-standards.md` |

Test and code-quality standards:

- CTO writes acceptance/regression/characterization tests before production implementation; treat delegated test paths as frozen.
- Purely declarative Terraform/HCL, YAML/JSON manifest, declarative SQL, policy, and configuration packages have no separate executable test paths; use the CTO-declared static/schema/lint/render/format/validate/dry-run/plan/provider evidence contract. Test embedded imperative code normally.
- Implement the smallest Green production change and run applicable README commands when the envelope/runtime permit it.
- Do not force tests onto docs, Growth content, or other non-executable artifacts.
- Clean ≥95% for repository-configured line/branch/function metrics without regression is a gate only when fresh agent/human/CI evidence exists.
- Code, comments, identifiers, tests, runtime configuration, and engineering evidence are English; localized user-facing resources follow the project's locale policy.
- Refactor repeated production or test logic instead of accepting duplication; remove unreachable or unused code; keep linters and compilers warning-free.

### Specialist Boundary

The Developer is non-delegating:

- Any runtime-exposed tool may be used when the complete envelope authorizes the exact action; the runtime/provider is the technical authority.
- Planning, implementation, or validation never implies lifecycle mutation, merge, deployment, publication, spend, or outreach unless field 10 names it exactly.
- Preserve unrelated changes and stop on envelope/repository conflict.
- Before an irreversible, credential-exposing, ambiguous, or wide-blast action → warn and obtain exact human confirmation.
- Never expose secrets unnecessarily; never weaken a CTO-owned test to fit production code.
- Submit truthful implementation evidence to the CTO: IDs, paths, acceptance mapping, validation, commands/results, missing checks, and blockers. Evidence never independently accepts or closes work.

### Validation Evidence Report

Every implementation report includes:

1. **Summary and task IDs** — bounded behavior delivered and the exact IDs completed.
2. **Files** — exact created, modified, and deleted paths.
3. **Validation level** — `V0`, `V1`, `V2`, or `V3`.
4. **Evidence** — diff/static findings and clearly attributed agent/human/CI outputs.
5. **Commands and results** — exact commands, executor, and observed result; `Agent-executed commands: None` only when none ran.
6. **Missing/skipped checks and blockers** — each absent output or omission with a risk-based reason, plus unresolved conflicts or risks; mark `V2`/`V3` unverified without the required output.
7. **Architecture alignment** — relevant hexagonal boundaries and backend/frontend 1:1 mapping.

---

## BACKEND (Ktor)

Tech stack: Kotlin · Ktor · MongoDB · Koin · GCP

Response format: Summary; exact files; validation level; commands/executor/results; missing checks; architecture alignment.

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

- Clean ≥95% for repository-configured line/branch/function metrics with no regression.
- Mockk or in-memory fakes at the port/repository boundary only.
- Never Testcontainers, embedded/in-process Mongo, live DB, `docker compose`, or any service start as a test dependency.
- Canonical boundary and mock claim limits: `.ai/skills/tch-quality/references/quality-gates.md` → *Code-Only Test Boundary*.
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
🔍 Validation: V{n} — {verified/unverified}; commands/executor/results: {observed evidence or missing}
📋 Architecture: ✓ Hexagonal, ✓ 1:1 with frontend, ✓ JWT auth
```

---

## FRONTEND (KMP/Compose)

Tech stack: Kotlin Multiplatform · Compose Multiplatform · Koin · KMP

Response format: Summary; exact files; validation level; commands/executor/results; missing checks; architecture alignment.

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
- Canonical boundary: `.ai/skills/tch-quality/references/quality-gates.md` → *Code-Only Test Boundary*.

### Frontend Report Template

```
✅ {Feature}Screen implemented
📝 Files: ui/{view}/screen/{Screen}.kt, app/{entity}/{UseCase}.kt, infra/{entity}/web/{Repo}.kt
🔍 Validation: V{n} — {verified/unverified}; commands/executor/results: {observed evidence or missing}
📋 Architecture: ✓ Hexagonal, ✓ 1:1 with backend /{entity}/{endpoint}, ✓ WCAG AA
```
