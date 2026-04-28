---
name: arz-standards
description: "Arzov shared standards and constraints. Use for any Arzov project, CEO/CTO decisions, repo setup, project structure, or company guidelines."
---
# Arzov Shared Standards

Common rules, constraints, and guidelines that apply across all Arzov projects and roles.

## Company Context
- **Company:** Arzov
- **Mission:** Create technology that entertains, connects, and transcends
- **Vision:** Become the tech powerhouse that shapes the future by connecting people and driving progress across entertainment, research, development, and social impact

---

## Key Standards

### Project Code Rule
Projects use unique 3-letter codes:
- Streeling → `stg`
- Each project gets its own code assigned by CEO

### Documentation & Shared Drives Rule
For every new project, create:
- `{project}-loc` — Local development drive
- `{project}-dev` — Development environment drive
- `{project}-prd` — Production environment drive

Each drive must contain the 6 department folders:
- `design/`, `finance/`, `growth/`, `legal/`, `strategy/`, `tech/`

### Repo Naming Convention
- Format: `{project-code}-{layer}`
- Allowed layers: `api`, `app`, `web`, `shared`

Examples:
- `stg-api` — Streeling Backend API
- `stg-app` — Streeling Mobile App

### Required Local Tools

| Tool | Used for | Verify |
|---|---|---|
| `gh` | GitHub repos, branches, PRs | `gh --version` |
| `gcloud` | GCP projects, Cloud Storage, IAM | `gcloud --version` |
| `terraform` | Cloud infrastructure | `terraform --version` |
| `docker` | Local environments | `docker --version` |