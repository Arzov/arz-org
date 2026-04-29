---
name: core
description: "Shared reference repository for Arzov standards, architecture, GitFlow, and code examples. NOT a functional skill for agents — reference material only."
---
# Core — Arzov Reference Repository

This skill is a **read-only reference repository**. It is not a functional skill loaded by agents at runtime.
It centralizes shared documentation and code examples used across all Arzov playbooks.

## Structure

```
skills/core/
├── SKILL.md                        ← this file (index + usage guide)
└── references/                     ← all reference material
    ├── standards.md                ← mission, vision, decision filter, engineering non-negotiables
    ├── hexagon-architecture.md     ← BE/FE hexagonal architecture layers and structure
    ├── gitflow-guide.md            ← branch strategy, common operations, CD triggers
    └── examples/                   ← canonical code examples
        ├── ktor-route.kt           ← Ktor route example (BE reference)
        ├── koin-setup.kt           ← Koin DI setup example (BE/FE reference)
        ├── mongo-repo.kt           ← MongoDB repository pattern example (BE reference)
        ├── compose-state.kt        ← Compose ViewModel + StateFlow example (FE reference)
        └── koin-test.kt            ← Koin unit test example (BE/FE reference)
```

## Contents Index

| File | Purpose |
|---|---|
| `references/standards.md` | Mission, vision, decision filter, engineering non-negotiables |
| `references/hexagon-architecture.md` | BE/FE hexagonal architecture layers and structure |
| `references/gitflow-guide.md` | Branch strategy, common operations, CD triggers |
| `references/examples/ktor-route.kt` | Ktor route example (BE reference) |
| `references/examples/koin-setup.kt` | Koin DI setup example (BE/FE reference) |
| `references/examples/mongo-repo.kt` | MongoDB repository pattern example (BE reference) |
| `references/examples/compose-state.kt` | Compose ViewModel + StateFlow example (FE reference) |
| `references/examples/koin-test.kt` | Koin unit test example (BE/FE reference) |

## How to Reference

Skills and agents reference these files using paths from `.opencode/`:

```
.opencode/skills/core/references/standards.md
.opencode/skills/core/references/hexagon-architecture.md
.opencode/skills/core/references/gitflow-guide.md
.opencode/skills/core/references/examples/ktor-route.kt
.opencode/skills/core/references/examples/mongo-repo.kt
.opencode/skills/core/references/examples/koin-setup.kt
.opencode/skills/core/references/examples/compose-state.kt
.opencode/skills/core/references/examples/koin-test.kt
```
