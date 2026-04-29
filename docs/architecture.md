# Arzov Workspace Architecture

## Overview
The `arz-workspace` is the central hub for Arzov multi-agent orchestration in VS Code. It contains specialized agents (CEO, CTO, fe, be) that collaborate to execute company initiatives using standardized hexagonal / DDD architecture.

## Agent Hierarchy
- **CEO Agent**: Strategic orchestrator
  - Delegates technical tasks to CTO via `runSubagent()`
  - Follows CEO playbook for mission alignment, project codes, shared drives
  - Response format: TL;DR → Alignment → Action plan → Risks → Metrics

- **CTO Agent**: Technical executor
  - Handles repos, infrastructure, CI/CD, code standards
  - Follows CTO playbook for GitFlow, Terraform, testing gates
  - Response format: TL;DR → Alignment → Technical plan → Risks → Success metrics
  - Manages `fe` (Frontend Engineer) and `be` (Backend Engineer) agents

- **fe (Frontend Engineer)**: KMP/Compose specialist
  - Reports to CTO
  - Handles frontend repos (naming: `{project-code}-fe`)
  - Follows hexagonal architecture for frontend layers

- **be (Backend Engineer)**: Ktor/MongoDB specialist
  - Reports to CTO
  - Handles backend repos (naming: `{project-code}-be`)
  - Follows hexagonal architecture for backend layers

## Delegation Flow
```
User Request → CEO Agent
                   ↓ (if technical)
              runSubagent(cto, prompt)
                   ↓
              CTO Agent Response
                   ↓ (if frontend/backend task)
              Delegate to fe/be subagents
                   ↓
              CEO Consolidates & Reports
```

## Skills Shared
- CEO skills: Mission alignment, 6-dept coverage, decision filter, delegation
- CTO skills: Repo naming, branching, infrastructure, testing, constraints
- fe skills: KMP, Compose, frontend hexagonal architecture
- be skills: Ktor, MongoDB, backend hexagonal architecture

## Hexagonal Architecture Overview
Arzov enforces hexagonal (ports and adapters) / DDD architecture for all projects:
- Core domain logic isolated from external dependencies
- Adapters for external services (databases, APIs, UI)
- Ports define interfaces for adapter implementation
- English-only code/docs, parametric configs (no hardcoded values)

## Frontend Structure (Generic Placeholders)
- `infra/`: Infrastructure layer (network clients, device APIs)
- `infra/{view}/remote/`: Remote data sources for specific views
- `domain/`: Core business logic, use cases
- `ui/`: Compose UI layer, view models
- `shared/`: Cross-feature shared components
- `_config/`: Parametric configuration (no hardcoded values)

## Backend Structure (Generic Placeholders)
- `ui/{view}/web/`: Web endpoints for specific views (1:1 alignment with frontend `infra/{view}/remote/`)
- `domain/`: Core business logic, use cases
- `data/`: Adapters for databases, external APIs
- `shared/`: Cross-module shared components
- `_config/`: Parametric configuration (no hardcoded values)

## 1:1 Alignment Rule
Strict 1:1 alignment between frontend and backend view layers:
- Frontend: `infra/{view}/remote/` (data sources for view)
- Backend: `ui/{view}/web/` (endpoints for view)
Example: Frontend `infra/stg/remote/` ↔ Backend `ui/stg/web/`

## Shared/ and _config/ Conventions
- `shared/`: Reusable components, utilities, domain models shared across layers (never duplicate code without extracting reusable components)
- `_config/`: All tweakable values (API URLs, timeouts, credentials) stored as parametric configs; never hardcoded

## Available Agents
| Agent ID | Role | Reports To | Tech Stack |
|---------|------|------------|------------|
| `ceo` | CEO Agent | - | Strategic orchestration, mission alignment |
| `cto` | CTO Agent | CEO | GitFlow, Terraform, GCP, CI/CD, testing gates |
| `fe` | Frontend Engineer | CTO | KMP, Jetpack Compose, Hexagonal Architecture |
| `be` | Backend Engineer | CTO | Ktor, MongoDB, Hexagonal Architecture |

## Future Expansion
- Add CDO, CFO, CMO, CLO, CSO agents following same pattern
- Integrate project-specific folders (e.g., `streeling/`) as multi-root in workspace