# Arzov Workspace

Central hub for Arzov multi-agent orchestration in VS Code. Contains CEO, CTO, `fe` (Frontend), and `be` (Backend) agents for strategic, technical, and execution tasks.

## Setup

1. Clone this repo: `git clone <repo-url> arz-workspace`
2. Open in VS Code: `code arzov.code-workspace`
3. Install recommended extensions (GitHub Copilot, Copilot Chat)

## Usage

- **CEO Agent**: `@ceo` for strategic decisions and delegation
- **CTO Agent**: `@cto` for technical architecture and execution
- **fe (Frontend Engineer)**: `@fe` for KMP/Compose frontend tasks
- **be (Backend Engineer)**: `@be` for Ktor/MongoDB backend tasks
- CEO automatically delegates technical tasks to CTO
- CTO delegates frontend/backend tasks to `fe`/`be` respectively

## Documentation

- [Architecture](docs/architecture.md) — Agent hierarchy, hexagonal architecture, and alignment rules
- [Agents Catalog](docs/agents-catalog.md) — Available agents and invocation
- [Skills Catalog](docs/skills-catalog.md) — Shared skills and inheritance

## Project Structure

- `.opencode/agents/` — Agent definitions
- `.opencode/skills/` — Playbooks and skills
- `docs/` — Detailed documentation
