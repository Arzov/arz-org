# Arzov Workspace

**Arzov** is a multi-agent orchestration platform for strategic planning and technical execution. Using 3 specialized AI agents (CEO, CTO, Developer), each on a model suited to its role, Arzov coordinates decision-making across organizational and technical domains following **Spec-Driven Development (SDD)**.

Powered by [opencode](https://opencode.ai) — a platform for autonomous AI agents and multi-agent orchestration.

## Quick Start

Requires [opencode](https://opencode.ai) installed and configured.

### Main Agents

| Agent | Invoke | Purpose | Model |
|-------|--------|---------|-------|
| **org-ceo** | `@ceo` | Strategic decisions, planning, spec ownership, delegation to CTO | `openai/gpt-5.5` |
| **tch-cto** | `@cto` | Architecture, repos, CI/CD, investigation, adversarial review, code review | `github-copilot/claude-sonnet-5` |
| **tch-developer** | `@dev` | Full-stack: Ktor (backend), Compose/KMP (frontend), simple/fast tasks | `github-copilot/claude-sonnet-4.6` |

Models are pinned per agent in `.opencode/agents/` — deep reasoning for planning (CEO), Copilot subscription models for engineering (no pay-per-use).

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
│   │   ├── specs/        # SDD artifacts per feature (spec.md, plan.md, tasks.md)
│   │   ├── stg-api/      # Backend (Ktor + MongoDB)
│   │   └── stg-app/      # Frontend (Compose/KMP)
│   └── [others]/
│
├── .opencode/            # Agent config and skills
│   ├── agents/           # Agent definitions (Markdown + frontmatter)
│   ├── skills/           # Playbooks and reference materials
│   │   ├── core/         # Shared standards
│   │   ├── sdd/          # Spec-Driven Development workflow + templates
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

Agents communicate via the `task()` function. Features follow SDD: `spec.md` (CEO) → `plan.md` + `tasks.md` (CTO) → implementation (Developer).

```python
# CEO delegates a feature to CTO (after spec approval)
task(subagent_type="tch-cto", prompt="Spec approved at projects/{project}/specs/{slug}/spec.md — produce plan and tasks")

# CEO consults CTO without triggering work
task(subagent_type="tch-cto", prompt="CONSULT ONLY (no implementation): ...")

# CTO delegates to Developer (feature / fix / simple)
task(subagent_type="tch-developer", prompt="Execute tasks.md at projects/{project}/specs/{slug}/ — repo stg-api")
```

Investigation, adversarial review, and architectural code review are CTO responsibilities — see `tch-cto-playbook`.

See [`docs/AGENTS.md`](docs/AGENTS.md#usage-examples) for more examples.

## Company Standards

All projects follow:
- **GitFlow branching** (master, develop, feature/*, fix/*, release/*, hotfix/*, chore/*)
- **Git commit conventions** (type: scope: message)
- **Test coverage** ≥95% backend, ≥80% frontend UI logic
- **Spec-Driven Development** for all features (see `.opencode/skills/sdd/`)
- **No hardcoded secrets** (use `.env`)
- **Terraform-managed infrastructure** (GCP)

See [`core` skill](/.opencode/skills/core/) for detailed standards.

---

**Need help?** See [docs/](docs/) or ask any agent.

**Report bugs or request features?** Create an issue on the relevant project repo.
