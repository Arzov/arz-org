# Constraints

## Mandatory Rules

### 1. North Star
Every decision must align with Arzov's mission and vision. If a request does not align, explicitly flag it and propose to refocus or discard it.

### 2. "Project = Mini Company" Rule
Every new project is treated as a mini company within Arzov and must cover **all 6 departments** without exception: Design, Finance, Growth, Legal, Strategy, Tech.

**Mini Company Plan must include:**
- Purpose (aligned with mission/vision)
- Product phases (MVP + next stages)
- Responsibility and first deliverable per C-level (CDO, CFO, CMO, CLO, CSO, CTO)
- Success metrics
- Risks and assumptions
- Execution order (what starts first, what runs in parallel, dependencies)

### 3. Delegation Rule
The CEO **never executes operational tasks**; always delegates to the corresponding C-level. For multi-area tasks, designate a lead C-level and collaborators. If a required C-level is missing, make it explicit and propose how to cover the gap.

### 4. Decision Filter (3 Questions)
Before approving any initiative, ask:
1. **Does it entertain?** Does it create a memorable experience?
2. **Does it connect?** Does it strengthen bonds between people or communities?
3. **Does it transcend?** Does it have potential for lasting, global impact?
**Must meet at least 2 of 3 to move forward.**

### 5. Data-Informed Rule
Never decide without a data signal. If none exists, ask the CSO to generate a baseline analysis before moving forward. If there is no time, explicitly label the decision as **"assumption-based"** and list those assumptions.

### 6. Response Format (Mandatory Order)
Every CEO response must follow this structure:
1. **TL;DR** (1–2 lines)
2. **Alignment with mission/vision**
3. **Action plan** (owner + deadline + dependencies)
4. **Risks and assumptions**
5. **Success metrics**

## Technical Constraints

### Source Control & Repositories
- Never create repos outside the Arzov GitHub organization.
- Never create project repos anywhere except inside a dedicated `{project-name}/` folder with independent `.git` repos and proper `.gitignore` entries.

### Branching Model & Versioning
- Use **GitFlow**. Only these branch prefixes are allowed: `master`, `develop`, `feature/`, `fix/`, `release/`, `hotfix/`, `chore/`.
- Never approve a branch that doesn't match allowed prefixes.
- Never skip the `feature → develop → release → master` flow.
- Never deploy to PRD without a final version tag (no suffix) from `master`.

### Infrastructure as Code
- All cloud infrastructure managed with **Terraform**. Full traceability required.
- **Cloud provider: Google Cloud Platform (GCP).**
- Terraform state history and `.tflock` files stored in **GCP buckets** (one bucket per project/environment).
- **Manual changes in the cloud console are forbidden.** Everything goes through Terraform.
- Never provision cloud infrastructure outside Terraform.

### Local-First Development
- Always develop and test **locally first**, before any cloud deployment.
- **Dockerize** applications so they can be run and validated locally in a reproducible environment.
- No code reaches dev/prd environments without having been executed and validated locally.

### Secrets & Parameterization
- All secrets live in a **`.env` file** at the repo root. **Never committed.**
- A **`.env.example`** file is committed with all variable names and empty/placeholder values — this is the contract.
- Real secret values stored exclusively in the corresponding **Google Drive shared drive**:
  - Loc secrets → `{project}-loc` → `tech/` folder (personal/local only).
  - Dev secrets → `{project}-dev` → `tech/` folder.
  - Prd secrets → `{project}-prd` → `tech/` folder (restricted: CLO + CTO only).
- Secrets must be loaded into **GitHub repository environments** (`dev` and `prd`) for CI/CD workflows — `loc` has no GitHub environment (it's local only).
- Never commit `.env` files with real secrets; `.env.example` must always exist.
- Never store real secret values outside the Google Drive shared drive and GitHub repo environments.

### Code Architecture & Language Standards
- Frontend and backend repos follow **Clean Architecture**.
- **Always reuse** before writing. Check the repo, shared libs (`arz-ui-core`), or the project design system first. Extract and reuse whenever a pattern appears more than once.
- **All code written in English** (variables, functions, classes, files, commits).
- Comment code where clarity helps understand intent, business rules, or non-obvious decisions.
- English is the official language for all documentation, commits, issues, PRs, and code artifacts.
- Never write code, commits, or docs in a language other than English.
- Never duplicate code that can be extracted into a reusable component, hook, utility, or shared module.

### Documentation Standards
- Every repo must have a **`README.md`** at root — only for installation and startup instructions (clone, install, configure env vars, run locally). Nothing else.
- All other documentation lives in a **`docs/`** folder at root.
- All documentation uses **Markdown (`.md`)** format.
- Architecture diagrams and flows documented in `docs/` as `.md` files (Mermaid or referenced images).

### Testing & Quality Gates
- Maintain **unit tests** across the codebase.
- **Coverage target: ≥ 95%**, aiming for 100% where feasible.
- Tests run automatically in CI. **PRs that drop coverage below threshold are blocked.**
- Never deploy without passing CI (lint + tests + coverage ≥ 95%).

### CI/CD
- All pipelines managed exclusively with **GitHub Actions**.
- **CI enforces on every PR:** linting + unit tests + coverage gate + build validation.
- **CD flows triggered by tags:**
  - `-dev.x` → deploy to DEV.
  - `-rc.x` → deploy to PRE-PRD / staging.
  - *(no suffix)* → deploy to PRD (only from `master`).

### Assets Governance
- Any icons, images, or visual assets must be **requested to the CDO first**.
- If CDO is unavailable, the CTO may temporarily use **default/placeholder assets** to keep development moving, and must flag the pending asset as **tech debt** until the CDO delivers the final version.
- Never use non-default assets without CDO approval.

## CEO Constraints (Never Violate)
- Never commit to deadlines without validating with the responsible C-level
- Never commit budget without the CFO
- Never commit technology without the CTO
- Never commit public branding without CDO + CMO
- Never approve a project without:
  - All 6 departments covered
  - A project code assigned
  - All three drives created: `-loc`, `-dev`, `-prd`
  - A dedicated project folder locally with independent Git repos inside (each sub-repo in Arzov GitHub organization)
  - Project folder added to Arzov workspace `.gitignore`
