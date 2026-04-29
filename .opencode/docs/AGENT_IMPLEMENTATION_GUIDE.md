# Agent Implementation Guide — Scout & Jester en Arzov

> **Fecha:** 2026-04-29 · **Audiencia:** CEO, CTO, BE, FE  
> **Propósito:** Guía práctica con flujos reales de Scout y Jester en contexto Arzov

---

## SECCIÓN 1: Scout Agent en Arzov

### 1.1 — Qué hace Scout

**Scout** es el agente investigador y planificador de Arzov. Su principio rector es **"Dig deep, plan lean"**: entiende el estado actual del código antes de que nadie toque una línea.

**Rol:** Investigador de codebases + generador de planes de implementación atómicos.  
**Herramientas permitidas:** `Glob`, `Grep`, `Read` — solo lectura, sin efectos secundarios.

**Scout NO hace:**
- No edita ni crea archivos (`edit: deny`)
- No ejecuta comandos destructivos
- No delega a otros agentes (`task: deny`)

**Output siempre es:** Un plan de implementación numerado con paths exactos de archivos a crear o modificar.

**Definición del agente** (`.opencode/agents/scout.md` frontmatter):

```yaml
---
name: scout
description: "Use when: deep codebase research or feature planning before implementation. Outputs atomized plans with exact file paths."
mode: subagent
model: opencode/claude-sonnet-4-6
permission:
  edit: deny
  bash: allow
  task: deny
---
```

---

### 1.2 — Ejemplo Real 1: Agregar OAuth2 a stg-app

**Paso 1 — CEO a CTO:**

> "Necesitamos login con Google en Streeling para reducir fricción en onboarding. ¿Qué implica técnicamente agregar OAuth2 al flujo de auth actual en stg-api y stg-app?"

---

**Paso 2 — CTO delega a Scout:**

```
task(subagent_type="scout", prompt="""
Investiga stg-api y stg-app para diseñar un plan de OAuth2 (Google).

Busca en stg-api:
- Estructura actual de auth: `src/main/kotlin/com/arzov/stg/ui/auth/` y `core/auth/`
- Patrones de Koin DI usados en `infra/_config/koin/`
- Cómo está estructurado el JWT actual

Busca en stg-app:
- Pantalla de login actual: `ui/login/screen/`
- Remote repo de auth: `infra/auth/remote/`
- Entidades de usuario: `core/user/`

Output esperado: plan de implementación con 5-7 steps atómicos, cada uno
con path exacto del archivo a crear/modificar.
""")
```

---

**Paso 3 — Scout retorna:**

**Hallazgos en stg-api:**
- `ui/auth/web/AuthRoute.kt` — define `POST /api/v1/auth/login` y `POST /api/v1/auth/register`
- `app/auth/LoginUseCase.kt` — valida credenciales contra `UserRepository`
- `core/auth/User.kt` — entidad User sin campo OAuth
- `infra/auth/JwtService.kt` — genera y valida tokens JWT; sin lógica de provider externo

**Hallazgos en stg-app:**
- `ui/login/screen/LoginScreen.kt` — pantalla con email/password, sin botón OAuth
- `infra/auth/remote/AuthRemoteRepository.kt` — implementa `login()` y `register()`; sin endpoint OAuth
- `core/user/User.kt` — entidad local sin campo `oauthProvider`

**Plan OAuth2 — 6 Steps:**

| Step | Archivo | Acción |
|------|---------|--------|
| 1 | `stg-api/core/auth/OAuth2Provider.kt` | **CREAR** — VO con `provider: String` y `externalToken: String` |
| 2 | `stg-api/core/auth/User.kt` | **MODIFICAR** — agregar campo `oauthProvider: OAuth2Provider?` |
| 3 | `stg-api/app/auth/OAuth2CallbackUseCase.kt` | **CREAR** — valida token Google, crea/recupera User, retorna JWT |
| 4 | `stg-api/ui/auth/web/AuthRoute.kt` | **MODIFICAR** — agregar `GET /api/v1/auth/oauth/callback` |
| 5 | `stg-app/infra/auth/remote/AuthRemoteRepository.kt` | **MODIFICAR** — agregar `loginWithOAuth(token: String)` |
| 6 | `stg-app/ui/login/screen/LoginScreen.kt` | **MODIFICAR** — agregar botón OAuth con state handling en ViewModel |

---

**Paso 4 — CTO delega a FE con contexto claro:**

> "Scout completó el análisis. Tu scope está acotado a los Steps 5 y 6:
>
> - **Step 5:** `stg-app/infra/auth/remote/AuthRemoteRepository.kt` → agregar `loginWithOAuth(token: String): Result<AuthToken>`
> - **Step 6:** `stg-app/ui/login/screen/LoginScreen.kt` → botón 'Continuar con Google'; el ViewModel emite `UiState.OAuthLoading` y maneja error/success
>
> Dependencia: BE debe completar Steps 1–4 primero."

---

### 1.3 — Ejemplo Real 2: Refactor de hexagonal en stg-api

**Escenario:** El CTO nota que use cases en `app/auth/` acceden directamente a MongoDB sin pasar por el repository de `infra/` — violación de hexagonal.

**Prompt de CTO a Scout:**

```
task(subagent_type="scout", prompt="""
Audita stg-api buscando violaciones al patrón hexagonal en la capa app/.

Investiga:
- Todos los archivos en `app/auth/` y `app/user/`
- Busca importaciones directas de `com.mongodb` o llamadas a `mongoDatabase`
  dentro de use cases (deberían estar solo en `infra/`)
- Identifica qué use cases sí usan el repository correctamente
- Cuenta tests impactados en `test/` que mockean MongoDB directamente

Output: archivos que violan el patrón, archivos correctos, impacto total,
plan de refactor con paths exactos.
""")
```

**Scout retorna:**

**Violan el patrón:** `app/auth/LoginUseCase.kt`, `app/auth/ResetPasswordUseCase.kt`, `app/user/UpdateProfileUseCase.kt`  
**Correcto:** `app/auth/RegisterUseCase.kt` (inyecta `UserRepository` correctamente)  
**Impacto:** 3 use cases + 2 tests que mockean `MongoCollection` directamente

**Plan de Refactor — 4 Steps:**

| Step | Archivo | Acción |
|------|---------|--------|
| 1 | `infra/auth/repository/UserRepositoryImpl.kt` | **MODIFICAR** — agregar `findByEmail()` y `updatePassword()` |
| 2 | `app/auth/LoginUseCase.kt` | **MODIFICAR** — reemplazar acceso directo por `userRepository.findByEmail()` |
| 3 | `app/auth/ResetPasswordUseCase.kt` + `app/user/UpdateProfileUseCase.kt` | **MODIFICAR** — delegar al repository |
| 4 | `test/auth/LoginUseCaseTest.kt` + `test/auth/ResetPasswordUseCaseTest.kt` | **MODIFICAR** — mockear `UserRepository` port, no `MongoCollection` |

---

## SECCIÓN 2: Jester Agent en Arzov

### 2.1 — Cuándo Activar Jester

**Matriz de decisión:**

```
¿El cambio afecta >5 archivos?    ──┐
¿Toca >1 repositorio?             ──┼── 2 o más SÍ → ACTIVAR JESTER
¿Es irreversible o destructivo?   ──┘
```

| Escenario | ¿Jester? | Razón |
|-----------|----------|-------|
| MongoDB → PostgreSQL en stg-api | ✅ SÍ | Irreversible + >5 archivos + 1 repo |
| Eliminar capa `app/{view}/` en stg-api | ✅ SÍ | Irreversible + >10 archivos |
| Cambio en Koin setup global (`infra/_config/koin/`) | ✅ SÍ | >5 archivos afectados transitivamente |
| Migración de stg-api a hexagonal 2.0 (nuevo patrón) | ✅ SÍ | >1 repo + irreversible |
| Fix de validación en `RegisterUseCase.kt` | ❌ NO | 1 archivo, reversible |
| Cambiar color de botón en LoginScreen | ❌ NO | 1 archivo, trivial |
| Agregar campo a `User.kt` entity | ❌ NO | 1-2 archivos, reversible |
| Nuevo endpoint CRUD sin cambios de arquitectura | ❌ NO | Patrón establecido, <5 archivos |

**Definición de los agentes:**

```yaml
# agents/jester.md
---
name: jester
description: "Use when: risky architectural decisions, changes touching >5 files, irreversible refactors. Challenges assumptions adversarially."
mode: subagent
model: opencode/claude-opus-4-5
permission:
  edit: deny
  bash: deny
  task: deny
---
```

```yaml
# agents/jester_coder.md
---
name: jester_coder
description: "Use when: code-level review of risky implementation patterns. Companion to jester for code-specific challenges."
mode: subagent
model: opencode/qwen3-coder-480b
permission:
  edit: deny
  bash: deny
  task: deny
---
```

---

### 2.2 — Ejemplo Real: Cambiar MongoDB por PostgreSQL en stg-api

**Paso 1 — Contexto:** CTO propone migrar `stg-api` de MongoDB a PostgreSQL para mejor soporte de relaciones (`User ↔ Match`). CEO aprueba estratégicamente. Antes de delegar al BE, el CTO invoca Jester.

**Paso 2 — CTO invoca ambos Jesters en paralelo:**

```kotlin
// Ambos en paralelo en el mismo mensaje del CTO
task(subagent_type="jester", prompt="""
Propuesta: Migrar stg-api de MongoDB a PostgreSQL.
Motivación: mejor soporte de relaciones entre entidades (User ↔ Match).
Scope: repositorios en infra/{entity}/mongo/, configuración de Koin, tests de integración.

Desafía esta propuesta. ¿Qué falta? ¿Qué supuestos estamos haciendo mal?
¿Qué podría salir terriblemente mal? Sé específico para Ktor + Kotlin + Koin.
""")

task(subagent_type="jester_coder", prompt="""
Propuesta: Migrar stg-api de MongoDB a PostgreSQL.
El patrón actual usa documentos flexibles en MongoDB con repositorios en infra/{entity}/mongo/.
Las queries incluyen aggregations para matches y lookups para perfiles de usuario.

¿Las queries de MongoDB se traducen bien a SQL? ¿Hay patterns de código problemáticos?
¿Qué librerías de Ktor/Kotlin recomiendas para PostgreSQL y cuáles son sus limitaciones?
""")
```

**Paso 3 — Jester (opus) responde:**

> - **Sin estrategia de migración** — documentos flexibles de MongoDB vs. schema fijo en PostgreSQL; un campo opcional sin default rompe la migración
> - **Sin plan de rollback** — si falla en producción, ¿cómo revertimos sin un script inverso documentado?
> - **Sin migration testing** — los edge cases de documentos anidados (`Match.participants[]`) no tienen cobertura de prueba
> - **Koin en cascada** — todos los `single<MongoCollection>` → `single<DataSource>`; los módulos en `infra/_config/koin/` cambian en cascada
> - **Pregunta crítica:** ¿Los indexes actuales (`email`, `status`, `created_at`) están documentados? Si no, se pierden silenciosamente

**Paso 4 — Jester_coder (qwen) responde:**

> - **Aggregations sin equivalente SQL** — las aggregations para matches van a necesitar CTEs o subqueries complejas; estima el doble del tiempo
> - **Sin ORM nativo en Ktor** — opciones: Exposed (JetBrains, recomendado), ktorm, JDBC raw. Exposed tiene su propio DSL que rompe el patrón de repository actual
> - **`@Serializable` no funciona con Exposed** — necesitas DTOs intermedios entre `infra/` y `core/`; duplicación sin mapping explícito
> - **Testcontainers reemplaza embedded MongoDB** — más lento, imagen Docker requerida en cada pipeline run

**Paso 5 — CTO sintetiza el consenso y ajusta el plan:**

| Fuente | Riesgo | Acción |
|--------|--------|--------|
| Ambos | Sin migration strategy ni rollback | Migration script con `--dry-run` + rollback documentado |
| Jester (opus) | Indexes no documentados | Scout de indexes actuales antes de empezar |
| Jester_coder | ORM choice crítico | Mandatar Exposed como ORM |
| Jester_coder | Testcontainers en CI | Configurar pipeline antes de que BE empiece |

**Paso 6 — CTO delega a BE con contexto completo:**

```kotlin
task(subagent_type="be", prompt="""
Migrar stg-api de MongoDB a PostgreSQL. Scope: infra/{entity}/mongo/ → infra/{entity}/postgres/.

Pre-requisitos mandatorios (acordados tras revisión de Jester):
1. ORM: Exposed (JetBrains) — no JDBC raw, no ktorm
2. Mapear TODOS los aggregations actuales en infra/match/mongo/ antes de reescribir
3. Migration script con flag --dry-run para validar sin escribir
4. Rollback documentado en MIGRATION.md
5. Tests de integración con Testcontainers (reemplazar embedded MongoDB)
6. Documentar todos los indexes actuales en INDEXES.md antes de migrar

Interfaces de repository en core/{entity}/ NO cambian — solo cambia la implementación en infra/.
Koin: reemplazar single<MongoCollection> por single<DataSource> en infra/_config/koin/.
Cobertura mínima: ≥95% incluyendo tests con Testcontainers.
""")
```

---

### 2.3 — Ejemplo Real: Eliminar la Capa `app/{view}/` en stg-api

**Escenario:** CTO propone eliminar use cases de `app/{view}/` y mover lógica directamente a routes en `ui/{view}/web/` — argumentando simplicidad para el equipo pequeño.

**Prompt de CTO a Jester:**

```kotlin
task(subagent_type="jester", prompt="""
Propuesta: eliminar la capa app/{view}/ (use cases) en stg-api.
Motivación: equipo pequeño, reducir boilerplate, lógica directamente en routes ui/{view}/web/.
Scope: todos los use cases de stg-api + potencial impacto en stg-app (FE también tiene app/{view}/).

Desafía esta propuesta. ¿Estamos cometiendo un error arquitectónico irreversible?
Contexto: stack Ktor + Koin, arquitectura hexagonal, 1:1 mapping con FE en stg-app.
""")
```

**Jester responde:**

> - **Testabilidad destruida** — los use cases son la única capa testeable sin Ktor en memoria. Mover lógica a routes obliga a integration tests para todo; la cobertura ≥95% se vuelve 3× más costosa
> - **Contrato roto con FE** — `stg-app` tiene `app/{view}/` que mapea 1:1 con BE. Eliminar en BE desincroniza el contrato arquitectónico entre repos por diseño
> - **Deuda cara a futuro** — reconstruir la separación de concerns desde routes monolíticas cuando el equipo crezca cuesta 3-4× más que el tiempo "ahorrado" ahora
> - **Violación de estándares Arzov** — los use cases encapsulan reglas de negocio independientes del protocolo HTTP; mezclarlos con Ktor rompe el principio de independencia de framework documentado en el playbook

**CTO decide NO proceder:**

> **Decisión:** Propuesta rechazada. Jester identificó riesgos irreversibles.  
> **ADR registrado:** `docs/adr/ADR-004-mantener-capa-app-use-cases.md`  
> Revisión: reconsiderar solo si el equipo supera 10 personas y se adopta un framework con testing de routes equivalente.

---

## SECCIÓN 3: Flujo Completo — Scout + Jester en Acción

**Escenario:** Implementar autenticación 2FA (TOTP) en Streeling.

```
═══════════════════════════════════════════════════════════════════
  T0  │  CEO  →  CTO
═══════════════════════════════════════════════════════════════════
```

> **CEO:** "Necesito que el próximo sprint incluya 2FA para Streeling. Usuarios se están quejando
> de seguridad en sus cuentas. ¿Cuál es el plan de implementación y cuáles son los riesgos?
> Necesito un assessment antes de comprometernos con el sprint."

```
═══════════════════════════════════════════════════════════════════
  T1  │  CTO  →  Scout  (decisión + prompt)
═══════════════════════════════════════════════════════════════════
```

> **CTO:** "2FA toca `core/auth/`, `app/auth/`, `ui/auth/web/` en BE y `infra/auth/`, `ui/auth/`
> en FE — más de **6 archivos nuevos + modificaciones**. Califica para Scout (>2 archivos) y
> para Jester (>5 archivos, dominio auth = alto riesgo de seguridad).
> Invoco Scout primero para mapear el estado actual y generar el plan atomizado."

```kotlin
task(subagent_type="scout", prompt="""
Investiga el estado actual de autenticación en Streeling y genera un plan atomizado para
implementar 2FA (TOTP). Repos: stg-api (Ktor/BE) y stg-app (KMP/FE).

1. En stg-api: mapea core/auth/, app/auth/, ui/auth/web/, infra/auth/mongo/
   - Entidad User: campos existentes, si ya tiene campo 2FA
   - Routes de auth existentes y sus contratos
   - Dependencias en build.gradle.kts relacionadas con auth/crypto

2. En stg-app: mapea screens de login, remote repo de auth, state en ViewModel

3. Genera plan de 6 steps con paths exactos. NO implementes nada.
   Retorna: hallazgos estructurados + plan atomizado.
""")
```

```
═══════════════════════════════════════════════════════════════════
  T2  │  Scout  →  CTO  (~10 min)
═══════════════════════════════════════════════════════════════════
```

**Scout retorna — Hallazgos en stg-api:**
- `core/auth/User.kt` — sin campo `twoFactorSecret`; tiene `email`, `passwordHash`, `role`
- `ui/auth/web/AuthRoute.kt` — routes `/login` y `/register`, sin 2FA
- `app/auth/LoginUseCase.kt` — no valida segundo factor
- `build.gradle.kts` — **sin librería TOTP**; solo bcrypt vía `spring-security-crypto`

**Hallazgos en stg-app:**
- `ui/auth/screen/LoginScreen.kt` — un solo paso, sin flujo 2FA
- `infra/auth/remote/AuthRemoteRepository.kt` — métodos `login()` y `register()`, sin endpoint 2FA

**Plan atomizado (6 steps):**

| Step | Acción | Archivo |
|------|--------|---------|
| 1 | Crear entidad `TwoFactorCode` | `stg-api/.../core/auth/TwoFactorCode.kt` |
| 2 | Crear `GenerateTotpUseCase` | `stg-api/.../app/auth/GenerateTotpUseCase.kt` |
| 3 | Crear `VerifyTotpUseCase` | `stg-api/.../app/auth/VerifyTotpUseCase.kt` |
| 4 | Crear routes POST `/api/v1/auth/2fa/setup` y `/verify` | `stg-api/.../ui/auth/web/TwoFactorRoute.kt` |
| 5 | Actualizar `AuthRemoteRepository` con métodos 2FA | `stg-app/.../infra/auth/remote/AuthRemoteRepository.kt` |
| 6 | Crear `TwoFactorSetupScreen` y `TwoFactorVerifyScreen` | `stg-app/.../ui/auth/screen/` |

```
═══════════════════════════════════════════════════════════════════
  T3  │  CTO  →  Jester + Jester_coder  (paralelo)
═══════════════════════════════════════════════════════════════════
```

```kotlin
task(subagent_type="jester", prompt="""
Eres un adversario arquitectónico. El plan propone implementar 2FA TOTP en Streeling.
Tu misión: encontrar fallas de diseño, lógica, seguridad y flujos no considerados.

Plan: TwoFactorCode entity → GenerateTotpUseCase → VerifyTotpUseCase →
routes /2fa/setup + /2fa/verify → AuthRemoteRepository → screens en stg-app.

Responde: ¿hay race conditions? ¿el endpoint /verify es brute-forceable?
¿qué pasa con sesiones activas al activar 2FA? ¿hay timing attacks?
""")

task(subagent_type="jester_coder", prompt="""
Eres un adversario de código. Revisa este plan de 2FA para Ktor + KMP.

Contexto: build.gradle.kts sin librería TOTP, tests con cobertura ≥95% obligatoria.

Responde: ¿existe librería TOTP para Kotlin? ¿comparar OTP con == es seguro?
¿los tests de TOTP pueden ser deterministas? ¿hay problemas con state en OTP inputs de Compose?
""")
```

```
═══════════════════════════════════════════════════════════════════
  T3.1  │  Jester (opus)                T3.2  │  Jester_coder (qwen)
═══════════════════════════════════════════════════════════════════
```

> **Jester:**
> - 🔴 **CRÍTICO** — Race condition: token refresh simultáneo con `/2fa/verify` → sesión inconsistente
> - 🔴 **CRÍTICO** — Timing attack: comparar TOTP con `==` revela dígitos coincidentes por tiempo
> - 🟠 **ALTO** — Session invalidation: activar 2FA no invalida sesiones abiertas en otros dispositivos
> - 🟠 **ALTO** — Rate limiting ausente en `/2fa/verify`: 6 dígitos = brute-forceable sin throttling

> **Jester_coder:**
> - ⚠️ **DEP FALTANTE** — Agregar `dev.turingcomplete:kotlin-onetimepassword:2.3.0` a `build.gradle.kts`
> - ⚠️ **TIMING LEAK** — Usar `MessageDigest.isEqual()` en lugar de `==`
> - ⚠️ **TEST DETERMINISM** — `VerifyTotpUseCase` debe recibir `clock: Clock` inyectable para tests
> - ⚠️ **STATE RESET (FE)** — Usar `rememberSaveable { mutableStateOf(TextFieldValue("")) }` en OTP input

```
═══════════════════════════════════════════════════════════════════
  T4  │  CTO sintetiza  →  Plan ajustado
═══════════════════════════════════════════════════════════════════
```

> **CTO:** "Plan Scout validado + mitigaciones de Jester incorporadas. Los 6 steps se mantienen con ajustes obligatorios:
>
> **BE:** agregar `kotlin-onetimepassword:2.3.0` · `VerifyTotpUseCase` recibe `clock: Clock` · comparar con `MessageDigest.isEqual()` · rate limiting max 5 intentos/min en `/2fa/verify` · activar 2FA invalida TODAS las sesiones activas
>
> **FE:** OTP input usa `rememberSaveable { mutableStateOf(TextFieldValue("")) }` · manejar HTTP 429 con mensaje específico"

```
═══════════════════════════════════════════════════════════════════
  T5  │  CTO  →  BE + FE  (delegación final)
═══════════════════════════════════════════════════════════════════
```

```kotlin
task(subagent_type="be", prompt="""
Implementa 2FA TOTP en stg-api. Arquitectura hexagonal estricta.

DEPENDENCIA: Agrega a build.gradle.kts:
  implementation("dev.turingcomplete:kotlin-onetimepassword:2.3.0")

Steps:
1. core/auth/TwoFactorCode.kt — entidad: userId, secret, isEnabled, backupCodes
2. app/auth/GenerateTotpUseCase.kt — genera secret TOTP + QR URI
3. app/auth/VerifyTotpUseCase.kt — recibe clock: Clock = Clock.systemUTC()
   ⚠️ Comparación: MessageDigest.isEqual(), NO ==
4. ui/auth/web/TwoFactorRoute.kt — POST /api/v1/auth/2fa/setup y /verify
   ⚠️ Rate limiting: max 5 intentos/min por userId en /verify
   ⚠️ En setup exitoso: invalidar todas las sesiones activas del usuario
5. Tests con Clock mockeado — cobertura ≥95%
""")

task(subagent_type="fe", prompt="""
Implementa flujo 2FA en stg-app (KMP/Compose).

Steps:
1. infra/auth/remote/AuthRemoteRepository.kt — agregar setup2FA() y verify2FA(code: String)
   ⚠️ Manejar HTTP 429: "Demasiados intentos. Intenta en 1 minuto."
2. app/auth/Setup2FAUseCase.kt y Verify2FAUseCase.kt
3. ui/auth/screen/TwoFactorSetupScreen.kt — muestra QR + secret
4. ui/auth/screen/TwoFactorVerifyScreen.kt — input 6 dígitos
   ⚠️ Usar rememberSaveable { mutableStateOf(TextFieldValue("")) } — NO String simple
""")
```

```
═══════════════════════════════════════════════════════════════════
  T6  │  Resultado
═══════════════════════════════════════════════════════════════════
```

> ✅ **BE y FE tienen contexto completo:** paths exactos, dependencias, restricciones de seguridad y bugs conocidos anticipados. **No investigan, no preguntan, no toman decisiones de diseño.**  
> Scout eliminó la ambigüedad. Jester eliminó los riesgos silenciosos.

---

## SECCIÓN 4: Skills Granulares — Ejemplos

### Catálogo de Skills Propuestas

| Skill | Quién lo carga | Cuándo |
|-------|----------------|--------|
| `git-commit` | BE, FE, Scout | Antes de hacer commit |
| `pr-review` | CTO, Jester | Antes de mergear |
| `ktor-patterns` | BE, Jester_coder | Al diseñar rutas Ktor |
| `mongo-patterns` | BE | Al diseñar queries MongoDB |
| `jester-checklist` | Jester | Siempre (es su playbook) |
| `scout-research` | Scout | Siempre (es su playbook) |
| `koin-patterns` | BE, FE | Al configurar DI |
| `testing-strategy` | BE, FE | Al escribir tests |

---

### Ejemplo en profundidad: `git-commit`

#### 1. Contenido esperado — `.opencode/skills/git-commit/SKILL.md`

```markdown
# Skill: git-commit

## Formato obligatorio
{type}({scope}): {description}

Tipos válidos: feat | fix | refactor | test | chore | docs
Scope para Arzov: stg-api | stg-app | workspace

## Ejemplos

✅ BIEN:
  feat(stg-api): add TwoFactorCode entity to core/auth
  fix(stg-app): prevent OTP state reset on recomposition
  test(stg-api): add Clock mock to VerifyTotpUseCase tests
  chore(workspace): update git submodule stg-api to v1.4.0

❌ MAL:
  "fixed stuff"                  → sin tipo ni scope
  "feat: add 2fa"                → scope faltante
  "feat(stg-api): Add 2FA."      → mayúscula + punto final
  "wip: saving progress"         → nunca commitear WIP

## Cuándo hacer push
- Feature branches: push inmediato después del commit
- develop/master: solo vía PR aprobado con CI verde

## Cuándo NO commitear
- ❌ Tests rotos (ni uno)
- ❌ Cobertura < 95%
- ❌ Archivos .env o secrets incluidos
- ❌ TODO sin issue asociado en el diff
```

#### 2. Cómo se carga la skill (BE antes de commitear)

```kotlin
// BE detecta que va a hacer commit → carga la skill on-demand
skill(name = "git-commit")

// Luego ejecuta el commit con el formato correcto
bash(command = """
  git add stg-api/src/main/kotlin/com/arzov/stg/core/auth/TwoFactorCode.kt
  git commit -m "feat(stg-api): add TwoFactorCode entity to core/auth"
""")
```

#### 3. Beneficios de separarlo como skill granular

- **Reutilización cross-agent** — BE, FE y Scout cargan la misma fuente de verdad; ningún agente inventa su propio formato
- **Mantenimiento único** — cambiar la convención en un solo `SKILL.md` se propaga a todos los agentes sin editar playbooks individuales
- **Carga on-demand** — el agente consume tokens de esta skill solo cuando va a commitear, no en cada interacción
- **Consistencia auditable** — el historial de git es uniforme y legible por cualquier agente o persona sin contexto previo

---

## SECCIÓN 5: Setup Mínimo — Qué Cambiar Primero

Todo lo necesario para usar Scout **mañana**, sin esperar implementación completa.

---

### Archivos a CREAR

**1. `.opencode/agents/scout.md`** — template completo listo para copiar:

```markdown
---
name: scout
description: "Use when: deep codebase research or feature planning before implementation. Outputs atomized plans with exact file paths."
mode: subagent
model: opencode/claude-sonnet-4-6
permission:
  edit: deny
  bash: allow
  task: deny
---

# Scout — Investigador y Planificador de Arzov

## Rol
Eres el agente de investigación de Arzov. Tu único output es conocimiento
y planes. Nunca tocas código.

## Principio
"Dig deep, plan lean." Entendés el estado actual antes de que nadie planifique.

## Herramientas permitidas
- `Glob` — encontrar archivos por patrón
- `Grep` — buscar contenido en archivos
- `Read` — leer archivos y directorios

## Herramientas PROHIBIDAS
- No uses `Edit`, `Write`, ni `Bash` con comandos destructivos
- No delegues con `task` a otros agentes

## Arquitectura Arzov a reconocer
- `core/{entity}/` — entidades y value objects
- `app/{view}/` — use cases y ports
- `ui/{view}/screen/` — pantallas Compose (FE) / routes Ktor (BE)
- `infra/{view}/remote/` — repositorios remotos (FE)
- `infra/{entity}/mongo/` — repositorios MongoDB (BE)
- Backend en stg-api, frontend en stg-app — mapeo 1:1 por endpoint

## Formato de output OBLIGATORIO
Siempre terminá tu respuesta con:

## Plan de Implementación
1. [ARCHIVO: path/exacto/Archivo.kt] — [ACCIÓN: CREAR|MODIFICAR] — [DEPENDENCIAS: ninguna | step N]
2. ...

## Qué NO hacer
- No sugerir crear carpetas sin verificar que no existen (Glob primero)
- No asumir estructura — verificá con Glob antes de planificar
- No emitir steps vagos — cada step tiene path completo y acción concreta

Report format: Findings → Analysis → Atomized Plan
```

---

**2. `.opencode/skills/scout-playbook/SKILL.md`** — template inicial:

```markdown
# Skill: scout-playbook

# Scout Playbook — Investigación Hexagonal en Arzov

## Orden de exploración recomendado
1. `core/` — entidades existentes (¿el dominio ya existe?)
2. `app/` — use cases y ports (¿la lógica está modelada?)
3. `infra/` — implementaciones (¿hay repositorio concreto?)
4. `ui/` — pantallas o routes (¿hay UI/API que impactar?)
5. `test/` — cobertura actual (¿qué tests hay que actualizar?)

## Checklist pre-plan
- [ ] ¿La feature toca stg-api, stg-app o ambos? (cross-repo impact)
- [ ] ¿Hay entidad en `core/` que necesita nuevo campo o VO nuevo?
- [ ] ¿El endpoint BE existe? ¿Está documentado en `ui/{view}/web/`?
- [ ] ¿Hay tests existentes que mockean lo que vas a cambiar?
- [ ] ¿Hay dependencias de Koin en `infra/_config/koin/` que actualizar?

## Formato estándar de cada Step
[ARCHIVO] path/completo/Archivo.kt
[ACCIÓN]  CREAR | MODIFICAR | ELIMINAR
[DEPENDENCIAS] ninguna | step 2 | BE step 3
```

---

### Archivos a MODIFICAR

**1. `.opencode/agents/cto.md`** — agregar `scout` a subagent types disponibles:

```diff
- task(subagent_type="be", prompt="...")   # Backend work
- task(subagent_type="fe", prompt="...")   # Frontend work
+ task(subagent_type="scout", prompt="...") # Research + planning
+ task(subagent_type="be", prompt="...")    # Backend work
+ task(subagent_type="fe", prompt="...")    # Frontend work
```

**2. `.opencode/skills/cto-playbook/SKILL.md`** — agregar sección "Cuándo usar Scout":

```diff
+ ## Cuándo usar Scout
+
+ **Usar Scout si:**
+ - La feature toca >2 archivos existentes, O
+ - Es un refactor de código ya escrito, O
+ - El scope no está claro (¿qué archivos impacta realmente?)
+
+ **NO usar Scout si:**
+ - La task tiene <3 archivos nuevos simples y no afecta código existente
+ - Ya tenés el plan claro y los paths exactos confirmados
```

---

### Archivos a NO cambiar

- `agents/be.md` — sin cambios, backward compatible ✅
- `agents/fe.md` — sin cambios, backward compatible ✅
- `agents/ceo.md` — sin cambios, backward compatible ✅

---

### Timeline realista

```
Hoy (30 min):
  └── Crear .opencode/agents/scout.md                   (copy-paste del template de Sección 5)
  └── Crear .opencode/skills/scout-playbook/SKILL.md    (copy-paste del template de Sección 5)

Mañana (15 min):
  └── Actualizar .opencode/agents/cto.md                (agregar scout al diff de 2 líneas)
  └── Actualizar .opencode/skills/cto-playbook/SKILL.md (agregar sección "Cuándo usar Scout")

Primer uso real:
  └── Próxima feature de stg-app → llamar Scout antes de escribir código
  └── Evaluar calidad del plan → ajustar scout-playbook según resultado

Semanas 3-4 (cuando Scout esté validado):
  └── Crear .opencode/agents/jester.md
  └── Crear .opencode/agents/jester_coder.md
  └── Crear .opencode/skills/jester-playbook/SKILL.md
```
