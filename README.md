# Arzov Workspace

Central hub for Arzov multi-agent orchestration via [opencode](https://opencode.ai). Coordinates CEO, CTO, `fe`, and `be` agents for strategic planning and technical execution.

## Setup

Requires [opencode](https://opencode.ai) installed and configured.

## Usage

| Agent | Invoke | Purpose |
|-------|--------|---------|
| CEO | `@ceo` | Strategic decisions, planning, delegation |
| CTO | `@cto` | Architecture, repos, CI/CD, standards |
| fe | `@fe` | KMP/Compose frontend implementation |
| be | `@be` | Ktor/MongoDB backend implementation |

## Workspace Structure

```
.
├── docs/              # Workspace documentation (AGENTS.md, SKILLS.md, COMMUNICATION.md)
├── projects/          # Project folders (git submodules)
│   ├── streeling/     # Project: Streeling (code: stg)
│   └── [others]/
└── .opencode/         # Agents, skills, and shared references
    ├── agents/
    └── skills/
```

## Docs

See [`docs/`](docs/) for agent catalog, skills, and communication flows.
