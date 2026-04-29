# 🚀 Mejoras al Sistema de Agentes — Resumen Ejecutivo

> **Para:** Franco (CEO) · **Fecha:** 2026-04-29 · **Lectura:** ~10 min  
> **Fuente completa:** `AGENT_ANALYSIS.md` (708 líneas de análisis técnico)

---

## 1. TL;DR

El sistema de agentes de Arzov tiene una base sólida y especialización única (Ktor/KMP), pero le faltan dos roles críticos que `opencode-agents` ya probó en producción: **Scout** (investigación antes de codear) y **Jester** (critic adversarial para decisiones riesgosas). Añadir estos dos agentes, más refactorizar los playbooks en skills granulares y crear un AGENTS.md central, elevaría el sistema de "funcional" a "producción-grade" con menos ciclos de corrección, menor costo de tokens, y mayor seguridad arquitectónica.

---

## 2. Comparación Visual

| Aspecto | opencode-agents | Arzov actual | Impacto si mejoramos |
|---|:---:|:---:|---|
| Investigación dedicada | Scout ✅ | ❌ No existe | Menos ciclos, contexto lean para CTO |
| Truth-teller adversarial | Jester ✅ | ❌ No existe | Menos bias, gate en decisiones irreversibles |
| Orchestrator puro | Oscar ✅ | 🟡 CEO parcial | CEO no acumula contexto innecesario |
| Variantes por complejidad | ✅ 4 variantes | ❌ Una talla | Ahorro de costo en tareas simples |
| Skills granulares | ✅ 10 skills | 🟡 5 monolíticas | Reuse cross-agent, fácil mantenimiento |
| Workflow centralizado | ✅ AGENTS.md | ❌ Disperso en 5+ archivos | Onboarding rápido, auditoría simple |
| Temperature control | ✅ Jester = 0.8 | ❌ No configurado | Perspectivas diversas cuando se necesita |
| Especialización de dominio | ❌ Genérico | ✅ Ktor/KMP | **Ventaja de Arzov — mantener** |
| Mission alignment / decision filter | ❌ No tiene | ✅ Sí | **Ventaja de Arzov — mantener** |

> 🟢 **Arzov ya gana** en especialización y misión. El objetivo es complementar, no reemplazar.

---

## 3. Los 3 Cambios Más Impactantes

---

### 🥇 #1 — Crear Scout Agent (Investigación + Planificación)

**Qué es:**  
Un agente de solo lectura que investiga el codebase en profundidad y genera un plan atomizado *antes* de que BE o FE toquen una sola línea. Actualmente el CTO hace investigación + arquitectura + delegación todo junto.

**Beneficio:**
- BE/FE reciben contexto completo → menos "idas y vueltas"
- CTO conserva contexto lean → mejor calidad de decisiones
- Separación clara entre "¿qué existe?" y "¿qué debería existir?"

**Esfuerzo:** `3–4 horas` (crear `agents/scout.md`, `skills/scout-playbook/SKILL.md`, probar con task real)

**Cuándo:** ⚡ **Ahora — Semana 1**

---

### 🥈 #2 — Crear Jester Agent (Truth-Teller Adversarial)

**Qué es:**  
Un agente crítico de solo lectura que desafía supuestos en decisiones de alto riesgo. Corre a temperatura alta (0.8) intencionalmente para encontrar blind spots. Se llama en paralelo con 2 variantes (modelo de razonamiento + modelo de código) y CTO sintetiza el consenso.

**Beneficio:**
- Gate adversarial antes de cambios arquitectónicos irreversibles
- Reduce bias de confirmación (CEO + CTO actualmente son el mismo modelo con los mismos supuestos)
- Aplica en Arzov: cambio de MongoDB, refactor hexagonal, cambio en Koin, afecta >5 archivos

**Esfuerzo:** `3–4 horas` (crear `agents/jester.md`, `agents/jester_coder.md`, `skills/jester-playbook/SKILL.md`)

**Cuándo:** 📅 **Próximas 2 semanas — Semana 3-4**

---

### 🥉 #3 — Centralizar Workflow + Descomponer Skills

**Qué es:**  
Dos mejoras relacionadas:
1. Crear `AGENTS.md` como fuente única de verdad (flujo, commits, branches, cuándo usar cada agente)
2. Descomponer playbooks monolíticos en skills granulares reutilizables (`git-commit`, `pr-review`, `ktor-patterns`, `mongo-patterns`)

**Beneficio:**
- Una sola fuente de verdad → menos inconsistencias entre agentes
- Skills granulares → menor overhead de contexto por sesión
- Skills reutilizables cross-agent (FE puede usar `git-commit`, BE puede usar `pr-review`)

**Esfuerzo:** `6–8 horas` (crear AGENTS.md, extraer ~5 skills de los playbooks actuales)

**Cuándo:** 🗓️ **Próximo mes — paralelo a Fase 1**

---

## 4. Diagrama ASCII — Flujo Mejorado con Scout y Jester

```
Usuario
  │
  ▼
CEO ──── (pure orchestrator, solo task tool, contexto mínimo)
  │
  ▼
CTO ────────────────────────────────────────────────────────┐
  │                                                          │
  ├──► Scout (NUEVO — investigación)                        │
  │     ├── Glob / Grep / Read codebase                     │
  │     ├── NO edita, NO ejecuta bash                       │
  │     └── Output: plan atomizado                           │
  │              │                                           │
  │    ┌──────────┘                                          │
  │    │ ¿Decisión riesgosa? (>5 archivos, cambio de patrón)│
  │    ├──► Jester (NUEVO — challenge adversarial) ─────────┤
  │    │     ├── jester (opus, razonamiento profundo)       │
  │    │     └── jester_coder (qwen, análisis de código)    │
  │    │              │ ambos en paralelo                    │
  │    │              ▼                                      │
  │    │     CTO sintetiza consenso → ¿proceder o no?       │
  │    │                                                     │
  │    └──► BE ─── routes / use cases / mongo repos / tests │
  │         (sonnet default · haiku si tarea simple)         │
  │    └──► FE ─── screens / state / remote repos / tests   │
  │         (sonnet default · haiku si tarea simple)         │
  │                                                          │
  └──── CTO valida → CEO sintetiza → ✅ Done ◄─────────────┘
```

**Regla de Jester:** Se activa cuando el cambio afecta **>5 archivos**, **>2 repos**, o es **irreversible** (cambio de datastore, eliminación de capa arquitectónica, cambio en DI global).

---

## 5. Impacto en Tokens / Latencia

| Cambio | Tokens | Latencia | Nota |
|---|:---:|:---:|---|
| Scout agent (investigación separada) | 📉 Menos | ➕ +1 paso | CTO recibe contexto pre-digerido; menos lectura en CTO |
| Jester (solo en decisiones riesgosas) | ➕ +costo puntual | ➕ +1 paso | Inversión justificada vs costo de revertir decisión mala |
| be_fast / fe_fast (haiku para CRUDs) | 📉 Menos (-60% aprox) | 📉 Más rápido | Haiku es 5–10x más barato que Sonnet para tareas simples |
| Skills granulares (cargar menos contexto) | 📉 Menos | 📉 Más rápido | Cada agente solo carga lo que necesita |
| AGENTS.md centralizado | ⬜ Neutro | ⬜ Neutro | Beneficio en mantenimiento, no en tokens |
| Jester Consensus (2 modelos en paralelo) | ➕ +costo alto | ⬜ Paralelo | Solo para decisiones críticas, no en flujo normal |

> 💡 **Balance neto positivo:** Scout + skills granulares ahorran tokens en el día a día. Jester los gasta puntualmente en situaciones de alto riesgo donde vale la pena.

---

## 6. Recomendación de Modelos por Agente

| Agente | Modelo Actual | Modelo Recomendado | Razón |
|---|---|---|---|
| CEO | `claude-haiku-4-5` | ✅ Mantener | Delegación pura, no necesita razonamiento complejo |
| CTO | `claude-sonnet-4-6` | ✅ Mantener | Balance correcto para arquitectura + coordinación |
| **Scout** | ❌ No existe | `claude-sonnet-4-6` | Investigación exhaustiva, 200k context, sin necesitar opus |
| BE | `claude-sonnet-4-6` | ✅ Mantener | Agregar variante `be_fast` con haiku para CRUDs |
| **be_fast** | ❌ No existe | `claude-haiku-4-5` | CRUD simple, fix validaciones, actualización de DTOs |
| FE | `claude-sonnet-4-6` | ✅ Mantener | Agregar variante `fe_fast` con haiku para UI tweaks |
| **fe_fast** | ❌ No existe | `claude-haiku-4-5` | Cambios de UI, refactors menores |
| **Jester** | ❌ No existe | `claude-opus-4-5` | Razonamiento adversarial profundo para fallas lógicas |
| **jester_coder** | ❌ No existe | `qwen3-coder-480b` | Análisis de código específico, perspectiva no-Anthropic |

### Temperaturas recomendadas (cuando la plataforma lo soporte)

| Agente | Temperature | Por qué |
|---|:---:|---|
| BE / FE | `0.2` | Código predecible, patrones estrictos |
| CTO / CEO | `0.3` | Decisiones consistentes y repetibles |
| Scout | `0.5` | Balance entre exhaustividad y creatividad |
| **Jester** | **`0.8`** | Adversarial intencional — wildcard oracle |

---

## 7. Next Steps — Checklist

### ✅ Fase 1 — AHORA (Semana 1-2) · ~5.5 horas total

- [ ] **[1h]** Crear `.opencode/AGENTS.md` — fuente única de verdad del sistema
- [ ] **[1h]** Reforzar CEO como pure orchestrator (`agents/ceo.md` + `ceo-playbook/SKILL.md`)
- [ ] **[1h]** Extraer skill `git-commit` desde `cto-playbook` y `gitflow-guide.md`
- [ ] **[1h]** Extraer skill `pr-review` desde `cto-playbook`
- [ ] **[1h]** Documentar temperaturas recomendadas en `AGENTS.md`
- [ ] **[30m]** Consolidar reglas de delegation chain en `standards.md`

### 📅 Fase 2 — PRÓXIMAS 2 SEMANAS (Semana 3-4) · ~10 horas total

- [ ] **[3h]** Crear Scout: `agents/scout.md` + `skills/scout-playbook/SKILL.md`
- [ ] **[2h]** Probar Scout con task real en un repo de Arzov
- [ ] **[1h]** Crear `agents/be_fast.md` y `agents/fe_fast.md` (haiku)
- [ ] **[1h]** Documentar criterios de selección de variante en `cto-playbook`
- [ ] **[3h]** Extraer skills granulares: `ktor-patterns`, `mongo-patterns`, `koin-patterns`

### 🗓️ Fase 3 — PRÓXIMO MES (Semana 5-8) · ~13 horas total

- [ ] **[3h]** Crear Jester: `agents/jester.md` (opus) + `agents/jester_coder.md` (qwen)
- [ ] **[2h]** Crear `skills/jester-playbook/SKILL.md` con checklist adversarial para Arzov
- [ ] **[2h]** Probar Jester en una decisión arquitectónica real
- [ ] **[3h]** Extraer skills restantes: `testing-strategy`, `compose-patterns`
- [ ] **[2h]** Refactorizar playbooks monolíticos para referenciar skills granulares
- [ ] **[1h]** Crear `agents/cto_review.md` (opus) para auditorías arquitectónicas

---

> **Decisión que necesito del CEO:** ¿Aprobamos Fase 1 + Fase 2 para ejecutar este sprint? Fase 3 puede evaluarse después de validar Scout en producción.
