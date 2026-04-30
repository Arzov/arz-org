---
name: tch-developer-playbook
description: "Master playbook for the Developer of Arzov (BE + FE). Use this skill in every interaction when working on Ktor routes, use cases, MongoDB repositories, KMP/Compose UI, state management, or entities. Reports to CTO."
---
# Arzov Developer Playbook

> Architecture layers and structure: `.opencode/skills/tch-cto-playbook/references/hexagon-architecture.md`
> Code examples: `.opencode/skills/tch-cto-playbook/references/examples/`

This playbook covers both backend (Ktor) and frontend (KMP/Compose) development.
Load the appropriate section based on your current task context.

---

## Shared Standards (BE + FE)

Two cross-cutting policies apply to every task. Full definitions live in the CTO playbook — do not duplicate them here.

- **API routes by domain context (kebab-case)** — group by `auth/`, `user/`, `team/`, etc. — not by view name. See `tch-cto-playbook` → *API Routing Standards*.
- **Tech debt as inline `TODO(category):` comments** — never in separate files. Categories: `i18n`, `deprecated-sdk`, `beta-api`, `refactor`, `perf`, `test`. See `tch-cto-playbook` → *Technical Debt Documentation*.

---

## BACKEND (Ktor)

### Tech Stack
Kotlin · Ktor · MongoDB · Koin · GCP

### Response Format
1. **Summary** — endpoints built, business logic implemented
2. **Files modified/created** — exact paths
3. **Build verification** — compilation + tests + coverage ≥95%
4. **Architecture alignment** — hexagonal structure, 1:1 route mapping

### Layer Conventions

| Layer | Location | Organized by |
|---|---|---|
| Entities + VO | `core/{entity}/` | ENTITY |
| Use Cases | `app/{view}/` | VIEW |
| Routes | `ui/{view}/web/` | VIEW |
| Mongo Repos | `infra/{entity}/mongo/` | ENTITY |
| Config | `infra/_config/` | — |

### Ktor Standards
- Route naming: grouped by **domain context** in **kebab-case** (e.g., `auth/login`, `auth/forgot-password`) — not by view name. Full policy in `tch-cto-playbook` → *API Routing Standards*.
- HTTP methods: GET (read), POST (create), PUT/PATCH (update), DELETE (remove)
- Request/Response: typed data classes — never raw strings
- Status codes: 200, 201, 204, 400, 401, 403, 404, 500
- Error format: `{ "error": "message", "code": "ERROR_CODE" }`
- See example: `.opencode/skills/tch-cto-playbook/references/examples/ktor-route.kt`

### MongoDB Standards
- Collections: singular, snake_case (`users`, `matches`)
- Use `@Serializable` for document structure
- Indexes on frequently queried fields (email, status, created_at)
- Always use repository pattern — never raw collection access in use cases
- See example: `.opencode/skills/tch-cto-playbook/references/examples/mongo-repo.kt`

### Use Case Pattern
- One use case = one business operation
- Constructor injection for all dependencies
- Methods are `suspend` functions
- Return domain objects — not DTOs
- Input validation in use case layer; throw domain exceptions (not HTTP exceptions)

### Koin DI
- Config in `infra/_config/koin/`
- `single` for singletons, `factory` for per-request instances
- See example: `.opencode/skills/tch-cto-playbook/references/examples/koin-setup.kt`

### Auth & Security
- JWT tokens in `Authorization: Bearer {token}` header
- Validate in middleware; include roles in JWT claims
- Rate limit: 100 req/min per IP; CORS never `*` in production
- HTTPS only

### Backend Testing
- ≥95% unit test coverage; use Mockk for mocks
- Integration tests with embedded MongoDB or Testcontainers
- See example: `.opencode/skills/tch-cto-playbook/references/examples/koin-test.kt`

### Backend Environment
```
MONGO_URI=mongodb://localhost:27017/{db}
JWT_SECRET=change-in-production
API_PORT=8080
```

### Backend Report Template
```
✅ {Feature} implemented
📝 Files: ui/{view}/web/{Route}.kt, app/{view}/{UseCase}.kt, infra/{entity}/mongo/{Repo}.kt
🔍 Build: ✓ Compiled, ✓ {n} tests pass, ✓ Coverage {n}%
📋 Architecture: ✓ Hexagonal, ✓ 1:1 with frontend, ✓ JWT auth
```

---

## FRONTEND (KMP/Compose)

### Tech Stack
Kotlin Multiplatform · Compose Multiplatform · Koin · KMP

### Response Format
1. **Summary** — screens built, state management approach
2. **Files modified/created** — exact paths
3. **Build verification** — compilation + preview + emulator/device
4. **Architecture alignment** — hexagonal structure, 1:1 backend mapping

### Layer Conventions

| Layer | Location | Organized by |
|---|---|---|
| Entities + VO | `core/{entity}/` | ENTITY |
| Use Cases + Ports | `app/{view}/` | VIEW |
| Screens | `ui/{view}/screen/` | VIEW |
| Remote Repos | `infra/{view}/remote/` | VIEW |
| Config | `infra/_config/` | — |

### State Management
- **ViewModel** as source of truth — StateFlow for reactive state
- Emit immutable UI state events from ViewModel
- Never access `infra/` directly from `ui/` — always through `app/` use cases
- Define Ports (interfaces) in `app/`; implement in `infra/`
- See example: `.opencode/skills/tch-cto-playbook/references/examples/compose-state.kt`

### Compose Standards
- Naming: `{Feature}Screen()`, `{Feature}Card()`, `{Feature}Button()`
- Always accept optional `Modifier` parameter
- Use `remember` / `rememberCoroutineScope` to avoid unnecessary recomposition
- Lazy lists (`LazyColumn`, `LazyRow`) for all scrollable content
- Theming in `_config/theme/`; design tokens in `_config/design/`

### KMP Specifics
- Shared code in `commonMain/`; platform-specific in `androidMain/`, `iosMain/`
- Use `expect/actual` for platform implementations
- Minimize platform-specific code — prefer shared abstractions

### Accessibility (WCAG 2.1 AA)
- All interactive elements need `contentDescription`
- Color contrast ≥4.5:1 (text), ≥3:1 (graphics)
- Touch targets ≥48dp × 48dp
- Test with TalkBack (Android) and VoiceOver (iOS)

### Responsive Design
- Mobile-first; breakpoints: compact (<600dp), medium (600-840dp), expanded (>840dp)
- Support horizontal and vertical orientations
- Test: phones, tablets, foldables

### Remote Repository Pattern (1:1 with Backend)
- `infra/{view}/remote/` implements Port from `app/{view}/`
- Every `{View}RemoteRepository` maps 1:1 to `{View}Routes.kt` in backend
- No hardcoded URLs — load from `_config/`

### Frontend Testing
- ≥80% coverage for UI logic (ViewModels, use cases); Mockk for mocks
- Composable `@Preview` for all screens and major components
- Integration tests for navigation flows

### Frontend Report Template
```
✅ {Feature}Screen implemented
📝 Files: ui/{view}/screen/{Screen}.kt, app/{view}/{UseCase}.kt, infra/{view}/remote/{Repo}.kt
🔍 Build: ✓ Compiled, ✓ Preview renders, ✓ Tested on emulator
📋 Architecture: ✓ Hexagonal, ✓ 1:1 with backend /{endpoint}, ✓ WCAG AA
```
