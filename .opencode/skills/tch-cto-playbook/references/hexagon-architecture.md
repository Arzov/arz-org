# Hexagonal Architecture — Arzov

All projects (BE + FE) follow hexagonal / DDD architecture. Core domain is isolated from external dependencies.

## Layers (Both BE & FE)

| Layer | BE (Ktor) | FE (KMP/Compose) | Organized by |
|---|---|---|---|
| `core/` | Entities + Value Objects | Entities + Value Objects | ENTITY |
| `app/` | Use Cases | Use Cases + Ports | VIEW |
| `ui/` | Routes / Controllers | Screens / Components | VIEW |
| `infra/` | Mongo Repositories | Remote Repositories | ENTITY (BE) / VIEW (FE) |

## Backend Structure (`stg-api` reference)
```
src/.../com/arzov/{project}/
├── core/{entity}/          ← Entities + VO (match, offer, team, user)
├── app/{view}/             ← Use cases (login, register, home, match...)
├── ui/{view}/web/          ← Ktor routes (1:1 with FE infra calls)
└── infra/
    ├── {entity}/mongo/     ← MongoDB repositories
    ├── _config/            ← Ktor, Koin, DB config (underscore prefix)
    └── shared/
```

## Frontend Structure (`stg-app` reference)
```
src/.../com/arzov/{project}/
├── core/{entity}/          ← Entities + VO (match, offer, team, user)
├── app/{view}/             ← Use cases + Ports (login, register, home...)
├── ui/{view}/screen/       ← Composable screens
└── infra/
    ├── {view}/remote/      ← Remote repos (1:1 with BE ui/ endpoints)
    ├── _config/            ← Koin, Compose, platform config
    └── shared/
```

## 1:1 Alignment Rule
`FE infra/{view}/remote/` ↔ `BE ui/{view}/web/` — every frontend call maps to a backend endpoint.

Example (Streeling):
- BE: `ui/login/web/LoginRoutes.kt` → `POST /auth/login`
- FE: `infra/login/remote/LoginRemoteRepository.kt` → calls `POST /auth/login`

## Key Rules
- `shared/` folder available in any layer for cross-module reuse
- `_config/` uses underscore prefix — framework-specific config only
- `core/` and BE `infra/` organized by **ENTITY**
- `app/`, `ui/`, FE `infra/` organized by **VIEW**
- Never access `infra/` directly from `ui/` — always go through `app/` use cases
- API is always the **source of truth** for business rules; client mirrors for UX only
- Package structure: `com.arzov.{project}.{layer}.{module}`
