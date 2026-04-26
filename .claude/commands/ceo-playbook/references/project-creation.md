# CEO Project Creation Guide

## Overview
As CEO, you are responsible for setting up the foundational structure of a new project and delegating technical execution to the CTO.

## Step-by-Step Checklist

### 1. Declare the Project Code
- Assign a unique 3-letter lowercase code (e.g., `str` for Streeling)
- Ensure no duplicate codes exist in active Arzov projects

### 2. Create Local Project Folder
- Create a folder in the workspace root: `{project-name}/` (e.g., `streeling/`)
- This folder will contain the project's git submodules (created by CTO)
- Verify the folder is created before delegating to CTO

### 3. Create Project README

Create `{project-name}/README.md` inside the project folder. This is the single entry point for anyone landing on the project — it must answer: what is this, what code identifies it, where are the repos, and where is the documentation.

See [Project README Standard](../ceo-playbook.md#Project-README-Standard) for the mandatory structure.

Rules:
- Write the README at folder creation time, even before repos exist — leave repo links as `TBD` and fill them in when the CTO creates them on GitHub.
- Update the Repos table each time a new repo is added to the project.
- Fill in Google Drive URLs once the drives are created (step 4).

---

### 4. Create Google Drive Shared Drives
- Create `{project-name}-loc` drive in Google Drive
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
- Update the Repos table in `{project-name}/README.md` with the GitHub links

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
- **Delegation**: CEO creates the foundation; CTO executes technical setup
- **Consistency**: Use the project code in all artifacts, drives, repos, and documents
