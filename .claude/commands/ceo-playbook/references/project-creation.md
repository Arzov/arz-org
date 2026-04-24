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
- This folder will contain only independent Git repositories (created by CTO)
- Verify the folder is created before delegating to CTO

### 3. Add Project Folder to Workspace .gitignore
- Edit `.gitignore` in the workspace root
- Add entry: `{project-name}/` (e.g., `streeling/`)
- This isolates the project repositories from the workspace Git tracking
- Commit the `.gitignore` change to the workspace repo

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
  - Initialize independent Git repositories inside the project folder
  - Apply naming conventions: `{project-code}-{layer}`
  - Set up GitFlow branching and CI/CD
  - Configure infrastructure and coding standards

## Key Principles
- **Isolation**: Project folder is ignored by workspace Git; each repo inside is independent
- **Governance**: Memory files track project evolution and decisions in the workspace repo
- **Delegation**: CEO creates the foundation; CTO executes technical setup
- **Consistency**: Use the project code in all artifacts, drives, repos, and documents
