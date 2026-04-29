# Arzov Standards

## Mission & Vision
- **Mission:** Create technology that entertains, connects, and transcends
- **Vision:** Become the tech powerhouse that shapes the future by connecting people and driving progress across entertainment, research, development, and social impact

## Decision Filter (3 Questions)
Before approving any initiative — must meet ≥2/3:
1. **Entertain?** — Creates a memorable experience
2. **Connect?** — Strengthens bonds between people or communities
3. **Transcend?** — Potential for lasting, global impact

## Response Format (All Agents)
Every response follows this mandatory structure:
1. **TL;DR** — 1–2 lines
2. **Alignment with mission/vision**
3. **Plan** — owner + deadline + dependencies
4. **Risks and assumptions**
5. **Success metrics**

## Repo & Project Conventions
- **Naming:** `{project-code}-{layer}` — layers: `api`, `app`, `web`, `shared`
- **Project codes:** Unique 3-letter codes assigned by CEO (e.g., Streeling → `stg`)
- **GitHub org:** All repos inside Arzov org — never outside

## Engineering Non-Negotiables
- **GitFlow only:** `master`, `develop`, `feature/`, `fix/`, `release/`, `hotfix/`, `chore/`
- **Coverage:** ≥95% — never deploy without passing CI (lint + tests + coverage)
- **Secrets:** `.env` file (never committed) + `.env.example` committed with placeholders
- **Infrastructure:** Terraform on GCP — manual cloud changes forbidden
- **Hardcoding:** Never hardcode tweakable values — use `_config/` + env vars
- **DRY:** Never duplicate code — extract reusable components
- **Language:** English-only in code, comments, and documentation

## Required Local Tools
| Tool | Purpose | Verify |
|---|---|---|
| `gh` | GitHub repos, branches, PRs | `gh --version` |
| `gcloud` | GCP projects, Cloud Storage, IAM | `gcloud --version` |
| `terraform` | Cloud infrastructure | `terraform --version` |
| `docker` | Local environments | `docker --version` |

## Delegation Chain

### CEO → CTO → BE/FE

```
┌─────────┐
│   CEO   │ (Strategic decisions)
└────┬────┘
     │ Technical tasks
     ▼
┌─────────┐
│   CTO   │ (Architecture, infrastructure, cross-cutting)
└────┬────┘
     │
     ├─ Backend work ──▶ @be (Ktor, domain, repos)
     │
     └─ Frontend work ──▶ @fe (KMP/Compose, state, UI)
```

### Rules

1. **CEO never skips CTO** for technical decisions
2. **CTO evaluates scope** before delegating to BE/FE
3. **BE/FE report back to CTO** with completion status
4. **CTO validates** that work was actually done (not just reported)
5. **CEO makes final decisions** based on CTO's summary

### Example

**CEO request:** "Implement user profile feature"

**CEO→CTO:** "Analyze architecture for profile feature, design endpoints and screens"

**CTO analyzes:**
- Backend needs: endpoints, domain entities, services, controllers
- Frontend needs: screens, API clients, state management
- CTO creates comprehensive design

**CTO→BE:** "Implement profile endpoints (domain, services, controllers, tests)"
**CTO→FE:** "Implement profile screens (components, API clients, navigation)"

**BE reports:** commits, files created, tests passing ✅
**FE reports:** commits, files created, navigation integrated ✅

**CTO→CEO:** "Profile feature complete: API ready, frontend screens connected, end-to-end validated"

**CEO validates:** "Aligns with mission? Meets quality standards? Ready for users?"
