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

### 3. Create Google Drive Shared Drives

> **Required tool**: `rclone` configured with a `gdrive` remote.
> Check: `rclone version` — if missing: `brew install rclone && rclone config`
> See [Required Local Tools](../../arz-standards/SKILL.md#Required-Local-Tools) for full setup.

Once `rclone` is ready, create both drives and all department folders:

```bash
# Create department folders in -dev drive
for folder in design finance growth legal strategy tech; do
  rclone mkdir "gdrive:{project-name}-dev/$folder"
done

# Create department folders in -prd drive
for folder in design finance growth legal strategy tech; do
  rclone mkdir "gdrive:{project-name}-prd/$folder"
done
```

- Grant appropriate access permissions per department via Google Drive web UI

### 4. Initialize Project Memory

Per the [Dual Mirror Memory Rule](../../arz-standards/SKILL.md#Dual-Mirror-Memory-Rule), memory must be created in **both** locations:

```bash
mkdir -p .github/memory/{project-name}
mkdir -p .claude/memory/{project-name}
```

Copy and customize the following templates into **each** location:
- [Project State Template](../../arz-standards/references/project-state-template.md) → `project-state.md` (both)
- [Decisions Log Template](../../arz-standards/references/decisions-log-template.md) → `decisions.log` (both)
- [Progress Lock Template](../../arz-standards/references/progress-lock-template.json) → `.github/memory/{project-name}/progress.lock` only

Commit all memory files to the workspace repo.

### 5. Define the Mini Company Plan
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

### 6. Delegate Repository Creation to CTO
- Hand off the project folder to the CTO
- Provide the project code and Mini Company Plan
- CTO will:
  - Create repositories on GitHub under the Arzov organization
  - Apply naming conventions: `{project-code}-{layer}`
  - Set up GitFlow branching and CI/CD
  - Configure infrastructure and coding standards

### 7. Register Project Repos as Git Submodules
Once the CTO has created the project repositories on GitHub, register each one as a git submodule in the workspace:
```bash
git submodule add https://github.com/Arzov/{repo-name}.git {project-name}/{repo-name}
```
- Repeat for each repository in the project (e.g., `str-api`, `str-app`)
- This links `arz-workspace` to the exact commit of each child repo
- Commit `.gitmodules` and the new submodule entries to the workspace repo

### 8. Update VS Code Workspace File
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
