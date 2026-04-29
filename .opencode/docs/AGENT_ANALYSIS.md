# Agent System Analysis: opencode-agents vs Arzov

> **Fecha:** 2026-04-29  
> **Autor:** BE Agent (referenciado desde análisis de CTO)  
> **Fuente comparada:** https://github.com/wildwasser/opencode-agents/tree/main  
> **Propósito:** Análisis exhaustivo con hallazgos y recomendaciones concretas para evolucionar el sistema de agentes de Arzov

---

## Tabla de Contenidos

1. [Análisis Comparativo](#sección-1-análisis-comparativo)
2. [Hallazgos Clave](#sección-2-hallazgos-clave)
3. [Recomendaciones Concretas](#sección-3-recomendaciones-concretas)
4. [Recomendaciones de Modelos por Agente](#sección-4-recomendaciones-de-modelos-por-agente)
5. [Propuesta de Arquitectura Mejorada](#sección-5-propuesta-de-arquitectura-mejorada)
6. [Fase de Implementación Recomendada](#sección-6-fase-de-implementación-recomendada)

---

## SECCIÓN 1: Análisis Comparativo

### 1.1 Estructura de Agentes

| Dimensión | opencode-agents (wildwasser) | Arzov (actual) |
|-----------|------------------------------|----------------|
| **Agentes totales** | 7 (Oscar, Scout, Ivan, Jester x4 variantes) | 4 (CEO, CTO, BE, FE) |
| **Orquestador** | Oscar — pure delegator, nunca ejecuta | CEO — delega pero puede leer archivos ocasionalmente |
| **Investigación/Planificación** | Scout — agente dedicado | ❌ No existe |
| **Implementación** | Ivan — código, tests, git | BE + FE — especializados por stack |
| **Truth-Teller** | Jester (4 variantes con modelos distintos) | ❌ No existe |
| **Referencia técnica** | No tiene skill de referencia | Core skill (read-only reference material) |
| **Especialización de dominio** | Genérico (Python/cualquier stack) | Especializado (Ktor BE / KMP FE) |

### 1.2 Configuración y Modelos

| Dimensión | opencode-agents | Arzov |
|-----------|-----------------|-------|
| **Config central** | `opencode.json` con modelo por agente | `.opencode/agents/*.md` con frontmatter |
| **Modelo por agente** | ✅ Sí (Jester varía por variante) | ✅ Parcial (CEO=haiku, CTO+BE+FE=sonnet) |
| **Variantes de agente** | ✅ Sí (jester, jester_opus, jester_qwen, jester_grok) | ❌ No existe sistema de variantes |
| **Temperature control** | ✅ Sí (Jester corre a 0.8) | ❌ No está en las definiciones |
| **Default agent** | Oscar (orchestrator) | Ninguno definido explícitamente |
| **Agent disabled** | plan y build deshabilitados | N/A |

### 1.3 Sistema de Skills

| Dimensión | opencode-agents | Arzov |
|-----------|-----------------|-------|
| **Skills disponibles** | 10 (python-code-review, python-testing, python-venv, pr-review, git-commit, issue-triage, prompt-engineering, data-pipeline, ml-experiment, agent-tuning) | 5 (core, ceo-playbook, cto-playbook, be-playbook, fe-playbook) |
| **Propósito** | Módulos de conocimiento reutilizables cargados on-demand | core = referencia estática; playbooks = instrucciones del rol |
| **Reutilización cross-agent** | ✅ Cualquier agente con `skill: true` puede cargar cualquier skill | ❌ Cada playbook es exclusivo de su agente |
| **Granularidad** | Alta (pr-review separado de git-commit) | Baja (todo el contexto en un playbook monolítico) |
| **Skills de proceso** | ✅ git-commit, pr-review, issue-triage | ❌ No existen como skills separadas |

### 1.4 Flujo de Trabajo

| Dimensión | opencode-agents | Arzov |
|-----------|-----------------|-------|
| **Pattern** | Oscar → Scout → Jester (opcional) → Ivan → Done | CEO → CTO → BE/FE → Done |
| **Workflow rules** | Centralizados en AGENTS.md en sección `<workflow>` | Dispersos dentro de cada playbook |
| **Commit strategy** | Explícita: atomic commits, push inmediato, format estricto | Implícita en gitflow-guide.md |
| **Branch strategy** | Descrita en AGENTS.md | Documentada en gitflow-guide.md (referencia separada) |
| **Issue management** | Explícito: close inmediatamente, formato de comentario | No documentado en los agentes |
| **Paralelismo** | Documentado (Jester consensus pattern) | Documentado parcialmente en CTO playbook |

### 1.5 Patrones de Delegación

| Dimensión | opencode-agents | Arzov |
|-----------|-----------------|-------|
| **Orchestrator purity** | Oscar NUNCA ejecuta — ni lee archivos | CEO puede leer archivos estratégicos; CTO sí ejecuta |
| **Research separation** | Scout hace toda la investigación antes de implementar | CTO investiga + decide + delega (mezcla de roles) |
| **Quality gate** | Jester como gate adversarial para cambios riesgosos | No existe gate equivalente |
| **Consensus pattern** | Jester x3 modelos en paralelo para decisiones críticas | No existe |
| **Context efficiency** | Oscar stays lean gracias a subagents especializados | CEO + CTO acumulan contexto extenso |

---

## SECCIÓN 2: Hallazgos Clave

### Hallazgo 1: CEO como "Quasi-Orchestrator" vs Pure Orchestrator

**Descripción:**  
Oscar (opencode-agents) es un pure delegator — nunca lee archivos, nunca escribe código, nunca ejecuta bash. Su valor reside en que preserva contexto lean y delega toda carga computacional a subagentes.

El CEO de Arzov tiene `permission: edit: deny` y `bash: deny`, lo que es correcto. Sin embargo, el `task: allow` y el contexto del playbook sugieren que puede consumir contexto extenso al recibir reportes del CTO, lo que lo acerca más a un manager que a un pure orchestrator.

**Gap identificado:**  
El CEO de Arzov tiene restricciones correctas en tools, pero no tiene una separación explícita entre "síntesis estratégica" y "análisis técnico". El CTO mezcla investigación + arquitectura + delegación, algo que Scout maneja como rol dedicado en opencode-agents.

**Impacto:**  
- Sesiones de CEO acumulan más contexto del necesario
- No hay separación clara entre "entiendo el problema" y "diseño la solución"

---

### Hallazgo 2: Ausencia de Scout (Agente de Investigación)

**Descripción:**  
Scout en opencode-agents es el agente más subestimado pero más valioso: investiga codebase profundamente, comprende el estado actual, y crea planes de implementación atomizados antes de que Ivan toque una sola línea de código.

En Arzov, el CTO hace investigación + arquitectura + delegación en un solo agente. Esto genera:
1. Sesiones de CTO con context muy extenso (leer múltiples archivos + diseñar + planear)
2. BE/FE reciben prompts de CTO que pueden ser incompletos porque CTO no investigó lo suficiente
3. No hay separación entre "¿qué existe?" y "¿qué debería existir?"

**Archivos que Scout puede explorar independientemente:**
```
.opencode/skills/core/references/hexagon-architecture.md
.opencode/skills/core/references/gitflow-guide.md
Cualquier repo de Arzov (stg-api, stg-app, etc.)
```

**Impacto:**  
- BE/FE implementan con contexto incompleto → más ciclos de corrección
- CTO pierde contexto valioso en investigación que podría delegarse
- Incremento en tokens totales consumidos por sesión

---

### Hallazgo 3: Ausencia de Jester (Truth-Teller Adversarial)

**Descripción:**  
Jester corre a temperatura 0.8 intencionalmente — es un "wildcard oracle". Su rol es desafiar supuestos en decisiones riesgosas: refactors que tocan >5 archivos, cambios arquitectónicos, o cuando todo el equipo está de acuerdo demasiado rápido (señal de peligro).

En Arzov, no existe ningún mecanismo de challenge adversarial. El flujo es:  
`CEO → CTO → BE/FE → Done`  
No hay punto de fricción deliberada.

**Escenarios donde Jester sería valioso en Arzov:**
- Decisión de cambiar MongoDB por PostgreSQL en un proyecto
- Refactor de hexagonal architecture en múltiples repos
- Decisión de eliminar una capa (e.g., eliminar `app/{view}/` y mover lógica a `ui/`)
- Cambio en el patrón de Koin DI que afecta todos los módulos

**Impacto:**  
- Decisiones arquitectónicas riesgosas se aprueban sin challenge
- Bias de confirmación: CEO + CTO del mismo modelo, mismos supuestos
- Sin diversity de perspectivas para decisiones irreversibles

---

### Hallazgo 4: Sin Sistema de Variantes de Agente

**Descripción:**  
opencode-agents implementa el mismo prompt de Jester con 4 modelos diferentes:
- `jester` → Claude Opus (default)
- `jester_opus` → Claude Opus (explícito)
- `jester_qwen` → Qwen3 Coder 480B (especializado en código)
- `jester_grok` → Grok (perspectiva alternativa)

Arzov tiene modelo especificado por agente pero no tiene variantes. Todos los agentes implementadores (BE, FE) usan el mismo modelo `sonnet-4-6`. No hay manera de cambiar a un modelo más potente para una tarea específica sin modificar el archivo del agente.

**Casos de uso que se beneficiarían de variantes:**
- `be_fast` → haiku para tasks de CRUD simple
- `be_deep` → opus para diseño de domain model complejo
- `cto_review` → con permisos de solo lectura para auditoría

**Impacto:**  
- Costo innecesario cuando una tarea simple usa un modelo potente
- Sin flexibilidad para escalar calidad en decisiones críticas

---

### Hallazgo 5: Skills Monolíticas vs Granulares

**Descripción:**  
opencode-agents tiene 10 skills granulares, cada una con un propósito singular:
- `git-commit` — solo formato de commits
- `pr-review` — solo review de PRs
- `python-testing` — solo estrategia de testing

Arzov tiene 5 skills pero son mayoritariamente playbooks monolíticos por agente:
- `cto-playbook` contiene: constraints + delegation rules + repo creation + CI/CD tags + domain sync
- `be-playbook` contiene: tech stack + layer conventions + Ktor standards + MongoDB standards + testing

**Problema:**  
Un agente que necesita solo las convenciones de naming de Ktor carga TODO el be-playbook.  
No hay reutilización cross-agent: si FE necesita conocer las reglas de git-commit de BE, no puede cargarlo.

**Impacto:**  
- Context overhead por skills más grandes de lo necesario
- Cero reutilización de conocimiento entre roles
- Difícil mantener: cambiar reglas de git requiere actualizar múltiples playbooks

---

### Hallazgo 6: Workflow Rules Dispersas vs Centralizadas

**Descripción:**  
opencode-agents tiene una sección `<workflow>` en AGENTS.md que centraliza:
- Commit frequency y formato
- Branch workflow completo
- Issue management (cuándo cerrar, qué incluir en comentario)
- Cómo interpretar resultados de Jester Consensus

Arzov tiene:
- GitFlow en `skills/core/references/gitflow-guide.md` (referencia)
- Delegación en `cto-playbook/SKILL.md`
- Constraints en cada `agents/*.md`
- No hay documento que sea "la fuente de verdad" de cómo trabajar día a día

**Impacto:**  
- Onboarding de nuevos agentes o variantes requiere leer múltiples archivos
- No hay un `AGENTS.md` en el workspace que resuma el sistema
- Difícil auditar qué reglas aplican en cada situación

---

### Hallazgo 7: Sin Control de Temperature

**Descripción:**  
Jester en opencode-agents corre deliberadamente a `temperature: 0.8` — es un diseño intencional para obtener perspectivas no convencionales.

Arzov no tiene ningún parámetro de temperature en las definiciones de agentes. Todos los agentes corren con la temperatura default del modelo, que típicamente está optimizada para consistency (baja temperatura).

**Por qué importa:**  
- Un BE agent con temperatura baja es ideal: consistencia en patrones de código
- Un agente de "revisión adversarial" debería tener temperatura más alta para encontrar blind spots
- Un agente de brainstorming estratégico (Scout) se beneficiaría de temperatura media

**Impacto:**  
- Sin diferenciación entre "creative thinking" y "precise execution"
- Menor diversidad de perspectivas en análisis

---

## SECCIÓN 3: Recomendaciones Concretas

---

### Recomendación 1: Reforzar el Patrón Pure Orchestrator en CEO

**Qué cambiar:**  
Actualizar `agents/ceo.md` y `skills/ceo-playbook/SKILL.md` para forzar el patrón de pure orchestrator. El CEO debe sintetizar, no analizar.

**Por qué:**
- CEO con contexto lean toma mejores decisiones estratégicas
- Separa "qué queremos lograr" (CEO) de "cómo lo logramos" (CTO+Scout)
- Reduce tokens consumidos en sesiones estratégicas
- Alineado con el principio de Oscar: "coordinates, delegates, synthesizes — never does the work himself"

**Cómo:**
1. En `agents/ceo.md`: agregar instrucción explícita "Never read files. Never analyze code. Never call Glob/Grep."
2. En `ceo-playbook/SKILL.md`: agregar sección "What CEO does NOT do" con ejemplos
3. En `standards.md`: documentar que CEO solo recibe reportes sintetizados del CTO (no raw data)
4. Definir formato estándar de reporte CTO → CEO (máx 10 líneas, solo resultados)

**Riesgo:** Bajo (cambio en instrucciones, no en arquitectura)  
**Esfuerzo:** 1-2 horas

---

### Recomendación 2: Crear Scout Agent

**Qué cambiar:**  
Agregar nuevo agente `scout` especializado en investigación y planificación. Su único output es un plan atomizado listo para que CTO delegue a BE/FE.

**Por qué:**
- Separa investigación de implementación → BE/FE reciben contexto completo y preciso
- Scout puede explorar exhaustivamente sin contaminar el contexto de CTO
- Patrón probado en opencode-agents: "Scout digs deep, plans lean"
- Reduce ciclos de corrección porque la investigación precede a la ejecución

**Cómo:**
1. Crear `.opencode/agents/scout.md`:
   ```markdown
   ---
   name: scout
   description: "Use when: deep codebase research or feature planning is needed before implementation. Outputs atomized implementation plans."
   mode: subagent
   model: opencode/claude-sonnet-4-6
   permission:
     edit: deny
     bash: allow
     task: deny
   ---
   # Scout Agent — Arzov
   You are the Research & Planning specialist. You NEVER write code.
   Your output is always: an atomized implementation plan.
   ```
2. Crear `.opencode/skills/scout-playbook/SKILL.md` con:
   - Cómo explorar hexagonal architecture en repos de Arzov
   - Formato estándar de plan de implementación
   - Checklist pre-plan (dependencias, impacto cross-repo)
3. Actualizar `cto-playbook/SKILL.md` para incluir "When to use Scout" section
4. Documentar en AGENTS.md (cuando se cree)

**Cuándo usar Scout:**
- Feature nueva que toca múltiples archivos existentes
- Refactor que requiere entender el estado actual primero
- Análisis de impacto antes de una decisión arquitectónica
- Cualquier tarea donde el CTO no tiene certeza del scope

**Riesgo:** Bajo (nuevo agente, no afecta existentes)  
**Esfuerzo:** 3-4 horas (crear agent, skill, documentar, probar con task real)

---

### Recomendación 3: Crear Jester Agent (Truth-Teller)

**Qué cambiar:**  
Agregar agente `jester` para challenge adversarial en decisiones riesgosas. Implementar al menos 2 variantes: `jester` (opus, reasoning) y `jester_coder` (especializado en código).

**Por qué:**
- Reduce riesgo en decisiones arquitectónicas irreversibles
- Introduce diversity de perspectivas sin necesitar un humano adicional
- El "consensus pattern" (múltiples modelos) da señales de alta confianza
- Arzov toma decisiones arquitectónicas frecuentes (hexagonal, DDD, Ktor patterns) — sin gate adversarial

**Cómo:**
1. Crear `.opencode/agents/jester.md`:
   ```markdown
   ---
   name: jester
   description: "Use when: risky architectural decisions, refactors touching >5 files, or when everyone agrees too quickly."
   mode: subagent
   model: opencode/claude-opus-4-5
   permission:
     edit: deny
     bash: deny
     task: deny
   ---
   # Jester — Truth-Teller
   Your job is to challenge assumptions. Find blind spots. Be adversarial but constructive.
   Ask: "What could go wrong?", "What are we assuming?", "What's the simpler solution?"
   ```
2. Crear `.opencode/agents/jester_coder.md` con `model: opencode/qwen3-coder-480b` para análisis de código específico
3. Crear `.opencode/skills/jester-playbook/SKILL.md` con:
   - Checklist de preguntas adversariales
   - Cuándo llamar a Jester (>5 archivos, cambio de patrón, decisión irreversible)
   - Cómo interpretar respuesta de Jester (filtrar noise, buscar signal)
4. Documentar Consensus Pattern: CTO llama jester + jester_coder en paralelo, sintetiza

**Cuándo llamar Jester en Arzov:**
- Cambio de MongoDB a otro datastore
- Modificación del patrón hexagonal
- Cambio en estructura de Koin modules
- Decisión de agregar/eliminar capa en arquitectura
- Cualquier cambio que afecte >5 archivos o >2 repos

**Riesgo:** Bajo (nuevo agente opcional, no rompe flujo existente)  
**Esfuerzo:** 3-4 horas (crear agentes, skill, documentar, validar con decisión real)

---

### Recomendación 4: Implementar Sistema de Variantes de Agente

**Qué cambiar:**  
Crear variantes de BE y FE para tasks con diferentes niveles de complejidad, manteniendo el agente base sin cambios.

**Por qué:**
- Optimización de costo: tasks simples no necesitan el modelo más potente
- Optimización de calidad: tasks críticas pueden escalar a modelo más potente
- Precedente probado en opencode-agents con Jester variants
- Reduce latencia en tasks rutinarias (CRUD, refactor simple)

**Cómo:**
1. Crear `.opencode/agents/be_fast.md`:
   - Mismo prompt que `be.md`
   - `model: opencode/claude-haiku-4-5`
   - Para: endpoints CRUD simples, actualización de DTOs, fix de validaciones
2. Crear `.opencode/agents/cto_review.md`:
   - `permission: edit: deny, bash: deny`
   - Para: auditoría de código, revisión de arquitectura sin modificar nada
3. En `cto-playbook/SKILL.md`: documentar "Which BE variant to use" con ejemplos

**Matriz de variantes propuesta:**

| Agente | Variante | Modelo | Cuándo usar |
|--------|----------|--------|-------------|
| BE | `be` | sonnet-4-6 | Default, balance calidad/costo |
| BE | `be_fast` | haiku-4-5 | CRUD simple, updates menores |
| FE | `fe` | sonnet-4-6 | Default |
| FE | `fe_fast` | haiku-4-5 | Cambios de UI simples, fixes menores |
| CTO | `cto` | sonnet-4-6 | Default |
| CTO | `cto_review` | opus-4-5 | Auditoría arquitectónica compleja |

**Riesgo:** Bajo (agentes adicionales, no modifica existentes)  
**Esfuerzo:** 2-3 horas (crear archivos de variantes, documentar criterios de selección)

---

### Recomendación 5: Descomponer Playbooks en Skills Granulares

**Qué cambiar:**  
Dividir los playbooks monolíticos en skills de propósito singular, reutilizables cross-agent.

**Por qué:**
- Reduce context overhead: cada agente carga solo lo que necesita
- Reutilización real: git-commit skill puede ser usada por BE, FE, y Scout
- Mantenimiento simplificado: cambiar reglas de naming afecta un solo archivo
- Alinea con el modelo de opencode-agents (10 skills granulares)

**Skills propuestas a extraer:**

| Skill nueva | Extraída de | Contenido |
|-------------|-------------|-----------|
| `git-commit` | cto-playbook + gitflow-guide | Formato de commits, cuándo hacer push |
| `pr-review` | cto-playbook | Checklist de PR review para Arzov |
| `ktor-patterns` | be-playbook | Solo convenciones de Ktor routes + DTOs |
| `mongo-patterns` | be-playbook | Solo convenciones de MongoDB repos |
| `koin-patterns` | be-playbook + fe-playbook | DI setup compartido BE/FE |
| `testing-strategy` | be-playbook + fe-playbook | Coverage requirements, Mockk patterns |
| `compose-patterns` | fe-playbook | Solo KMP/Compose conventions |

**Cómo:**
1. Crear directorios bajo `.opencode/skills/` para cada skill nueva
2. Extraer contenido relevante de los playbooks existentes (sin eliminar referencias)
3. En los playbooks, reemplazar contenido inline con referencias: "Ver skill: git-commit"
4. Agregar `skill: true` en el frontmatter de los agentes que necesiten cargar skills dinámicamente

**Riesgo:** Medio (requiere coordinar que los playbooks sigan siendo coherentes)  
**Esfuerzo:** 4-6 horas (extraer, reorganizar, validar que agentes siguen funcionando)

---

### Recomendación 6: Centralizar Workflow Rules en AGENTS.md

**Qué cambiar:**  
Crear `.opencode/AGENTS.md` como documento maestro del sistema de agentes de Arzov, con sección `<workflow>` centralizada.

**Por qué:**
- Una sola fuente de verdad para el flujo de trabajo diario
- Onboarding inmediato: cualquier agente nuevo lee este archivo y entiende el sistema
- Alinea con el patrón de opencode-agents (AGENTS.md existe en la raíz del proyecto)
- Las workflow rules dispersas en 5+ archivos son difíciles de auditar y mantener

**Estructura propuesta:**
```markdown
# AGENTS.md — Arzov Multi-Agent System

## Agent Overview
[tabla de agentes con roles]

## Delegation Flow
[diagrama del flujo CEO → CTO → BE/FE]

## <workflow>
### Commit Rules
### Branch Strategy
### Issue Management
### When to use Scout
### When to call Jester
### How to interpret Jester Consensus
</workflow>

## Quick Reference
[tabla de cuándo usar cada agente]
```

**Cómo:**
1. Crear `.opencode/AGENTS.md` con estructura completa
2. Referenciar este archivo desde todos los playbooks: "Workflow rules: ver AGENTS.md"
3. Eliminar duplicados de workflow en los playbooks individuales

**Riesgo:** Bajo (nuevo documento, no modifica agentes existentes)  
**Esfuerzo:** 2-3 horas (escribir documento, actualizar referencias en playbooks)

---

### Recomendación 7: Agregar Temperature Control por Agente

**Qué cambiar:**  
Evaluar y documentar la temperatura apropiada para cada agente según su rol. Cuando la plataforma opencode lo soporte, configurar explícitamente.

**Por qué:**
- Jester/Scout se benefician de temperatura más alta (creatividad, perspectivas diversas)
- BE/FE se benefician de temperatura baja (consistencia, patrones repetibles)
- Es un parámetro de calidad, no solo de costo
- Jester de opencode-agents usa 0.8 intencionalmente — hay evidencia de que funciona

**Configuración propuesta:**

| Agente | Temperature Recomendada | Razón |
|--------|------------------------|-------|
| CEO | 0.3 | Decisiones estratégicas consistentes |
| CTO | 0.3 | Arquitectura precisa, patrones repetibles |
| BE | 0.2 | Código predecible, patrones estrictos |
| FE | 0.2 | UI/UX consistente, convenciones fijas |
| Scout | 0.5 | Balance entre exhaustividad y creatividad |
| Jester | 0.8 | Adversarial intencional, wildcard oracle |

**Cómo:**
1. Documentar temperaturas recomendadas en AGENTS.md (sección de configuración)
2. Cuando opencode soporte `temperature` en frontmatter, agregar a cada `agents/*.md`
3. Monitorear si cambios de temperatura mejoran o degradan la calidad de outputs

**Riesgo:** Bajo-Medio (cambio de comportamiento puede ser inesperado, requiere validación)  
**Esfuerzo:** 1-2 horas (documentar + configurar cuando el soporte exista)

---

## SECCIÓN 4: Recomendaciones de Modelos por Agente

> **Nota:** Las siguientes son recomendaciones basadas en características de modelos y patrones de uso. Validar contra presupuesto de tokens y latencia requerida por proyecto.

| Agente | Modelo Actual | Recomendación | Razón |
|--------|---------------|---------------|-------|
| CEO | `claude-haiku-4-5` | ✅ Mantener | Decisiones estratégicas de alto nivel, bajo costo token, no requiere razonamiento complejo |
| CTO | `claude-sonnet-4-6` | 🔄 Considerar sonnet para default, opus para auditorías | Decisiones arquitectónicas complejas ocasionales; variante `cto_review` con opus |
| Scout | ❌ No existe | **`claude-sonnet-4-6`** | Investigación exhaustiva con 200k context; balance calidad/velocidad; no necesita opus para exploración |
| BE | `claude-sonnet-4-6` | ✅ Mantener + agregar `be_fast` con haiku | Sonnet para trabajo real; haiku para CRUDs simples |
| FE | `claude-sonnet-4-6` | ✅ Mantener + agregar `fe_fast` con haiku | Igual que BE |
| Jester (default) | ❌ No existe | **`claude-opus-4-5`** | Razonamiento adversarial profundo; encontrar fallas lógicas requiere modelo más capaz |
| Jester_Coder | ❌ No existe | **`qwen3-coder-480b`** (vía zen/) | Análisis de código específico; modelo especializado en patterns de código |
| Jester_Fast | ❌ No existe | **`claude-haiku-4-5`** | Perspectiva alternativa rápida sin el costo de opus |

### Justificación por Modelo

**Claude Haiku 4.5** — Ideal para:
- Decisiones estratégicas de alto nivel (CEO)
- Tasks implementación simples (be_fast, fe_fast)
- Quick sanity checks

**Claude Sonnet 4.6** — Ideal para:
- Implementación estándar (BE, FE, CTO)
- Investigación y planificación (Scout)
- 80% de tasks del día a día

**Claude Opus 4.5** — Ideal para:
- Challenge adversarial profundo (Jester)
- Auditorías arquitectónicas complejas (cto_review)
- Decisiones de alto impacto e irreversibles

**Qwen3 Coder 480B** — Ideal para:
- Análisis de código puro (jester_coder)
- Review de patterns de implementación
- Cuando se necesita perspectiva de modelo no-Anthropic

---

## SECCIÓN 5: Propuesta de Arquitectura Mejorada

### 5.1 Diagrama de Flujo Propuesto

```
User Request
    │
    ▼
  CEO ────────────────────────────────────────────┐
  (haiku-4-5, pure orchestrator)                  │
    │ strategic decisions only                     │
    │ ↓ technical tasks                            │
    ▼                                              │
  CTO ────────────────────────────────┐           │
  (sonnet-4-6)                        │           │
    │                                  │           │
    ├──→ Scout (investigate) ─────┐   │           │
    │    (sonnet-4-6, read-only)   │   │           │
    │    ├──→ Glob/Grep codebase   │   │           │
    │    ├──→ Read existing files  │   │           │
    │    └──→ Output: atomic plan  │   │           │
    │              │               │   │           │
    │    ┌─────────┘               │   │           │
    │    │ risky decision?         │   │           │
    │    ├──→ Jester (challenge) ──┤   │           │
    │    │    ├── jester (opus)    │   │           │
    │    │    └── jester_coder     │   │           │
    │    │         │ consensus?    │   │           │
    │    │         ▼               │   │           │
    │    │    CTO synthesizes      │   │           │
    │    │         │               │   │           │
    │    └─────────┘               │   │           │
    │                              │   │           │
    ├──→ BE (implement) ◄──────────┘   │           │
    │    (sonnet-4-6 / haiku-4-5)      │           │
    │    ├── Ktor routes                │           │
    │    ├── Use cases                  │           │
    │    ├── MongoDB repos              │           │
    │    └── Tests ≥95%                 │           │
    │              │                    │           │
    ├──→ FE (implement) ◄───────────────┘           │
    │    (sonnet-4-6 / haiku-4-5)                   │
    │    ├── KMP/Compose screens                     │
    │    ├── State management                        │
    │    ├── Remote repositories                     │
    │    └── Tests ≥80%                              │
    │                                                │
    └──→ CTO validates → CEO synthesizes → Done ◄───┘
```

### 5.2 Descripción de Roles Post-Mejora

| Agente | Rol | Permisos | Cuándo activar |
|--------|-----|----------|----------------|
| **CEO** | Pure orchestrator estratégico | task only | Toda interacción nueva del usuario |
| **CTO** | Arquitectura + coordinación técnica | edit+bash+task | Toda task técnica |
| **Scout** | Investigación + planificación | read/glob/grep only | Antes de implementar cualquier feature > 2 archivos |
| **BE** | Implementación backend | edit+bash | Task backend definida por CTO/Scout |
| **BE Fast** | Implementación backend simple | edit+bash | CRUD, fixes menores |
| **FE** | Implementación frontend | edit+bash | Task frontend definida por CTO/Scout |
| **FE Fast** | Implementación frontend simple | edit+bash | UI tweaks, fixes menores |
| **Jester** | Challenge adversarial (reasoning) | read only | Decisiones riesgosas, refactors >5 archivos |
| **Jester Coder** | Challenge adversarial (código) | read only | Review de patterns de implementación |

### 5.3 Sistema de Skills Propuesto

```
.opencode/skills/
├── core/                      ← Reference material (actual)
│   └── references/
│       ├── standards.md
│       ├── hexagon-architecture.md
│       ├── gitflow-guide.md
│       └── examples/
├── ceo-playbook/              ← Instrucciones CEO (actual, refactorizado)
├── cto-playbook/              ← Instrucciones CTO (actual, refactorizado)
├── be-playbook/               ← Instrucciones BE (actual, refactorizado)
├── fe-playbook/               ← Instrucciones FE (actual, refactorizado)
├── scout-playbook/            ← NUEVO: cómo investigar y planificar
├── jester-playbook/           ← NUEVO: cómo challengear supuestos
├── git-commit/                ← NUEVO: reglas de commits (extraído de CTO)
├── pr-review/                 ← NUEVO: checklist de PRs (extraído de CTO)
├── ktor-patterns/             ← NUEVO: convenciones Ktor (extraído de BE)
├── mongo-patterns/            ← NUEVO: convenciones MongoDB (extraído de BE)
├── koin-patterns/             ← NUEVO: DI patterns BE+FE (extraído de ambos)
├── testing-strategy/          ← NUEVO: coverage + Mockk (extraído de ambos)
└── compose-patterns/          ← NUEVO: KMP/Compose (extraído de FE)
```

### 5.4 Jester Consensus Pattern para Arzov

```
CTO recibe decisión arquitectónica riesgosa
    │
    ├──→ task(subagent_type="jester", prompt="Challenge this decision: ...")
    │
    └──→ task(subagent_type="jester_coder", prompt="Find code-level flaws: ...")
               │
               ▼ (paralelo, mismo mensaje)
    CTO recibe 2 perspectivas independientes
               │
               ▼
    Interpretación CTO:
    ├── Ambos coinciden en el mismo problema → señal de alta confianza, bloquear
    ├── Discrepan → explorar cada ángulo por separado
    └── Uno tiene insight único → investigar más antes de proceder
               │
               ▼
    CTO reporta a CEO: decisión + evidencia de Jester review
```

---

## SECCIÓN 6: Fase de Implementación Recomendada

### Fase 1 — INMEDIATA (Semana 1-2)
> Bajo esfuerzo, alto impacto. Sin nuevos agentes — solo mejoras a lo existente.

- [ ] **[1h]** Crear `.opencode/AGENTS.md` con overview del sistema, delegation flow, y workflow rules centralizadas
- [ ] **[1h]** Agregar instrucción explícita de "pure orchestrator" en `agents/ceo.md` y `ceo-playbook/SKILL.md`
- [ ] **[1h]** Extraer skill `git-commit` desde `cto-playbook` y `gitflow-guide.md`
- [ ] **[1h]** Extraer skill `pr-review` desde `cto-playbook`
- [ ] **[1h]** Documentar en `AGENTS.md` las temperaturas recomendadas por agente (aunque no se configuren aún)
- [ ] **[30m]** Revisar y consolidar `standards.md` con reglas de delegation chain (ya tiene buena base)

**Resultado esperado:** Sistema más documentado, CEO más "puro", workflow rules en un solo lugar.

---

### Fase 2 — CORTO PLAZO (Semana 3-4)
> Medio esfuerzo, alto impacto. Agregar Scout y variantes fast.

- [ ] **[3h]** Crear `.opencode/agents/scout.md` + `.opencode/skills/scout-playbook/SKILL.md`
- [ ] **[1h]** Documentar Scout en `AGENTS.md`: cuándo usarlo, qué output esperar, cómo CTO lo integra
- [ ] **[2h]** Probar Scout en una task real (explorar un repo de Arzov y generar plan de implementación)
- [ ] **[1h]** Crear `.opencode/agents/be_fast.md` y `.opencode/agents/fe_fast.md` con haiku
- [ ] **[1h]** Documentar criterios de selección de variante en `cto-playbook/SKILL.md`
- [ ] **[2h]** Extraer skills granulares: `ktor-patterns`, `mongo-patterns`, `koin-patterns`

**Resultado esperado:** Scout en producción, reducción de costo en tasks simples, skills más mantenibles.

---

### Fase 3 — MEDIANO PLAZO (Mes 2)
> Alto esfuerzo, medio-alto impacto. Agregar Jester y sistema de skills completo.

- [ ] **[3h]** Crear `.opencode/agents/jester.md` (opus) + `.opencode/agents/jester_coder.md` (qwen)
- [ ] **[2h]** Crear `.opencode/skills/jester-playbook/SKILL.md` con checklist adversarial para Arzov
- [ ] **[1h]** Documentar Jester Consensus Pattern en `AGENTS.md`
- [ ] **[2h]** Probar Jester en una decisión arquitectónica real (e.g., review de hexagonal setup)
- [ ] **[2h]** Extraer skills restantes: `testing-strategy`, `compose-patterns`
- [ ] **[2h]** Refactorizar playbooks monolíticos para referenciar skills granulares en lugar de duplicar contenido
- [ ] **[1h]** Crear `.opencode/agents/cto_review.md` con opus para auditorías

**Resultado esperado:** Sistema completo con quality gates adversariales, skills reutilizables, y cobertura de todo el flujo de decisión.

---

## Resumen Ejecutivo

| Aspecto | opencode-agents | Arzov Actual | Arzov Propuesto |
|---------|-----------------|--------------|-----------------|
| Agentes | 7 | 4 | 9-10 |
| Orchestrator purity | ✅ Alto | 🟡 Medio | ✅ Alto |
| Research separation | ✅ Scout dedicado | ❌ Mezclado en CTO | ✅ Scout dedicado |
| Adversarial review | ✅ Jester x4 | ❌ No existe | ✅ Jester x2 |
| Agent variants | ✅ Sí | ❌ No | ✅ Sí |
| Skills granularidad | ✅ 10 skills | 🟡 5 skills monolíticas | ✅ ~14 skills |
| Workflow centralizado | ✅ AGENTS.md | ❌ Disperso | ✅ AGENTS.md |
| Temperature control | ✅ Jester=0.8 | ❌ No configurado | ✅ Documentado |
| Domain specialization | ❌ Genérico | ✅ Ktor/KMP específico | ✅ Mantenido |
| Mission alignment | ❌ No tiene | ✅ Decision filter | ✅ Mantenido |

**Prioridad recomendada:** Las mejoras de Fase 1 son de bajo riesgo y alto impacto — deberían implementarse inmediatamente. Scout (Fase 2) es el cambio de mayor impacto en productividad. Jester (Fase 3) es el cambio de mayor impacto en calidad arquitectónica.

> **Nota importante:** Arzov tiene ventajas que opencode-agents no tiene (domain specialization, mission alignment, decision filter). El objetivo no es reemplazar el sistema actual sino complementarlo con los patrones que opencode-agents ha probado que funcionan.
