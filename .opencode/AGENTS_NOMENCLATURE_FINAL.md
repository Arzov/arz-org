# AGENTS NOMENCLATURE — Arzov (Final)

> **Propósito:** Convención oficial de nomenclatura para todos los agentes del sistema multi-agente de Arzov.  
> **Autor:** CTO · **Fecha:** 2026-04-29 · **Versión:** v4 — Asignación de modelos por función (CEO)  
> **Estado:** PENDIENTE APROBACIÓN FINAL de Franco  
> **Lectura:** ~9 minutos

---

## Historial de Decisiones

| Versión | Cambio principal | Origen |
|:-------:|:----------------|:------:|
| v1 | Nomenclatura base (`tec-be`, `tec-fe`, `org-scout`, `tec-jester`) | CTO |
| v2 | `tch` en lugar de `tec`; rol base `tch-dev-be/fe`; nombres funcionales (`analyzer`, `auditor`) | CEO |
| v3 | `tch-dev-be` + `tch-dev-fe` → UN SOLO `tch-developer` | CEO |
| **v4** | **Asignación de modelos por función: grok para planificadores, sonnet para codificadores** | **CEO** |

---

## SECCIÓN 1: Siglas Oficiales por Departamento

Criterio vigente (desde v2): **concisión sobre pronunciabilidad**. Las siglas son identificadores escritos, no tokens de voz.

| Departamento | Sigla Oficial | Nota |
|:-------------|:-------------:|:-----|
| Design       | `dsg`         | Diseño |
| Finance      | `fin`         | Finanzas |
| Growth       | `grw`         | Crecimiento |
| Legal        | `leg`         | Legal |
| Strategy     | `sty`         | Estrategia |
| Tech         | `tch`         | Tecnología |
| *Transversal* | `org`        | Organization — agentes globales |

> **Nota CTO:** `core/` (referencia compartida) mantiene su nombre sin prefijo — es material de referencia global, no una skill de agente específico.

---

## SECCIÓN 2: Rol "Developer" Simplificado — Decisión Final CEO

### El cambio (v2 → v3)

En v2 existían cuatro variantes del developer: `tch-dev-be`, `tch-dev-be-fast`, `tch-dev-fe`, `tch-dev-fe-fast`. En v3 se colapsan en **DOS** agentes únicos:

```
tch-developer       ← Developer full-stack (sonnet-4-6)  ✅ sin cambio en v4
tch-developer-fast  ← Developer simple (haiku-4-5)       ✅ sin cambio en v4
```

### Justificación

1. **Un único rol de codificación:** El agente es "developer". La especialización (BE, FE, full-stack) se especifica en el **prompt**, no en el **nombre del agente**. El nombre del agente responde "¿qué tipo de agente es?" — la respuesta es "developer". El prompt responde "¿qué debe hacer?" — ahí va el contexto técnico.

2. **Menos fragmentación:** v2 tenía 4 variantes del developer. v3 tiene 2. Menos archivos, menos playbooks, menos superficie de mantenimiento.

3. **Variante única:** `-fast` para tareas simples con haiku. No se necesita `-be-fast` y `-fe-fast` por separado — la economía del modelo no depende de si el código es backend o frontend.

4. **El prompt es el contexto, no el nombre:** `task(subagent_type="tch-developer", prompt="Implementa POST /users en stg-api")` es suficientemente explícito. No aporta nada llamar al agente `tch-developer-be`.

### Trade-off: Especialización vs. Simplificación

| Criterio | `tch-dev-be/fe` (v2) | `tch-developer` (v3 final) |
|:---------|:--------------------:|:--------------------------:|
| Separación explícita en nombre | ✅ Clara | ❌ No aplica |
| Número de archivos de agente | 4 variantes | ✅ 2 variantes |
| Contexto de la tarea | En el nombre | ✅ En el prompt |
| Mantenimiento de playbooks | 2 playbooks separados | ✅ 1 playbook unificado |
| Escalabilidad (full-stack) | 🟡 ¿Qué tipo invoco? | ✅ Siempre `tch-developer` |

> **Posición CTO:** La simplificación es correcta. El developer skills carga dinámicamente los patrones relevantes (BE o FE) según el contexto del prompt, no según el nombre del agente. La granularidad se mantiene en las **skills**, no en los agentes.

---

## SECCIÓN 3: Nombres Funcionales — Analyzer y Auditor

Sin cambios respecto a v2. Documentado aquí como referencia.

### `org-analyzer` (antes: `scout`)

Función: analiza el codebase, genera un plan atomizado de implementación.  
Prefijo `org-`: agnóstico de stack — puede analizar repos de cualquier departamento.  
Modelo: ~~sonnet-4-6~~ → **grok-code** (planificador — razonamiento + detección de edge cases).

### `tch-auditor` (antes: `jester`)

Función: audita decisiones arquitectónicas de forma adversarial.  
Prefijo `tch-`: opera sobre decisiones de arquitectura técnica específicamente.  
Modelo: ~~opus-4-5~~ → **grok-code** (planificador — razonamiento profundo adversarial).

### `tch-auditor-coder` (antes: `jester_coder`)

Función: audita código concreto (diffs, PRs, implementaciones).  
Modelo: ~~qwen3-coder-480b~~ → **sonnet-4-6** (codificador — comprensión y evaluación de código concreto).

---

## SECCIÓN 4: Mapeo Completo Final

### Tabla maestra (v1 → v2 → v3 → v4)

| Nombre Original | Nombre v2 | Nombre v3 | **Modelo v4 (Final)** | Modelo Anterior | Tipo |
|:---------------|:---------:|:---------:|:---------------------:|:---------------:|:----:|
| `ceo` | `org-ceo` | `org-ceo` | **grok-code** | haiku-4-5 | primary |
| `cto` | `tch-cto` | `tch-cto` | **grok-code** | sonnet-4-6 | primary |
| `scout` | `org-analyzer` | `org-analyzer` | **grok-code** | sonnet-4-6 | subagent |
| `be` | `tch-dev-be` | `tch-developer` ← unificado | **sonnet-4-6** ✅ | sonnet-4-6 | subagent |
| `fe` | `tch-dev-fe` | `tch-developer` ← unificado | **sonnet-4-6** ✅ | sonnet-4-6 | subagent |
| `be_fast` | `tch-dev-be-fast` | `tch-developer-fast` ← unificado | **haiku-4-5** ✅ | haiku-4-5 | subagent |
| `fe_fast` | `tch-dev-fe-fast` | `tch-developer-fast` ← unificado | **haiku-4-5** ✅ | haiku-4-5 | subagent |
| `jester` | `tch-auditor` | `tch-auditor` | **grok-code** | opus-4-5 | subagent |
| `jester_coder` | `tch-auditor-coder` | `tch-auditor-coder` | **sonnet-4-6** | qwen3-coder-480b | subagent |
| `cto_review` | `tch-cto-review` | `tch-cto-review` | **grok-code** | opus-4-5 | subagent |

### 4.1 Justificación de Asignación de Modelos (v4)

#### Principio rector: Separation of Concerns — Thinking vs. Coding

La asignación de modelos sigue la misma lógica que la arquitectura hexagonal: cada capa tiene una responsabilidad única. Un agente no debería usar el mismo modelo independientemente de si su función principal es **razonar** o **generar código**.

#### Grok para "pensadores"

`grok-code` se asigna a agentes cuya función principal es razonamiento, planificación y detección de problemas:

| Agente | Por qué grok |
|:-------|:------------|
| `org-ceo` | Orquesta decisiones estratégicas — requiere razonamiento de alto nivel, coherencia entre conversaciones largas y evaluación de trade-offs |
| `org-analyzer` | Analiza codebases completos, detecta dependencias ocultas, genera planes atomizados — requiere razonamiento multi-step sobre contextos grandes |
| `tch-cto` | Diseña arquitecturas, evalúa riesgos técnicos, coordina entre agentes — más planificación que generación de código |
| `tch-auditor` | Audita adversarialmente decisiones técnicas — requiere razonamiento profundo para encontrar fallas de diseño que no son obvias |
| `tch-cto-review` | Revisión arquitectónica read-only — evalúa correctness sistémica, no genera código |

> Grok supera a otros modelos en razonamiento extendido, detección de edge cases y coherencia en contextos de análisis complejos.

#### Sonnet para "codificadores"

`sonnet-4-6` se asigna a agentes cuya función principal es generar, leer o evaluar código concreto:

| Agente | Por qué sonnet |
|:-------|:--------------|
| `tch-developer` | Generación de código BE/FE/full-stack — sonnet está optimizado para code generation y comprensión de patrones de implementación |
| `tch-auditor-coder` | Audita diffs y PRs concretos — el trabajo es leer y evaluar código real, no razonar sobre arquitectura abstracta; sonnet es suficiente y más consistente con `tch-developer` |

> Nota sobre `tch-auditor-coder`: se descarta `qwen3-coder-480b` en favor de `sonnet-4-6` por consistencia del stack. Qwen es un modelo de nicho; mantener el stack en grok/sonnet/haiku reduce la superficie de dependencias y simplifica la política de modelos.

#### Haiku para "velocidad"

`haiku-4-5` se mantiene en `tch-developer-fast` para tareas de codificación simples donde la velocidad y el costo son prioritarios sobre la profundidad del razonamiento.

---

### Agentes futuros (nomenclatura v3, pendientes de crear)

| Nombre | Prefijo | Modelo | Descripción |
|:-------|:-------:|:------:|:-----------|
| `dsg-ux` | `dsg` | — | UX/UI specialist |
| `fin-analyst` | `fin` | — | Financial analysis |
| `grw-mkt` | `grw` | — | Marketing agent |
| `leg-reviewer` | `leg` | — | Contract/compliance review |
| `sty-advisor` | `sty` | — | Strategic planning |

---

## SECCIÓN 5: Estructura de Directorios Final

```
.opencode/
├── agents/
│   ├── org-ceo.md               ← Transversal: orchestrator estratégico
│   ├── org-analyzer.md          ← Transversal: análisis + planificación (antes scout)
│   ├── tch-cto.md               ← Tech: arquitectura + coordinación técnica
│   ├── tch-developer.md         ← Tech: ÚNICO agente de codificación (sonnet)
│   ├── tch-developer-fast.md    ← Tech: codificación simple (haiku)
│   ├── tch-auditor.md           ← Tech: auditor arquitectónico adversarial (grok-code)
│   ├── tch-auditor-coder.md     ← Tech: auditor de código (sonnet-4-6)
│   └── tch-cto-review.md        ← Tech: revisión arquitectónica (grok-code, read-only)
│
│       ── FUTURO: otros departamentos ──
│   ├── dsg-ux.md
│   ├── fin-analyst.md
│   ├── grw-mkt.md
│   ├── leg-reviewer.md
│   └── sty-advisor.md
│
├── skills/
│   ├── core/                    ← Referencia compartida (sin prefijo, sin cambios)
│   │   └── references/
│   │       ├── standards.md
│   │       ├── hexagon-architecture.md
│   │       └── gitflow-guide.md
│   │
│   ├── org-ceo-playbook/        ← Antes: ceo-playbook/
│   ├── org-analyzer-playbook/   ← NUEVO (antes: inexistente)
│   ├── tch-cto-playbook/        ← Antes: cto-playbook/
│   ├── tch-developer-playbook/  ← ÚNICO playbook de codificación (antes: be-playbook/ + fe-playbook/)
│   ├── tch-auditor-playbook/    ← NUEVO (antes: inexistente)
│   │
│   │   ── Skills granulares (cargadas dinámicamente por tch-developer) ──
│   ├── tch-ktor-patterns/       ← BE: Ktor routes, controllers, DTOs
│   ├── tch-mongo-patterns/      ← BE: MongoDB repositories, entities
│   ├── tch-compose-patterns/    ← FE: KMP/Compose UI, screens, components
│   ├── tch-koin-patterns/       ← BE+FE: Dependency injection
│   ├── tch-git-commit/          ← Shared: commit conventions
│   ├── tch-pr-review/           ← Shared: PR review process
│   └── tch-testing-strategy/    ← Shared: test coverage patterns
│
├── AGENTS.md
├── AGENTS_NOMENCLATURE.md           ← v1 (histórico)
├── AGENTS_NOMENCLATURE_REVISED.md   ← v2 (histórico)
├── AGENTS_NOMENCLATURE_FINAL.md     ← v3 (este documento, aprobación pendiente)
├── AGENT_ANALYSIS.md
└── AGENT_IMPROVEMENTS_SUMMARY.md
```

> **Nota sobre carga dinámica de skills:** `tch-developer-playbook` carga las skills granulares según el contexto de la tarea:
> - Tarea BE → carga `tch-ktor-patterns` y/o `tch-mongo-patterns`
> - Tarea FE → carga `tch-compose-patterns`
> - Tarea full-stack → carga ambas según lo que se esté implementando

---

## SECCIÓN 6: Tabla de Referencia Rápida Final

```
PREFIJOS DE DEPARTAMENTO (v3)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
dsg  →  Design
fin  →  Finance
grw  →  Growth
leg  →  Legal
org  →  Transversal (Organization)
sty  →  Strategy
tch  →  Tech

AGENTES FINALES (v4 — modelos actualizados)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
                                     FUNCIÓN          MODELO
org-ceo              orchestrator    planifica    →   grok-code
org-analyzer         análisis        planifica    →   grok-code
tch-cto              arquitectura    planifica    →   grok-code
tch-developer        codificación    codifica     →   sonnet-4-6   ← ÚNICO
tch-developer-fast   code simple     codifica     →   haiku-4-5
tch-auditor          arch audit      planifica    →   grok-code
tch-auditor-coder    code audit      codifica     →   sonnet-4-6
tch-cto-review       arch review     planifica    →   grok-code

REGLA DE MODELOS (v4)
━━━━━━━━━━━━━━━━━━━━━━━
Pensar / Planificar  →  grok-code
Codificar / Revisar  →  sonnet-4-6
Código simple/rápido →  haiku-4-5

CONVENCIÓN (FINAL)
━━━━━━━━━━━━━━━━━━━
{prefijo}-{rol}[-{variante}]
  prefijo   = 3 chars lowercase  (tch, dsg, grw, org...)
  rol       = función base       (ceo, cto, developer, auditor, analyzer)
  variante  = modificador        (fast, coder, review)   [opcional]

EJEMPLOS:
  tch-developer       = Tech → Developer (full-stack)
  tch-developer-fast  = Tech → Developer → Fast
  tch-auditor-coder   = Tech → Auditor → Coder variant
  org-analyzer        = Org → Analyzer (transversal)
```

---

## SECCIÓN 6.1: Nota de Presupuesto de Tokens (v4)

### Impacto estimado del cambio de modelos

| Agente | Modelo Anterior | Modelo v4 | Impacto en Costo |
|:-------|:---------------:|:---------:|:----------------:|
| `org-ceo` | haiku-4-5 | grok-code | 🔺 Mayor costo — el CEO orquesta poco pero con razonamiento profundo; el delta es aceptable dado el volumen bajo de invocaciones |
| `org-analyzer` | sonnet-4-6 | grok-code | 🔺 Ligero aumento — análisis de codebase usa contextos largos; grok puede ser más eficiente en tokens por resultado útil |
| `tch-cto` | sonnet-4-6 | grok-code | 🔺 Ligero aumento — arquitectura requiere razonamiento extendido; el costo se justifica por la reducción de errores de diseño |
| `tch-developer` | sonnet-4-6 | sonnet-4-6 | ✅ Sin cambio |
| `tch-developer-fast` | haiku-4-5 | haiku-4-5 | ✅ Sin cambio |
| `tch-auditor` | opus-4-5 | grok-code | 🔻 **Reducción de costo** — opus era el modelo más costoso; grok ofrece razonamiento comparable a menor precio |
| `tch-auditor-coder` | qwen3-coder-480b | sonnet-4-6 | 🔄 Neutral/menor — qwen es un modelo externo de nicho; sonnet es más predecible en costo dentro del stack oficial |
| `tch-cto-review` | opus-4-5 | grok-code | 🔻 **Reducción de costo** — mismo razonamiento que `tch-auditor`; opus reemplazado por grok |

### Conclusión de costo

El cambio neto del v4 es **neutro o favorable**:
- Las reducciones en `tch-auditor` y `tch-cto-review` (opus → grok) compensan los aumentos en `org-ceo`, `org-analyzer` y `tch-cto` (haiku/sonnet → grok).
- `tch-developer` y `tch-developer-fast` — los agentes de mayor volumen de invocaciones — **no cambian de modelo**, lo que protege el mayor driver de costo.
- La eliminación de `qwen3-coder-480b` consolida el stack en 3 modelos (`grok-code`, `sonnet-4-6`, `haiku-4-5`), simplificando la gestión de costos y la política de acceso.

> **Recomendación CTO:** Monitorizar el costo de `org-analyzer` en las primeras semanas post-migración, ya que es el agente con mayor consumo de tokens de entrada (contextos de codebase completos). Si el costo es significativo, evaluar si grok soporta context caching para análisis repetidos.

---

## SECCIÓN 7: Impacto de Cambios — Migración

### Archivos a renombrar/consolidar

| Archivo Actual | Acción | Archivo v3 Final |
|:--------------|:------:|:----------------|
| `agents/ceo.md` | Renombrar | `agents/org-ceo.md` |
| `agents/cto.md` | Renombrar | `agents/tch-cto.md` |
| `agents/be.md` | Consolidar | `agents/tch-developer.md` |
| `agents/fe.md` | ↳ (se consolida en el anterior) | — eliminado |
| `agents/be_fast.md` *(futuro)* | Consolidar | `agents/tch-developer-fast.md` |
| `agents/fe_fast.md` *(futuro)* | ↳ (se consolida en el anterior) | — eliminado |
| `skills/ceo-playbook/` | Renombrar directorio | `skills/org-ceo-playbook/` |
| `skills/cto-playbook/` | Renombrar directorio | `skills/tch-cto-playbook/` |
| `skills/be-playbook/` | Consolidar | `skills/tch-developer-playbook/` |
| `skills/fe-playbook/` | ↳ (se consolida en el anterior) | — eliminado |

### Archivos a crear (nuevos)

| Archivo | Descripción |
|:--------|:-----------|
| `agents/org-analyzer.md` | Antes: `scout` — análisis + planificación |
| `agents/tch-auditor.md` | Antes: `jester` — auditoría adversarial |
| `agents/tch-auditor-coder.md` | Antes: `jester_coder` — auditoría de código |
| `skills/org-analyzer-playbook/SKILL.md` | Playbook del analyzer |
| `skills/tch-auditor-playbook/SKILL.md` | Playbook del auditor |

### Referencias a actualizar en prompts y skills

| Archivo | Referencia actual | Referencia v3 final |
|:--------|:-----------------|:-------------------|
| `skills/*/SKILL.md` | `subagent_type="be"` | `subagent_type="tch-developer"` |
| `skills/*/SKILL.md` | `subagent_type="fe"` | `subagent_type="tch-developer"` |
| `skills/*/SKILL.md` | `subagent_type="cto"` | `subagent_type="tch-cto"` |
| Sistema prompt CTO | `task(subagent_type="be"...)` | `task(subagent_type="tch-developer"...)` |
| Sistema prompt CTO | `task(subagent_type="fe"...)` | `task(subagent_type="tch-developer"...)` |
| Sistema prompt CEO | `task(subagent_type="cto"...)` | `task(subagent_type="tch-cto"...)` |
| `AGENT_ANALYSIS.md` | Todos los nombres | Actualizar a v3 |
| `AGENT_IMPROVEMENTS_SUMMARY.md` | Checklist con nombres | Actualizar a v3 |
| `AGENTS.md` | Tabla completa | Actualizar a v3 |

### ¿Es un breaking change?

**Sí.** `opencode` resuelve agentes por nombre exacto en `subagent_type`. Un agente `"be"` y `"tch-developer"` son completamente distintos — no hay aliases.

**Estrategia:** Un único commit atómico con PR `chore: rename agents to v3 nomenclature (final)`.  
El commit incluye: renombrado de archivos → consolidación de playbooks → actualización de todas las referencias.

---

## SECCIÓN 8: Ejemplos de Uso (v3 Final)

### 8.1 CEO delegando a CTO

```python
task(subagent_type="tch-cto", prompt="Diseña la arquitectura para el módulo de pagos")
```

### 8.2 CTO delegando tarea Backend

```python
task(subagent_type="tch-developer", prompt="Implementa el endpoint POST /users en stg-api")
```

### 8.3 CTO delegando tarea Frontend

```python
task(subagent_type="tch-developer", prompt="Implementa la pantalla de login en stg-app")
```

### 8.4 CTO delegando tarea Full-stack

```python
# Un único agente que maneja ambas capas
task(subagent_type="tch-developer", prompt="Implementa el módulo de notificaciones: endpoint en stg-api y pantalla en stg-app")
```

### 8.5 CTO delegando tarea simple (haiku)

```python
# Backend simple
task(subagent_type="tch-developer-fast", prompt="Agrega validación de email en UserDTO")

# Frontend simple
task(subagent_type="tch-developer-fast", prompt="Ajusta el padding del componente CardItem")
```

### 8.6 CTO invocando Analyzer (antes de implementar)

```python
# Analyzer investiga el codebase y devuelve un plan atomizado
task(subagent_type="org-analyzer", prompt="Analiza stg-api y genera plan atomizado para agregar módulo de notificaciones push")
```

### 8.7 CTO activando Auditor (decisión riesgosa)

```python
# Auditor arquitectónico — razonamiento profundo (grok-code)
task(subagent_type="tch-auditor", prompt="Audita esta decisión: migrar de MongoDB a PostgreSQL en stg-api")

# Auditor de código — análisis concreto (sonnet-4-6)
task(subagent_type="tch-auditor-coder", prompt="Encuentra fallas en este diff de migración MongoDB → PostgreSQL")
```

### 8.8 Flujo completo: Analyzer → Developer → Auditor

```python
# Paso 1: Analyzer genera el plan
task(subagent_type="org-analyzer", prompt="Analiza stg-api. Plan para módulo de webhooks.")

# Paso 2 (con plan aprobado): Developer implementa (BE + FE en una sola invocación si aplica)
task(subagent_type="tch-developer", prompt="Implementa módulo de webhooks según el plan: [plan]")

# Paso 3 (opcional): Auditor valida antes de merge
task(subagent_type="tch-auditor", prompt="Audita el PR #42 del módulo de webhooks")
task(subagent_type="tch-auditor-coder", prompt="Revisa el código del PR #42")
```

---

## SECCIÓN 9: Decisiones Documentadas (v3)

### Por qué `tch-developer` y no `tch-dev-be`/`tch-dev-fe` (cambio v2 → v3)

En v2 el CTO argumentó que la variante `-be/-fe` en el nombre permitía escalar a futuro (`tch-dev-mob`, `tch-dev-ops`). El CEO revisa esta posición: **la especialización va en el prompt, no en el nombre del agente**. La escalabilidad se mantiene a través de skills granulares que el developer carga dinámicamente, no multiplicando agentes.

### Por qué `tch-developer` y no `tch-dev`

`developer` es el término completo, no una abreviatura. Los agentes de Arzov usan nombres de rol completos (`auditor`, `analyzer`, `ceo`, `cto`) — la consistencia favorece el término completo sobre la abreviatura.

### Por qué la variante es `-fast` y no `-lite`, `-simple`, `-quick`

`-fast` comunica exactamente lo relevante para el selector de agente: **velocidad/costo de respuesta**. Es el modificador más directo para "usa un modelo más económico porque la tarea es simple".

### Trade-offs documentados (v3)

| Trade-off | Elegido v3 | Descartado | Razón |
|:---------|:----------:|:----------:|:------|
| Especialización en nombre vs. en prompt | En prompt | En nombre | CEO: el nombre responde "¿qué eres?", el prompt responde "¿qué haces?" |
| 4 variantes developer vs. 2 variantes | 2 (`tch-developer`, `tch-developer-fast`) | 4 (`tch-dev-be`, `tch-dev-fe`, etc.) | Menos archivos, menos fragmentación, mismo poder expresivo |
| Playbooks separados BE/FE vs. unificado | Unificado con skills dinámicas | Dos playbooks separados | La granularidad vive en las skills, no en el playbook del agente |
| `tch-dev` (abreviatura) vs. `tch-developer` (completo) | Completo | Abreviatura | Consistencia con el resto del sistema (`auditor`, `analyzer`) |

### Trade-offs documentados (v4)

| Trade-off | Elegido v4 | Descartado | Razón |
|:---------|:----------:|:----------:|:------|
| Mismo modelo para todos los agentes vs. modelo por función | Por función (grok/sonnet/haiku) | Modelo único | Separation of concerns: thinking vs. coding → cada agente usa el modelo óptimo para su tarea |
| `qwen3-coder` para `tch-auditor-coder` vs. `sonnet` | sonnet-4-6 | qwen3-coder-480b | Consistencia del stack; auditoría de código ≠ generación de código; sonnet suficiente para comprensión/evaluación |
| `opus` para auditores vs. `grok` | grok-code | opus-4-5 | Grok ofrece razonamiento comparable con menor costo; simplifica el stack de 4 modelos a 3 |
| Modelo único de razonamiento vs. grok para pensadores | grok para planificadores | opus/sonnet indistinto | Grok superior en multi-step reasoning y detección de edge cases en contextos de análisis |

---

> **Próximo paso:** Franco revisa y aprueba este documento v4.  
> Con aprobación, CTO ejecuta la migración en un **commit atómico único** que incluye:
> 1. Renombrado/consolidación de archivos de agentes (v3 → mantenido)
> 2. Renombrado/consolidación de directorios de skills (v3 → mantenido)
> 3. Actualización de modelos en todos los archivos de agente (v4 → nuevo)
> 4. Actualización de todas las referencias internas y sistemas prompt
>
> **No se ejecuta ningún cambio hasta recibir aprobación explícita.**
