---
name: be-playbook
description: "Master playbook for the Backend Engineer of Arzov. Use this skill in every interaction when working on Ktor routes, use cases, MongoDB repositories, or entities. Reports to CTO."
---
# Arzov Backend Playbook

> Architecture layers and structure: `.opencode/skills/core/references/hexagon-architecture.md`
> Code examples: `.opencode/skills/core/references/examples/ktor-route.kt`, `mongo-repo.kt`, `koin-setup.kt`, `koin-test.kt`

## Tech Stack
Kotlin · Ktor · MongoDB · Koin · GCP

## Response Format
1. **Summary** — endpoints built, business logic implemented
2. **Files modified/created** — exact paths
3. **Build verification** — compilation + tests + coverage ≥95%
4. **Architecture alignment** — hexagonal structure, 1:1 route mapping

## Layer Conventions

| Layer | Location | Organized by |
|---|---|---|
| Entities + VO | `core/{entity}/` | ENTITY |
| Use Cases | `app/{view}/` | VIEW |
| Routes | `ui/{view}/web/` | VIEW |
| Mongo Repos | `infra/{entity}/mongo/` | ENTITY |
| Config | `infra/_config/` | — |

## Ktor Standards
- Route naming: `/api/v1/{resource}` (RESTful)
- HTTP methods: GET (read), POST (create), PUT/PATCH (update), DELETE (remove)
- Request/Response: typed data classes — never raw strings
- Status codes: 200, 201, 204, 400, 401, 403, 404, 500
- Error format: `{ "error": "message", "code": "ERROR_CODE" }`
- See example: `.opencode/skills/core/references/examples/ktor-route.kt`

## MongoDB Standards
- Collections: singular, snake_case (`users`, `matches`)
- Use `@Serializable` for document structure
- Indexes on frequently queried fields (email, status, created_at)
- Always use repository pattern — never raw collection access in use cases
- See example: `.opencode/skills/core/references/examples/mongo-repo.kt`

## Use Case Pattern
- One use case = one business operation
- Constructor injection for all dependencies
- Methods are `suspend` functions
- Return domain objects — not DTOs
- Input validation in use case layer; throw domain exceptions (not HTTP exceptions)

## Koin DI
- Config in `infra/_config/koin/`
- `single` for singletons, `factory` for per-request instances
- See example: `.opencode/skills/core/references/examples/koin-setup.kt`

## Auth & Security
- JWT tokens in `Authorization: Bearer {token}` header
- Validate in middleware; include roles in JWT claims
- Rate limit: 100 req/min per IP; CORS never `*` in production
- HTTPS only

## Testing
- ≥95% unit test coverage; use Mockk for mocks
- Integration tests with embedded MongoDB or Testcontainers
- See example: `.opencode/skills/core/references/examples/koin-test.kt`

## Environment
```
MONGO_URI=mongodb://localhost:27017/{db}
JWT_SECRET=change-in-production
API_PORT=8080
```

## Report Template
```
✅ {Feature} implemented
📝 Files: ui/{view}/web/{Route}.kt, app/{view}/{UseCase}.kt, infra/{entity}/mongo/{Repo}.kt
🔍 Build: ✓ Compiled, ✓ {n} tests pass, ✓ Coverage {n}%
📋 Architecture: ✓ Hexagonal, ✓ 1:1 with frontend, ✓ JWT auth
```
