# Repository Standards

All code lives in **GitHub, under the Arzov organization**. No exceptions, no personal accounts.

## Naming Convention
```
{project-code}-{layer}[-{variant}]
```
- `{project-code}` → 3 lowercase letters assigned by the CEO. **Mandatory, always first.**
- `{layer}` → role of the repo (see table below).
- `{variant}` → optional, only when needed to separate platforms or submodules.
- All lowercase, kebab-case, hyphens only.

## Standard Layer Values
| Layer | Purpose |
|-------|---------|
| `app` | Cross-platform mobile app (React Native / Flutter) |
| `ios` | Native iOS app |
| `android` | Native Android app |
| `web` | End-user web application |
| `api` | Backend service / main API |
| `admin` | Internal admin panel |
| `landing` | Marketing / landing site |
| `infra` | Infrastructure as Code (Terraform) |
| `lib` | Shared reusable library |
| `sdk` | Public SDK for third-party integrators |
| `ui` | Design system / shared UI components |
| `docs` | Standalone documentation repo |
| `worker` | Background jobs / async processors |

> New layer values must be added to this playbook by the CTO before being used.

## Examples (project: Streeling, code `str`)
```
Arzov/stg-app       → cross-platform mobile
Arzov/stg-api       → backend
Arzov/stg-admin     → admin panel
Arzov/stg-landing   → marketing site
Arzov/stg-infra     → Terraform + GCP
Arzov/stg-ui        → design system
Arzov/stg-worker    → async jobs
Arzov/stg-sdk       → public SDK
```

## Cross-Project Shared Repos
Use the `arz-` prefix (e.g., `Arzov/arz-ui-core`, `Arzov/arz-eslint-config`).

## Golden Rules
- Project prefix is **mandatory** — no repo without `{project-code}`.
- **One responsibility per repo** — if a repo needs two layers, split it.
- No creative abbreviations — use the standard table only.
- Same `{project-code}` across repos, shared drives, tags, and all artifacts.
- **Every new project gets its own folder with independent Git repos inside** — never nest Arzov repos inside project folders.
