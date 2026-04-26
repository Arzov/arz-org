# CEO Project Creation Guide

## Overview
As CEO, you are responsible for setting up the foundational structure of a new project and delegating technical execution to the CTO.

## Step-by-Step Checklist

### 1. Declare the Project Code
- Assign a unique 3-letter lowercase code (e.g., `str` for Streeling)
- Ensure no duplicate codes exist in active Arzov projects
- Document the code decision in project memory

### 2. Create Local Project Folder
- Create a folder in the workspace root: `{project-name}/` (e.g., `streeling/`)
- This folder will contain the project's git submodules (created by CTO)
- Verify the folder is created before delegating to CTO

### 3. Create Project README

Create `{project-name}/README.md` inside the project folder. This is the single entry point for anyone landing on the project — it must answer: what is this, what code identifies it, where are the repos, and where is the documentation.

**Mandatory structure:**

```markdown
# {Project Name}

{One or two sentences describing what the product does and who it is for.}

## Code

`{code}` — used as prefix for all repos, artifacts, and documents related to this project.

## Repos

| Repo | Layer | Description |
|---|---|---|
| [{code}-api](https://github.com/Arzov/{code}-api) | Backend API | {brief description} |
| [{code}-app](https://github.com/Arzov/{code}-app) | Mobile app | {brief description} |

## Google Drive

| Environment | Drive |
|---|---|
| Dev | [{project-name}-dev]({google-drive-url}) |
| Prd | [{project-name}-prd]({google-drive-url}) |

## Memory

Project state, decisions, and progress tracked in `.claude/memory/{project-name}/`.
```

Rules:
- Write the README at folder creation time, even before repos exist — leave repo links as `TBD` and fill them in when the CTO creates them on GitHub.
- Update the Repos table each time a new repo is added to the project.
- Fill in Google Drive URLs once the drives are created (step 4).
- The **Code** section is mandatory — it is the canonical reference for the project's naming convention.

---

### 4. Create Google Drive Shared Drives
- Create `{project-name}-dev` drive in Google Drive
- Create `{project-name}-prd` drive in Google Drive
- In each drive, create the 6 mandatory department folders:
  - `design/`
  - `finance/`
  - `growth/`
  - `legal/`
  - `strategy/`
  - `tech/`
- Grant appropriate access permissions per department
- Update the Google Drive URLs in `{project-name}/README.md`

### 5. Initialize Project Memory
- Create the memory folder: `.claude/memory/{project-name}/` in the workspace
- Copy and customize the following templates:
  - [Project State Template](../../arz-standards/references/project-state-template.md) → `project-state.md`
  - [Decisions Log Template](../../arz-standards/references/decisions-log-template.md) → `decisions.log`
  - [Progress Lock Template](../../arz-standards/references/progress-lock-template.json) → `progress.lock`
- Commit memory files to the workspace repo

### 6. Define the Mini Company Plan
Deliver a plan covering all 6 departments:
- **Design (CDO)**: Initial design direction, brand guidelines, design system approach
- **Finance (CFO)**: Budget allocation, cost projections, financial milestones
- **Growth (CMO)**: Market strategy, user acquisition, growth targets
- **Legal (CLO)**: Regulatory requirements, IP strategy, legal risks
- **Strategy (CSO)**: Product vision, roadmap phases, strategic milestones
- **Tech (CTO)**: Technical architecture, repo structure, infrastructure plan

For each department:
- Define the first deliverable
- Set success metrics
- Identify dependencies and risks

### 7. Delegate Repository Creation to CTO
- Hand off the project folder to the CTO
- Provide the project code and Mini Company Plan
- CTO will:
  - Create repositories on GitHub under the Arzov organization
  - Apply naming conventions: `{project-code}-{layer}`
  - Set up GitFlow branching and CI/CD
  - Configure infrastructure and coding standards

### 8. Register Project Repos as Git Submodules
Once the CTO has created the project repositories on GitHub, register each one as a git submodule in the workspace:
```bash
git submodule add https://github.com/Arzov/{repo-name}.git {project-name}/{repo-name}
```
- Repeat for each repository in the project (e.g., `str-api`, `str-app`)
- This links `arz-workspace` to the exact commit of each child repo
- Commit `.gitmodules` and the new submodule entries to the workspace repo

### 9. Update VS Code Workspace File
Add each new repo as a separate folder in `arzov.code-workspace`:
```json
{ "name": "{repo-name}", "path": "{project-name}/{repo-name}" }
```
- This makes all project repos visible in VS Code Explorer and Source Control
- Commit the updated `arzov.code-workspace` to the workspace repo

## Key Principles
- **Integration**: Project repos are linked to `arz-workspace` as git submodules, enabling version-pinned cross-repo tracking
- **Visibility**: All project repos appear as separate folders in the VS Code workspace for easy navigation
- **Governance**: Memory files track project evolution and decisions in the workspace repo
- **Delegation**: CEO creates the foundation; CTO executes technical setup
- **Consistency**: Use the project code in all artifacts, drives, repos, and documents
