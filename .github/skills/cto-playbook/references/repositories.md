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
Arzov/str-app       → cross-platform mobile
Arzov/str-api       → backend
Arzov/str-admin     → admin panel
Arzov/str-landing   → marketing site
Arzov/str-infra     → Terraform + GCP
Arzov/str-ui        → design system
Arzov/str-worker    → async jobs
Arzov/str-sdk       → public SDK
```

## Cross-Project Shared Repos
Use the `arz-` prefix (e.g., `Arzov/arz-ui-core`, `Arzov/arz-eslint-config`).

## Workspace Integration

Every project repo must be registered as a **git submodule** in `arz-workspace` after creation. This links the workspace to the exact commit of each child repo and makes them visible in the VS Code multi-root workspace.

**After creating a repo on GitHub**, notify the CEO to run:
```bash
git submodule add https://github.com/Arzov/{repo-name}.git {project-name}/{repo-name}
```

Or run it directly if you have write access to `arz-workspace`:
```bash
# Example for Streeling
git submodule add https://github.com/Arzov/str-api.git streeling/str-api
git submodule add https://github.com/Arzov/str-app.git streeling/str-app
```

Then add each repo as a folder in `arzov.code-workspace`:
```json
{ "name": "{repo-name}", "path": "{project-name}/{repo-name}" }
```

Commit `.gitmodules`, the submodule entries, and `arzov.code-workspace` to the workspace repo.

**Keeping submodules up to date**: When a child repo advances, update the pointer in `arz-workspace`:
```bash
git submodule update --remote {project-name}/{repo-name}
git commit -m "chore: update {repo-name} submodule pointer"
```

## Golden Rules
- Project prefix is **mandatory** — no repo without `{project-code}`.
- **One responsibility per repo** — if a repo needs two layers, split it.
- No creative abbreviations — use the standard table only.
- Same `{project-code}` across repos, shared drives, tags, and all artifacts.
- Every new project gets its own folder inside `arz-workspace`; each repo inside that folder is a git submodule registered in `arz-workspace`.
