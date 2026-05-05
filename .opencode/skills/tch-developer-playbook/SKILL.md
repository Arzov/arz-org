---
name: tch-developer-playbook
description: "Master playbook for the Developer of Arzov (BE + FE). Use this skill in every interaction when working on Ktor routes, use cases, MongoDB repositories, KMP/Compose UI, state management, or entities. Reports to CTO."
---
# Arzov Developer Playbook

> Architecture layers and structure: `.opencode/skills/tch-cto-playbook/references/hexagon-architecture.md`
> Code examples: `.opencode/skills/tch-cto-playbook/examples/`

This playbook covers both backend (Ktor) and frontend (KMP/Compose) development.
Load the appropriate section based on your current task context.

---

## Shared Standards (BE + FE)

Cross-cutting policies apply to every task. Full definitions live in the CTO playbook — do not duplicate them here.

- **Domain entities are project-defined and fixed per project**, plus a `shared` entity for cross-cutting code. The list lives in `docs/architecture.md` of each repo. FLAT structure inside each entity (no `vo/`, `validation/`, `member/`, `temp/`). See `tch-cto-playbook` → *Domain Entity Organization*.
- **API routes start with the owning entity** (verb-based kebab-case) — `/{entity}/{action-verb}`. The `user` entity (when present) is the conventional exception with two prefixes: `/auth/*` (public) and `/user/*` (authenticated). See `tch-cto-playbook` → *API Routing Standards*.
- **WebSocket paths do not include `ws`** — `/{entity}/{channel}/{id}`, not `/{entity}/ws/{channel}/{id}`. The `ws/` folder is for code organization only. See `tch-cto-playbook` → *WebSocket Standards*.
- **Per-domain exception files** in `app/{entity}/{Entity}Exceptions.kt`. Cross-cutting (`AppException`, `NotAuthorizedException`, `NetworkException`) in `core/shared/`. See `tch-cto-playbook` → *Exception Organization*.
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

All 4 backend layers are organized by ENTITY. The set of entities is defined per project (declared in `docs/architecture.md`); `shared` is always present for cross-cutting code. FLAT structure inside each entity — no `vo/`, `validation/`, etc.

| Layer | Location | Organized by |
|---|---|---|
| Entities + VO | `core/{entity}/` | ENTITY |
| Use Cases | `app/{entity}/` | ENTITY |
| Per-domain exceptions | `app/{entity}/{Entity}Exceptions.kt` | ENTITY |
| HTTP Routes | `ui/{entity}/web/` | ENTITY |
| WS Routes | `ui/{entity}/ws/` | ENTITY (only when WS exists) |
| Mongo Repos | `infra/{entity}/mongo/` | ENTITY |
| Mongo plugins / serializers | `infra/shared/mongo/` | — |
| Ktor plugins (Auth, Routing, CORS, ...) | `ui/shared/web/` | — |
| Cross-cutting exceptions | `core/shared/` | — |

### Ktor Standards
- **Route prefix follows the owning entity** — `/{entity}/*`. The `user` entity (when present) is the conventional exception, also exposing `/auth/*` for public endpoints. Full policy in `tch-cto-playbook` → *API Routing Standards*.
- **Verb-based kebab-case** — `/{entity}/{action-verb}`. Example (Streeling): `/match/get-near-matches`, `/offer/cancel-offer`, `/team/create-team`.
- **WebSocket paths do not include `ws`** — `WS /{entity}/{channel}/{id}`, not `WS /{entity}/ws/{channel}/{id}`. See *WebSocket Standards*. Example (Streeling): `WS /team/chat/{teamId}`.
- HTTP methods: GET (read), POST (create), PUT/PATCH (update), DELETE (remove)
- Request/Response: typed data classes — never raw strings
- Status codes: 200, 201, 204, 400, 401, 403, 404, 500
- Error format: `{ "error": "message", "code": "ERROR_CODE" }`
- See example: `.opencode/skills/tch-cto-playbook/examples/ktor-route.kt`

### MongoDB Standards
- Collections: singular, snake_case (e.g., `users`, `orders`)
- Use `@Serializable` for document structure
- Indexes on frequently queried fields (email, status, created_at)
- Always use repository pattern — never raw collection access in use cases
- **Prefer `$lookup` aggregation over application-layer N+1 loops** when populating nested entities. Apply pagination (`$skip`/`$limit`) before `$lookup`. See `tch-cto-playbook` → *Performance Patterns*.
- Mongo plugins/serializers/codecs live in `infra/shared/mongo/` — never in a `_serializers/` folder.
- **Shared TTL constants in `core/shared/`** when multiple related collections must expire together. Example (Streeling): `core/shared/MessageTtl.kt` reused by reactions and replies of the parent message.
- See example: `.opencode/skills/tch-cto-playbook/examples/mongo-repo.kt`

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
- See example: `.opencode/skills/tch-cto-playbook/examples/koin-setup.kt`

### Auth & Security
- JWT tokens in `Authorization: Bearer {token}` header
- Validate in middleware; include roles in JWT claims
- Rate limit: 100 req/min per IP; CORS never `*` in production
- HTTPS only

### Backend Testing
- ≥95% unit test coverage; use Mockk for mocks
- Integration tests with embedded MongoDB or Testcontainers
- See example: `.opencode/skills/tch-cto-playbook/examples/koin-test.kt`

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

`core/`, `app/`, `infra/` mirror the backend's entity grouping. Only `ui/` is organized by VIEW.

| Layer | Location | Organized by |
|---|---|---|
| Entities + VO | `core/{entity}/` | ENTITY |
| Use Cases + Ports | `app/{entity}/` | ENTITY |
| Per-domain exceptions | `app/{entity}/{Entity}Exceptions.kt` | ENTITY |
| Cross-cutting (validators, exceptions) | `core/shared/`, `app/shared/` | — |
| HTTP Web Repos | `infra/{entity}/web/` | ENTITY |
| WS Clients | `infra/{entity}/ws/` | ENTITY (only when WS exists) |
| Screens | `ui/{view}/screen/` | VIEW |
| Components | `ui/{view}/components/` | VIEW |
| Cross-view screens (shell / main / permissions) | `ui/shared/screen/` | — |
| Cross-view components (avatars, cards, bars, ...) | `ui/shared/components/` | — |
| Error translator | `ui/shared/error/ErrorCodeTranslator.kt` | — |

`ui/` views are project-defined (declared in `docs/architecture.md`). A `shared` view always exists for cross-cutting screens/components.

> **Example (Streeling):** views = `auth`, `match`, `team`, `requests`, `user`, `shared`. Cross-view examples: `ui/shared/screen/MainScreen.kt`, `ui/shared/MainNavState.kt`.

### State Management
- **ViewModel** as source of truth — StateFlow for reactive state
- ViewModel + UiState live in `app/{entity}/` (the entity that owns the data)
- Emit immutable UI state events from ViewModel
- Never access `infra/` directly from `ui/` — always through `app/` use cases
- Define Ports (interfaces) in `app/{entity}/`; implement in `infra/{entity}/web/` or `infra/{entity}/ws/`
- See example: `.opencode/skills/tch-cto-playbook/examples/compose-state.kt`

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
- Test with TalkBack (Android) and VoiceOver (iOS)

### Responsive Design
- Mobile-first; breakpoints: compact (<600dp), medium (600-840dp), expanded (>840dp)
- Support horizontal and vertical orientations
- Test: phones, tablets, foldables

### Remote Repository Pattern (1:1 with Backend)
- `infra/{entity}/web/` implements HTTP Port from `app/{entity}/`
- `infra/{entity}/ws/` implements WS Port from `app/{entity}/` (only when WS exists)
- 1:1 entity mapping — `FE infra/{entity}/web/{Entity}WebRepository.kt` ↔ `BE ui/{entity}/web/{Entity}Routes.kt`
- 1:1 entity mapping — `FE infra/{entity}/ws/{Entity}{Channel}WsClient.kt` ↔ `BE ui/{entity}/ws/{Entity}{Channel}WsRoutes.kt`
- No hardcoded URLs — load from env / build config

> **Concrete example (Streeling):** `FE infra/match/web/MatchWebRepository.kt` ↔ `BE ui/match/web/MatchRoutes.kt`; `FE infra/team/ws/TeamChatWsClient.kt` ↔ `BE ui/team/ws/TeamChatWsRoutes.kt`.

### Frontend Testing
- ≥80% coverage for UI logic (ViewModels, use cases); Mockk for mocks
- Composable `@Preview` for all screens and major components
- Integration tests for navigation flows

### Frontend Report Template
```
✅ {Feature}Screen implemented
📝 Files: ui/{view}/screen/{Screen}.kt, app/{entity}/{UseCase}.kt, infra/{entity}/web/{Repo}.kt
🔍 Build: ✓ Compiled, ✓ Preview renders, ✓ Tested on emulator
📋 Architecture: ✓ Hexagonal, ✓ 1:1 with backend /{entity}/{endpoint}, ✓ WCAG AA
```
