# Arzov Workspace

Central hub for Arzov multi-agent orchestration in VS Code. Contains CEO and CTO agents for strategic and technical execution.

## Setup

1. Clone this repo: `git clone <repo-url> arz-workspace`
2. Open in VS Code: `code arzov.code-workspace`
3. Install recommended extensions (GitHub Copilot, Copilot Chat)

## Usage

- **CEO Agent**: `@ceo` for strategic decisions and delegation
- **CTO Agent**: `@cto` for technical architecture and execution
- CEO automatically delegates technical tasks to CTO

## Documentation

- [Architecture](docs/architecture.md) — Agent hierarchy and delegation flow
- [Agents Catalog](docs/agents-catalog.md) — Available agents and invocation
- [Skills Catalog](docs/skills-catalog.md) — Shared skills and inheritance

## Project Structure

- `.github/agents/` — Agent definitions
- `.github/skills/` — Playbooks and skills
- `docs/` — Detailed documentation
- Future: `streeling/` — Project-specific repos