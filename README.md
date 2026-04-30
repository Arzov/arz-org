# Arzov Workspace

**Arzov** is a multi-agent orchestration platform for strategic planning and technical execution. Using 3 specialized AI agents (CEO, CTO, Developer) on a unified model, Arzov coordinates decision-making across organizational and technical domains.

Powered by [opencode](https://opencode.ai) — a platform for autonomous AI agents and multi-agent orchestration.

## Quick Start

Requires [opencode](https://opencode.ai) installed and configured.

### Main Agents

| Agent | Invoke | Purpose |
|-------|--------|---------|
| **org-ceo** | `@ceo` | Strategic decisions, planning, delegation to CTO |
| **tch-cto** | `@cto` | Architecture, repos, CI/CD, investigation, adversarial review, code review |
| **tch-developer** | `@dev` | Full-stack: Ktor (backend), Compose/KMP (frontend), simple/fast tasks |

All agents run on `opencode/claude-sonnet-4-6`.

## Documentation

→ See **[`docs/`](docs/)** for:
- **[`AGENTS.md`](docs/AGENTS.md)** — Agent hierarchy, roles, naming conventions, and delegation rules
- **[`SKILLS.md`](docs/SKILLS.md)** — Playbooks, agent-to-skill mapping, and role-specific guidelines

## Workspace Structure

```
.
├── docs/                  # Documentation (AGENTS.md, SKILLS.md)
│   ├── AGENTS.md         # Agent catalog, hierarchy, usage examples
│   └── SKILLS.md         # Skills, playbooks, agent assignments
│
├── projects/             # Project folders (git submodules)
│   ├── streeling/        # Project: Streeling (code: stg)
│   │   ├── stg-api/      # Backend (Ktor + MongoDB)
│   │   └── stg-app/      # Frontend (Compose/KMP)
│   └── [others]/
│
├── .opencode/            # Agent config and skills
│   ├── agents/           # Agent definitions (JSON/YAML)
│   ├── skills/           # Playbooks and reference materials
│   │   ├── core/         # Shared standards & architecture guides
│   │   ├── org-ceo-playbook/
│   │   ├── tch-cto-playbook/
│   │   └── tch-developer-playbook/
│   └── node_modules/
│
└── arzov.code-workspace  # VS Code workspace config
```

## Architecture

All projects follow **hexagonal/DDD architecture** with 4 layers:
- **UI Layer** (`ui/`) — HTTP routes (BE) or UI screens (FE)
- **Application Layer** (`app/`) — Use cases, business logic
- **Core Layer** (`core/`) — Domain models, repository interfaces
- **Infrastructure Layer** (`infra/`) — Database, external services, implementations

See [hexagon-architecture.md](.opencode/skills/tch-cto-playbook/references/hexagon-architecture.md) for detailed patterns.

## Technology Stack

- **Backend:** Kotlin, Ktor, MongoDB, Koin DI, GitHub Actions
- **Frontend:** Kotlin Multiplatform (KMP), Jetpack Compose, Koin DI
- **Infrastructure:** GCP (Terraform), GitHub, Secrets via `.env`

## Agent Communication

Agents communicate via the `task()` function:

```python
# CEO delegates to CTO
task(subagent_type="tch-cto", prompt="Diseña arquitectura para pagos")

# CTO delegates to Developer (BE / FE / full-stack / simple)
task(subagent_type="tch-developer", prompt="Implementa POST /users")
```

Investigation, adversarial review, and architectural code review are CTO responsibilities — see `tch-cto-playbook`.

See [`docs/AGENTS.md`](docs/AGENTS.md#usage-examples) for more examples.

## Company Standards

All projects follow:
- **GitFlow branching** (main, develop, feature/*, hotfix/*)
- **Git commit conventions** (type: scope: message)
- **Test coverage ≥95%** across all layers
- **No hardcoded secrets** (use `.env`)
- **Terraform-managed infrastructure** (GCP)

See [`core` skill](/.opencode/skills/core/) for detailed standards.

---

**Need help?** See [docs/](docs/) or ask any agent.

**Report bugs or request features?** Create an issue on the relevant project repo.
