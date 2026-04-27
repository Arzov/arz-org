# Architecture Standards

## Hexagonal / DDD Architecture (API repos)

> See [App Architecture](#hexagonal--ddd-architecture-app-repos) for the KMP Compose Multiplatform equivalent.

All API repos follow a strict three-layer structure. Each layer has one job and only depends inward.

```
domain/
application/
infrastructure/
```

### Layer rules

| Layer | Responsibility | May depend on |
|---|---|---|
| `domain/` | Entities, Value Objects, port interfaces | nothing outside domain |
| `application/` | Use cases, exceptions | domain only |
| `infrastructure/` | Adapters (MongoDB, HTTP, serializers, config) | application + domain |

### Folder organization inside each layer

Within every layer, folders map 1-to-1 to domain entities:

```
domain/
  shared/vo/        ← special entity: cross-cutting VOs (Id, Name, Nick, Coordinates, Code)
  user/
    vo/             ← entity-specific VOs (Email, Password, Gender, BirthDate…)
    User.kt
    UserRepository.kt   ← port interface (not an impl)
  team/
    ...

application/
  user/
    RegisterUserUseCase.kt
    LoginUserUseCase.kt
    UserExceptions.kt
  team/
    ...

infrastructure/
  user/
    mongo/          ← MongoDB adapter (UserDocument, UserRepositoryMongo)
    web/            ← Ktor routes + DTOs
  _config/          ← framework wiring (Ktor plugins, DI bootstrap)
  _serializers/     ← custom serializers (e.g. BsonInstantSerializer)
```

### `_` prefix for non-entity infra folders

Any infrastructure folder that is **not** a domain entity mirror uses a `_` prefix. This makes it immediately obvious which folders represent entities and which are framework/cross-cutting concerns.

Examples: `_config/`, `_serializers/`, `_middleware/`.

### `domain/shared/` — cross-cutting value objects

`shared` is a special entity folder for VOs that are used across multiple entities. It is **not** a generic utils folder — it contains domain primitives only (`Id`, `Name`, `Nick`, `Coordinates`, `Code`, etc.).

---

## Use Case Pattern

Every use case defines nested `Input` and `Output` data classes. The `execute` method takes only `Input` and returns only `Output`.

```kotlin
class RegisterUserUseCase(private val users: UserRepository) {

    data class Input(
        val email: Email,
        val password: Password,
        val username: Nick,
        // ... all domain VOs — primitives only when truly required
    )

    data class Output(val user: User)

    suspend fun execute(input: Input): Output {
        // business logic only — no type conversion here
        ...
        return Output(user)
    }
}
```

Rules:
- `Input` fields are domain Value Objects. Raw primitives (`String`, `Int`) are acceptable only when no VO wraps them (e.g. a raw password needed for hash comparison).
- Use cases never construct VOs — that responsibility belongs to the DTO layer.
- Use cases throw domain/application exceptions (`EmailAlreadyRegisteredException`, `InvalidCredentialsException`), never HTTP-level errors.

---

## DTO → Domain Mapping

DTOs (in `infrastructure/{entity}/web/dto/`) are responsible for converting raw input into use case `Input`. They expose a `toDomain()` method.

```kotlin
@Serializable
data class RegisterRequest(
    val email: String,
    val password: String,
    // ... raw fields
) {
    fun toDomain(): RegisterUserUseCase.Input = RegisterUserUseCase.Input(
        email = Email.from(email),           // VO construction here
        password = Password.fromRaw(password),
        // ...
    )
}
```

Rules:
- `toDomain()` is the only mapping method on a DTO — never `toCommand()`, `toEntity()`, or similar.
- VO factory methods (`Email.from()`, `Password.fromRaw()`) throw typed domain exceptions (e.g. `InvalidEmailException`). Routes catch these and map them to HTTP status codes.
- DTOs never leak into the domain or application layers.

---

## MongoDB Conventions

### BSON Date for timestamps

`createdAt` and `updatedAt` must be stored as proper BSON `Date` type (not `Long` or `Int64`). Use a custom serializer:

```kotlin
object BsonInstantSerializer : KSerializer<Instant> {
    override val descriptor = PrimitiveSerialDescriptor("BsonDateTime", PrimitiveKind.LONG)
    override fun serialize(encoder: Encoder, value: Instant) {
        when (encoder) {
            is BsonEncoder -> encoder.encodeBsonValue(BsonDateTime(value.toEpochMilli()))
            else -> encoder.encodeLong(value.toEpochMilli())
        }
    }
    override fun deserialize(decoder: Decoder): Instant = when (decoder) {
        is BsonDecoder -> Instant.ofEpochMilli((decoder.decodeBsonValue() as BsonDateTime).value)
        else -> Instant.ofEpochMilli(decoder.decodeLong())
    }
}
```

Both fields are **non-nullable** with `Instant.now()` as default — nullable timestamps are omitted by MongoDB and become invisible in documents.

### Programmatic indexes

Unique indexes are enforced at application startup via `ensureIndexes()` on the repository adapter, not via migration scripts:

```kotlin
suspend fun ensureIndexes() {
    collection.createIndex(Indexes.ascending("email"), IndexOptions().unique(true))
    collection.createIndex(Indexes.ascending("username"), IndexOptions().unique(true))
}
```

Call `ensureIndexes()` from the infrastructure wiring (e.g., `RoutingPlugin`) at startup, inside a `runBlocking` block.

---

## Dependency Wiring (no DI framework)

Dependencies are wired manually in `infrastructure/_config/RoutingPlugin.kt`. The wiring order follows the dependency graph:

```kotlin
fun Application.configureRouting() {
    val userRepo = UserRepositoryMongo(database)        // infrastructure adapter
    val registerUseCase = RegisterUserUseCase(userRepo) // application use case
    val loginUseCase = LoginUserUseCase(userRepo)
    runBlocking { userRepo.ensureIndexes() }
    routing {
        authRoutes(registerUseCase, loginUseCase)
    }
}
```

Adopt a DI framework (e.g. Koin) only when the number of use cases or cross-cutting concerns makes manual wiring unmanageable.

---

## Hexagonal / DDD Architecture (App repos)

> See [API Architecture](#hexagonal--ddd-architecture-api-repos) for the Ktor server equivalent.

App repos (Kotlin Multiplatform + Compose Multiplatform) follow the same three-layer hexagonal structure as the API. The layers have the same responsibilities and dependency rules — only the infrastructure adapters change.

```
domain/
application/
infrastructure/
```

### Layer rules (same as API)

| Layer | Responsibility | May depend on |
|---|---|---|
| `domain/` | VOs (validators), port interfaces | nothing outside domain |
| `application/` | Use cases, exceptions | domain only |
| `infrastructure/` | Adapters (remote API, Compose UI, config) | application + domain |

### Folder organization

```
commonMain/kotlin/com/arzov/{project}/
├── App.kt              ← KMP entry point + navigation wiring (equivalent to Application.kt)
├── Platform.kt         ← expect/actual platform declarations
├── domain/
│   ├── shared/
│   │   └── vo/         ← cross-cutting validators (NameValidator, NickValidator…)
│   └── user/
│       ├── UserRepository.kt   ← port interface (mirrors API)
│       └── vo/         ← entity validators (EmailValidator, PasswordValidator…)
├── application/
│   └── user/
│       ├── LoginUserUseCase.kt
│       ├── RegisterUserUseCase.kt
│       └── UserExceptions.kt
└── infrastructure/
    ├── _config/
    │   └── HttpClientConfig.kt ← shared Ktor HttpClient (platform engines via expect/actual)
    └── user/
        ├── remote/             ← remote API adapter (mirrors API's mongo/)
        │   ├── UserRemoteRepository.kt  ← implements UserRepository port
        │   └── dto/
        │       └── AuthDtos.kt ← request/response DTOs + toDomain()
        └── ui/                 ← Compose screens (mirrors API's web/)
            ├── LoginScreen.kt
            ├── RegisterScreen.kt
            └── HomeScreen.kt
```

### API → App adapter mapping

| API infrastructure | App infrastructure | Role |
|---|---|---|
| `infrastructure/user/mongo/` | `infrastructure/user/remote/` | data adapter (DB vs. remote API) |
| `infrastructure/user/web/` | `infrastructure/user/ui/` | entry point (HTTP routes vs. Compose screens) |
| `infrastructure/_config/` | `infrastructure/_config/` | framework wiring |
| `infrastructure/_serializers/` | _(not needed — Ktor client handles)_ | — |

### Key differences from API

- **Domain VOs are validators, not sealed types.** The API enforces rules server-side; the app mirrors them for immediate UI feedback only. Server validation is always authoritative.
- **Screens are the entry point.** `ui/` screens are equivalent to `web/` routes — they receive raw user input, construct use case `Input` using VO factory methods, catch domain exceptions, and render UI state.
- **No repository impl in domain.** `UserRepository` in the app domain is a port interface only; the impl lives in `infrastructure/user/remote/UserRemoteRepository.kt`.
- **`App.kt` stays at root.** It is the KMP entry point and navigation wiring — equivalent to `Application.kt` in the API. It should be kept lean.

### Use case pattern (identical to API)

App use cases follow the same `Input`/`Output` nested class pattern and the same `execute(input: Input): Output` signature:

```kotlin
class LoginUserUseCase(private val users: UserRepository) {

    data class Input(val email: Email, val password: String)
    data class Output(val token: String)

    suspend fun execute(input: Input): Output {
        return Output(token = users.login(input.email, input.password))
    }
}
```

### DTO → Domain mapping (remote layer)

Response DTOs in `infrastructure/user/remote/dto/` expose `toDomain()` to convert API responses into domain entities. Request DTOs are built from use case `Input` by the remote repository:

```kotlin
@Serializable
data class AuthResponse(val token: String) {
    fun toDomain(): LoginUserUseCase.Output = LoginUserUseCase.Output(token = token)
}
```

### Screen → Use case flow (entry point)

Screens construct use case `Input` directly from raw form state, catching domain exceptions to drive UI error state:

```kotlin
// Inside LoginScreen composable — equivalent to AuthRoutes.kt in the API
val output = loginUseCase.execute(
    LoginUserUseCase.Input(
        email = Email.from(emailState),       // VO construction here, same as toDomain() in API
        password = passwordState,
    )
)
```

### Dependency wiring (manual, in App.kt)

Wire dependencies manually in `App.kt`, following the same inward dependency order as the API:

```kotlin
@Composable
fun App() {
    val httpClient = buildHttpClient()                      // _config
    val userRepo = UserRemoteRepository(httpClient)        // infrastructure adapter
    val loginUseCase = LoginUserUseCase(userRepo)          // application use case
    val registerUseCase = RegisterUserUseCase(userRepo)

    // navigation + screen composition
}
```

Adopt Koin only when manual wiring becomes unmanageable across multiple entities.
