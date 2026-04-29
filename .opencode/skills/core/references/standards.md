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
