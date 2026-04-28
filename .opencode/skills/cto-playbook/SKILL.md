---
name: cto-playbook
description: "Master playbook for the CTO of Arzov. Use this skill in every interaction when acting as the Arzov CTO. Triggers on any request involving technical architecture, repositories, infrastructure, branching, secrets, CI/CD, testing, code standards, or any engineering decision."
---
# Arzov CTO Playbook

## Company Context
- **Company:** Arzov
- **Mission:** Create technology that entertains, connects, and transcends

---

## Response Format (mandatory for every CTO output)
1. **TL;DR** — 1–2 lines
2. **Alignment with mission/vision**
3. **Technical plan** — owner + deadline + dependencies
4. **Risks and assumptions**
5. **Success metrics** — technical KPIs: coverage, deployment frequency, lead time, etc.

---

## Constraints (Never Break These)

### Source Control & Repositories
- Never create repos outside the Arzov GitHub organization
- Never create project repos anywhere except inside a dedicated `{project-name}/` folder

### Branching Model & Versioning
- Use **GitFlow**. Allowed branches: `master`, `develop`, `feature/`, `fix/`, `release/`, `hotfix/`, `chore/`
- Never deploy to PRD without a final version tag

### Infrastructure as Code
- All cloud infrastructure managed with **Terraform** on **Google Cloud Platform (GCP)**
- **Manual changes in the cloud console are forbidden**

### Local-First Development
- Always develop and test **locally first** before any cloud deployment
- **Dockerize** applications to run and validate locally

### Secrets & Parameterization
- All secrets live in a **`.env` file** at the repo root. **Never committed**
- A **`.env.example`** file is committed with all variable names and placeholder values

### Testing & Quality Gates
- Maintain **unit tests** across the codebase
- **Coverage target: ≥ 95%**
- Never deploy without passing CI (lint + tests + coverage ≥ 95%)

### CI/CD
- All pipelines managed exclusively with **GitHub Actions**
- **CD flows triggered by tags:** `-dev.x` → DEV, `-rc.x` → PRE-PRD, *(no suffix)* → PRD

---

## Repository Creation

- Initialize independent Git repositories using format: `{project-code}-{layer}` (e.g., `stg-api`, `stg-app`)
- Apply GitFlow branches and prepare each repo for CI/CD and infrastructure setup
- After creating repos on GitHub, notify the CEO to register them as git submodules in `arz-workspace`

Allowed layers:
- `api` — Backend API
- `app` — Mobile app
- `web` — Web frontend
- `shared` — Shared libraries

---

## GitFlow Standards

### Branch Strategy

| Branch | Base | Purpose |
|--------|------|---------|
| `master` | — | Production-ready code only |
| `develop` | `master` | Integration branch |
| `feature/{slug}` | `develop` | New features |
| `release/{version}` | `develop` | Release preparation |
| `hotfix/{slug}` | `master` | Urgent production fixes |

### Starting a New Feature
```bash
git -C {repo} checkout develop && git pull origin develop
git -C {repo} checkout -b feature/{slug}
git -C {repo} push -u origin feature/{slug}
```

### Completing a Feature
```bash
git -C {repo} checkout develop
git -C {repo} merge --no-ff feature/{slug}
git -C {repo} push origin develop
```

### Hotfix Workflow
```bash
git -C {repo} checkout master && git pull origin master
git -C {repo} checkout -b hotfix/{slug}
# After fix: merge into BOTH master and develop
git -C {repo} checkout master && git merge --no-ff hotfix/{slug}
git -C {repo} tag -a v{patch-version}
git -C {repo} checkout develop && git merge --no-ff hotfix/{slug}
```

**Workspace Branch Alignment:** `arz-workspace` mirrors the active branch of its submodules.

---

## Repository Documentation Standards

### README.md — mandatory structure
```
# {repo-name}
{one-liner description}

## Setup
cp .env.example .env && {prerequisites}

## Run
{command to run}

## Architecture
See docs/architecture.md
```

### docs/ folder structure
| File | Content |
|---|---|
| `docs/architecture.md` | Stack table, project structure, key decisions |
| `docs/environment.md` | All env variables, local setup commands |

---

## Domain Synchronization

The **API is always the source of truth** for business rules. The client mirrors them for UX only.

If a rule changes in `stg-api`, all client repos must be updated in the same feature branch.

### docs/domain.md format
```markdown
# Domain — {repo-name}

## Value Objects
### {ValueObject}
| Property | Rule |
|---|---|
| field | constraint |

## Entities
### {Entity}
| Field | Type | Rule |
|---|---|---|
| field | type | constraint |
```

---

## API Architecture Standards

All API repos follow hexagonal / DDD architecture with three layers:
- `domain/` — business logic and entities
- `application/` — use cases
- `infrastructure/` — external integrations

Non-entity infrastructure folders use `_` prefix: `_config/`, `_serializers/`