# Hexagonal Architecture — Arzov

All projects (BE + FE) follow hexagonal / DDD architecture. Core domain is isolated from external dependencies.

## Layers

| Layer | BE (Ktor) | FE (KMP/Compose) | Organized by (BE) | Organized by (FE) |
|---|---|---|---|---|
| `core/` | Entities + Value Objects | Entities + Value Objects | ENTITY | ENTITY |
| `app/` | Use Cases | Use Cases + Ports | ENTITY | ENTITY |
| `infra/` | Mongo / Web / WS adapters | Web / WS clients | ENTITY | ENTITY |
| `ui/` | Routes / Controllers | Screens / Components | ENTITY | VIEW |

> **Backend rule:** all 4 layers organized by ENTITY (including `ui/` routes).
> **Frontend rule:** `core/`, `app/`, `infra/` mirror the backend's entity grouping; only `ui/` is organized by VIEW (since screens compose multiple entities).

## Domain Entities

Each project defines its own domain entities (e.g., `user`, `order`, `product`, `invoice`, ...) plus a `shared` entity for cross-cutting code.

The set of entities is **fixed per project**: once defined, they are the only allowed top-level folders inside `core/`, `app/`, `infra/` (and `ui/` in the backend). Adding a new entity is an architectural decision, not a per-PR choice.

> **Example (Streeling):** entities are `user`, `team`, `match`, `offer`, `shared`. Other projects will declare a different set in their `docs/architecture.md`.

### FLAT structure inside each entity

No nested subfolders like `temp/`, `member/`, `message/`, `vo/`, `validation/`. Sub-entities (members, messages, votes, reactions, replies, items, lines, ...) live FLAT in their parent entity folder.

```
✅ core/{entity}/{Entity}{SubEntity}.kt          (e.g., core/team/TeamMember.kt)
✅ core/{entity}/{Entity}{Detail}.kt             (e.g., core/match/MatchMsgReaction.kt)
❌ core/{entity}/{sub-folder}/{Entity}{SubEntity}.kt
❌ core/{entity}/vo/{Entity}{Name}.kt
```

The only allowed subdirectories within an entity are by adapter responsibility:
- `port/` — port interfaces (repos, gateways)
- `web/` — HTTP routes (BE) or HTTP web repositories (FE)
- `ws/` — WebSocket routes (BE) or WebSocket clients (FE)
- `mongo/` — Mongo repositories (BE infra)

## Backend Structure (generic template)

Replace `{entity-1}, {entity-2}, ...` with the entities defined for the project.

```
src/.../com/arzov/{project}/
├── core/
│   ├── {entity-1}/                ← {Entity1}, {Entity1}{SubEntity}, ports...
│   ├── {entity-2}/                ← {Entity2}, related VOs/sub-entities, ports...
│   ├── ...
│   └── shared/                    ← Cross-cutting: AppException, NotAuthorizedException,
│                                    NetworkException, shared TTL constants, ...
├── app/
│   ├── {entity-1}/                ← Use cases + {Entity1}Exceptions.kt
│   ├── {entity-2}/                ← Use cases + {Entity2}Exceptions.kt
│   └── ...
├── infra/
│   ├── {entity-1}/mongo/          ← {Entity1}MongoRepository, ...
│   ├── {entity-2}/mongo/
│   ├── ...
│   └── shared/mongo/              ← Mongo plugins, serializers, codecs
└── ui/
    ├── {entity-1}/web/            ← {Entity1}Routes.kt
    ├── {entity-1}/ws/             ← {Entity1}WsRoutes.kt (only if WS exists)
    ├── {entity-2}/web/
    ├── ...
    └── shared/web/                ← Ktor plugins (Auth, Routing, ContentNegotiation, CORS, ...)
```

> **Concrete example — Streeling backend (`stg-api`):**
> entities = `user, team, match, offer, shared`. Files include `core/user/User.kt`,
> `core/team/TeamMember.kt`, `core/match/MatchMsgReaction.kt`, `core/shared/MessageTtl.kt`,
> `app/user/LoginUseCase.kt`, `infra/user/mongo/UserMongoRepository.kt`,
> `ui/user/web/AuthRoutes.kt`, `ui/team/ws/TeamChatWsRoutes.kt`.

## Frontend Structure (generic template)

`core/`, `app/`, `infra/` mirror the BE entities. `ui/` is organized by VIEW — view names are project-defined.

```
src/.../com/arzov/{project}/
├── core/
│   ├── {entity-1}/, {entity-2}/, ..., shared/   ← entities + ports (mirror BE)
├── app/
│   ├── {entity-1}/, {entity-2}/, ...            ← use cases + per-domain exceptions
│   └── shared/                                  ← cross-cutting (e.g., FieldValidator, ValidationError)
├── infra/
│   ├── {entity-1}/web/            ← {Entity1}WebRepository (HTTP)
│   ├── {entity-1}/ws/             ← {Entity1}WsClient (only if WS exists)
│   ├── {entity-2}/web/
│   ├── ...
│   └── shared/mongo/              ← (only if FE persists locally — usually empty)
└── ui/                                          ← organized by VIEW
    ├── {view-1}/screen/           ← {View1}Screen.kt, ...
    ├── {view-1}/components/
    ├── {view-2}/screen/
    ├── ...
    ├── shared/screen/             ← cross-view screens (e.g., main / shell screens)
    ├── shared/components/         ← cross-view components (avatars, cards, bars, ...)
    │   └── {sub-domain}/          ← grouped cross-entity components (e.g., chat/)
    ├── shared/error/ErrorCodeTranslator.kt
    └── shared/{NavState}.kt       ← project-specific navigation state holder
```

> **Concrete example — Streeling frontend (`stg-app`):**
> entities mirror BE (`user, team, match, offer, shared`). Views = `auth, match, team, requests, user, shared`.
> Files include `ui/auth/screen/RegisterScreen.kt`, `ui/match/screen/MatchDetail.kt`,
> `ui/team/screen/TeamChat.kt`, `ui/shared/screen/MainScreen.kt`, `ui/shared/MainNavState.kt`.

## 1:1 Alignment Rule

`FE infra/{entity}/web/` ↔ `BE ui/{entity}/web/` — every frontend HTTP call maps to a backend route file in the same entity.
`FE infra/{entity}/ws/` ↔ `BE ui/{entity}/ws/` — same rule for WebSockets.

Generic pattern:
- BE: `ui/{entity}/web/{Entity}Routes.kt` → `POST /{entity}/{action-verb}`
- FE: `infra/{entity}/web/{Entity}WebRepository.kt` → calls `POST /{entity}/{action-verb}`
- BE: `ui/{entity}/ws/{Entity}{Channel}WsRoutes.kt` → `WS /{entity}/{channel}/{id}`
- FE: `infra/{entity}/ws/{Entity}{Channel}WsClient.kt` → connects `WS /{entity}/{channel}/{id}`

> **Concrete example (Streeling):**
> - BE `ui/match/web/MatchRoutes.kt` → `POST /match/get-near-matches`; FE `infra/match/web/MatchWebRepository.kt` calls it.
> - BE `ui/team/ws/TeamChatWsRoutes.kt` → `WS /team/chat/{teamId}`; FE `infra/team/ws/TeamChatWsClient.kt` connects it.

> The route path's first segment matches the owning entity. The conventional exception is the `user` entity (when present), which typically exposes both `/auth/*` (public, no JWT) and `/user/*` (authenticated) — both live in `ui/user/web/`. Other entities should not split their route prefix.

## Configuration & Plugins

Co-locate framework configuration with the infrastructure it tweaks. **No `_config/` or `_serializers/` top-level folders.**

| Concern | Location |
|---|---|
| Mongo plugins, serializers, codecs | `infra/shared/mongo/` |
| Ktor plugins (Auth, Routing, ContentNegotiation, CORS, StatusPages) | `ui/shared/web/` |
| Compose theme / design tokens (FE) | `ui/shared/` (theme files) |

Tweakable values still live in env vars + `.env` — not hardcoded.

## Key Rules
- `shared/` available in any layer for cross-module reuse (entities, exceptions, validators, plugins)
- `core/` has no framework dependencies
- `app/` depends only on `core/`
- `infra/` implements ports declared in `core/`
- `ui/` (BE: routes; FE: screens) depends on `app/` only — never on `infra/`
- Cross-domain imports allowed only through `core/shared/` or explicit cross-context calls (documented)
- API is always the **source of truth** for business rules; client mirrors for UX only
- Package structure: `com.arzov.{project}.{layer}.{entity_or_view}`
