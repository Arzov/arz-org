# Arzov Engineering Standards

Technical standards enforced by the CTO. All engineering work must comply with these non-negotiable rules.

## Engineering Non-Negotiables
- **GitFlow only:** `master`, `develop`, `feature/`, `fix/`, `release/`, `hotfix/`, `chore/`
- **Coverage:** ≥95% — never deploy without passing CI (lint + tests + coverage)
- **Secrets:** `.env` file (never committed) + `.env.example` committed with placeholders
- **Infrastructure:** Terraform on GCP — manual cloud changes forbidden
- **Hardcoding:** Never hardcode tweakable values — use `_config/` + env vars
- **DRY:** Never duplicate code — extract reusable components

## Required Local Tools
| Tool | Purpose | Verify |
|---|---|---|
| `gh` | GitHub repos, branches, PRs | `gh --version` |
| `gcloud` | GCP projects, Cloud Storage, IAM | `gcloud --version` |
| `terraform` | Cloud infrastructure | `terraform --version` |
| `docker` | Local environments | `docker --version` |

## Cross-Reference
- Full mission, vision, and decision filters: `.opencode/skills/core/references/standards.md`
- Language standard (English-only): `.opencode/skills/core/references/standards.md`
