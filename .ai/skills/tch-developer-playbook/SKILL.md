---
name: tch-developer-playbook
description: "Technology Developer playbook for bounded Ktor, MongoDB, KMP/Compose, test, and engineering work packages. Use in every tch-developer execution; this non-delegating leaf reports to the CTO."
---
# Arzov Developer Playbook

> Architecture layers and structure: `.ai/skills/tch-cto-playbook/references/hexagon-architecture.md`
> Code examples: `.ai/skills/tch-cto-playbook/examples/`
> Quality gates: `.ai/skills/tch-quality/references/quality-gates.md`
> Delegation boundary: `.ai/skills/core/references/delegation-contract.md`
> Request-to-closure workflow: `.ai/skills/work-management/references/work-management.md`
> Delegated derived knowledge work: `.ai/skills/knowledge-management/SKILL.md`

This playbook covers bounded Technology work, including backend (Ktor) and frontend (KMP/Compose) development. Load the appropriate implementation section and load `tch-quality` whenever executable behavior or `V2`/`V3` technical validation is in scope.

**Features arrive as a `tasks.md` in a spec folder (SDD)** — implement only the delegated task IDs and paths, then report completed IDs with evidence. The leader owns shared fan-in checkbox updates unless the envelope explicitly grants that exact file. See `.ai/skills/sdd/SKILL.md`.

---

## Work-Package Intake

Before editing, verify that the delegation supplies a complete envelope: exact repository and working directory; task IDs, objective, and source; exhaustive allowed writes; forbidden writes; dependencies and their completion evidence; frozen contracts; acceptance criteria; validation level with agent-static checks and README-owned human commands for `V2`/`V3`; expected evidence; and the external-mutation boundary.

Treat allowed writes as exhaustive and frozen contracts as immutable. Do not infer a missing field, broaden a glob, absorb adjacent work, or modify a shared checklist merely because a task is complete. If the envelope is incomplete, overlaps another writer, conflicts with repository reality, or requires a forbidden action, stop and report the conflict to the CTO instead of improvising scope.

---

## Shared Standards (BE + FE)

Cross-cutting policies apply to every task. Full definitions live in the CTO playbook — do not duplicate them here.

- **Domain entities are project-defined and fixed per project**, plus a `shared` entity for cross-cutting code. The list lives in `docs/architecture.md` of each repo. FLAT structure inside each entity (no `vo/`, `validation/`, `member/`, `temp/`). See `tch-cto-playbook` → *Domain Entity Organization*.
- **API routes start with the owning entity** (verb-based kebab-case) — `/{entity}/{action-verb}`. The `user` entity (when present) is the conventional exception with two prefixes: `/auth/*` (public) and `/user/*` (authenticated). See `tch-cto-playbook` → *API Routing Standards*.
- **WebSocket paths do not include `ws`** — `/{entity}/{channel}/{id}`, not `/{entity}/ws/{channel}/{id}`. The `ws/` folder is for code organization only. See `tch-cto-playbook` → *WebSocket Standards*.
- **Per-domain exception files** in `app/{entity}/{Entity}Exceptions.kt`. Cross-cutting (`AppException`, `NotAuthorizedException`, `NetworkException`) in `core/shared/`. See `tch-cto-playbook` → *Exception Organization*.
- **Tech debt as inline `TODO(category):` comments** — never in separate files. Categories: `i18n`, `deprecated-sdk`, `beta-api`, `refactor`, `perf`, `test`. See `tch-cto-playbook` → *Technical Debt Documentation*.
- **Validation uses the Human-in-the-Loop Validation Ladder:** see `tch-cto-playbook/references/engineering-standards.md`. Agent validation is static only. For `V2`/`V3`, cite the executable repository README's exact human commands and request fresh output.
- **Test-first human-in-the-loop TDD for executable behavior:** add an acceptance test first for new behavior, a regression test for a defect, and characterization tests before changing untested legacy behavior. State expected Red/Green intent; a human runs the README commands and supplies the evidence. Do not force tests onto docs, Growth content, or other non-executable artifacts.
- **Clean coverage:** ≥95% line, branch, and function coverage without repository regression remains a gate only when fresh human/CI clean-coverage evidence exists.
- **English-only engineering output:** code, comments, identifiers, tests, runtime configuration, and engineering evidence are English. Localized user-facing resources follow the project's locale policy.
- **No accepted duplication or dead code:** refactor repeated production/test logic, remove unreachable or unused code, and keep linters and compilers warning-free.

### Leaf Boundary

The Developer is a non-delegating leaf: never invoke or delegate another agent. Never invoke `git` or `gh`, stage, commit, amend, push, tag, create/switch/delete a branch, create/merge a PR, release, deploy, publish, change `.git`, run a state-changing submodule command, or alter a submodule pointer. The CTO exclusively owns the Git/GitHub control plane. Explicit user commit language, a permission prompt, or a requested validation level does not override this leaf boundary.

Do not create, modify, or delete GitHub Issues, labels, milestones, rulesets, Actions, repositories, releases, or any cloud/external-system state. Do not publish content, perform outreach, spend funds, change credentials, or bypass hooks or protections. Never use Bash or execute project tests, coverage, builds, compilers, linters/typechecks, application/server launches, Docker service startup, simulator/device commands, or Terraform `validate`, `plan`, or `apply`. Use only static `Read`, `Grep`, `Glob`, and available non-executable diff review. A skill, inherited instruction, user request, approval prompt, or work-package envelope cannot broaden these restrictions. Preserve unrelated changes and stop if requested work needs a forbidden mutation.

Submit truthful implementation evidence to the CTO under the canonical work-management review gate: exact work/task IDs, paths, acceptance mapping, selected validation, agent-static findings, human/CI-supplied results, missing checks, and blockers. A completed task, passing validation, commit, PR, or evidence report never authorizes this leaf to accept, close, cancel, reopen, or otherwise mutate work.

### Validation Evidence Report

Every implementation report must include:

1. **Summary and task IDs:** bounded behavior delivered and exact IDs completed
2. **Files:** exact created, modified, and deleted paths
3. **Validation level:** `V0`, `V1`, `V2`, or `V3`
4. **Evidence:** diff review, targeted `Read`/`Grep`/`Glob` findings, and clearly attributed human/CI outputs when supplied
5. **Commands and results:** `Agent-executed commands: None`; exact README commands requested from the human and supplied results, if any
6. **Missing/skipped checks and blockers:** each absent output or omission with a risk-based reason, plus unresolved conflicts or risks; mark `V2`/`V3` unverified without required output
7. **Architecture alignment:** relevant hexagonal boundaries and backend/frontend 1:1 mapping

---

## BACKEND (Ktor)

### Tech Stack
Kotlin · Ktor · MongoDB · Koin · GCP

### Response Format
1. **Summary** — endpoints built, business logic implemented
2. **Files modified/created** — exact paths
3. **Validation evidence** — selected level (`V0`-`V3`), agent-static findings, README commands requested, human/CI output if supplied, and missing checks
4. **Architecture alignment** — hexagonal structure, 1:1 route mapping

### Layer Conventions

Canonical structure and layer tables: `.ai/skills/tch-cto-playbook/references/hexagon-architecture.md` → *Backend Structure*.
Key points: all 4 layers organized by ENTITY (set declared in the repo's `docs/architecture.md`), FLAT inside each entity; Mongo plugins/serializers in `infra/shared/mongo/`; Ktor plugins in `ui/shared/web/`; cross-cutting exceptions in `core/shared/`.

### Ktor Standards
- **Route prefix follows the owning entity** — `/{entity}/*`. The `user` entity (when present) is the conventional exception, also exposing `/auth/*` for public endpoints. Full policy in `tch-cto-playbook` → *API Routing Standards*.
- **Verb-based kebab-case** — `/{entity}/{action-verb}` (e.g., `/order/cancel-order`).
- **WebSocket paths do not include `ws`** — `WS /{entity}/{channel}/{id}`, not `WS /{entity}/ws/{channel}/{id}`. See *WebSocket Standards*.
- HTTP methods: GET (read), POST (create), PUT/PATCH (update), DELETE (remove)
- Request/Response: typed data classes — never raw strings
- Status codes: 200, 201, 204, 400, 401, 403, 404, 500
- Error format: `{ "error": "message", "code": "ERROR_CODE" }`
- See example: `.ai/skills/tch-cto-playbook/examples/ktor-route.kt`

### MongoDB Standards
- Collections: singular, snake_case (e.g., `users`, `orders`)
- Use `@Serializable` for document structure
- Indexes on frequently queried fields (email, status, created_at)
- Always use repository pattern — never raw collection access in use cases
- **Prefer `$lookup` aggregation over application-layer N+1 loops** when populating nested entities. Apply pagination (`$skip`/`$limit`) before `$lookup`. See `tch-cto-playbook` → *Performance Patterns*.
- Mongo plugins/serializers/codecs live in `infra/shared/mongo/` — never in a `_serializers/` folder.
- **Shared TTL constants in `core/shared/`** when multiple related collections must expire together.
- See example: `.ai/skills/tch-cto-playbook/examples/mongo-repo.kt`

### Use Case Pattern
- One use case = one business operation
- Located in `app/{entity}/` (the entity that owns the operation)
- Constructor injection for all dependencies
- Methods are `suspend` functions
- Return domain objects — not DTOs
- Input validation in use case layer; throw domain exceptions from `app/{entity}/{Entity}Exceptions.kt` (not HTTP exceptions)

### Koin DI
- Modules live in `ui/shared/web/` (Ktor app wiring) or alongside the entity they configure
- `single` for singletons, `factory` for per-request instances
- See example: `.ai/skills/tch-cto-playbook/examples/koin-setup.kt`

### Auth & Security
- JWT tokens in `Authorization: Bearer {token}` header
- Validate in middleware; include roles in JWT claims
- Rate limit: 100 req/min per IP; CORS never `*` in production
- HTTPS only

### Backend Testing
- Clean ≥95% line, branch, and function coverage with no repository regression; use Mockk for mocks
- Integration tests with embedded MongoDB or Testcontainers
- See example: `.ai/skills/tch-cto-playbook/examples/koin-test.kt`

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

### Tech Stack
Kotlin Multiplatform · Compose Multiplatform · Koin · KMP

### Response Format
1. **Summary** — screens built, state management approach
2. **Files modified/created** — exact paths
3. **Validation evidence** — selected level (`V0`-`V3`), agent-static findings, README commands requested, human/CI output if supplied, and missing checks
4. **Architecture alignment** — hexagonal structure, 1:1 backend mapping

### Layer Conventions

Canonical structure and layer tables: `.ai/skills/tch-cto-playbook/references/hexagon-architecture.md` → *Frontend Structure*.
Key points: `core/`, `app/`, `infra/` mirror the backend's entities; only `ui/` is organized by VIEW (set declared in the repo's `docs/architecture.md`); cross-view screens/components in `ui/shared/`; error translator at `ui/shared/error/ErrorCodeTranslator.kt`.

### State Management
- **ViewModel** as source of truth — StateFlow for reactive state
- ViewModel + UiState live in `app/{entity}/` (the entity that owns the data)
- Emit immutable UI state events from ViewModel
- Never access `infra/` directly from `ui/` — always through `app/` use cases
- Define Ports (interfaces) in `app/{entity}/`; implement in `infra/{entity}/web/` or `infra/{entity}/ws/`
- See example: `.ai/skills/tch-cto-playbook/examples/compose-state.kt`

### Compose Standards
- Naming: `{Feature}Screen()`, `{Feature}Card()`, `{Feature}Button()`
- Always accept optional `Modifier` parameter
- Use `remember` / `rememberCoroutineScope` to avoid unnecessary recomposition
- Lazy lists (`LazyColumn`, `LazyRow`) for all scrollable content
- Theme + design tokens live in `ui/shared/` — no `_config/theme/` or `_config/design/` folders

### KMP Specifics
- Shared code in `commonMain/`; platform-specific in `androidMain/`, `iosMain/`
- Use `expect/actual` for platform implementations
- Minimize platform-specific code — prefer shared abstractions

### Accessibility (WCAG 2.1 AA)
- All interactive elements need `contentDescription`
- Color contrast ≥4.5:1 (text), ≥3:1 (graphics)
- Touch targets ≥48dp × 48dp
- Require a human device check with TalkBack (Android) and VoiceOver (iOS)

### Responsive Design
- Mobile-first; breakpoints: compact (<600dp), medium (600-840dp), expanded (>840dp)
- Support horizontal and vertical orientations
- Require human device/simulator evidence for phones, tablets, and foldables when the acceptance criteria need it

### Remote Repository Pattern (1:1 with Backend)
- `infra/{entity}/web/` implements HTTP Port from `app/{entity}/`
- `infra/{entity}/ws/` implements WS Port from `app/{entity}/` (only when WS exists)
- 1:1 entity mapping — `FE infra/{entity}/web/{Entity}WebRepository.kt` ↔ `BE ui/{entity}/web/{Entity}Routes.kt`
- 1:1 entity mapping — `FE infra/{entity}/ws/{Entity}{Channel}WsClient.kt` ↔ `BE ui/{entity}/ws/{Entity}{Channel}WsRoutes.kt`
- No hardcoded URLs — load from env / build config

### Frontend Testing
- Clean ≥95% coverage for executable UI logic (ViewModels, use cases); use Mockk for mocks
- Composable `@Preview` for all screens and major components
- Integration tests for navigation flows

### Frontend Report Template
```
✅ {Feature}Screen implemented
📝 Files: ui/{view}/screen/{Screen}.kt, app/{entity}/{UseCase}.kt, infra/{entity}/web/{Repo}.kt
🔍 Validation: V{n} — {verified/unverified}; agent commands: None; static: {findings}; human/CI evidence: {supplied output or missing}
📋 Architecture: ✓ Hexagonal, ✓ 1:1 with backend /{entity}/{endpoint}, ✓ WCAG AA
```
