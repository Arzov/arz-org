# Architecture Standards

## Hexagonal / DDD Architecture (API repos)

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
