---
name: arz-standards
description: 'Arzov shared standards and constraints. Use for any Arzov project, CEO/CTO decisions, repo setup, project structure, or company guidelines.'
---

# Arzov Shared Standards

Common rules, constraints, and guidelines that apply across all Arzov projects and roles.

## Company Context

- **Company:** Arzov
- **Mission:** Create technology that entertains, connects, and transcends.
- **Vision:** Become the tech powerhouse that shapes the future by connecting people and driving progress across entertainment, research, development, and social impact.

## Project Creation Process

When creating a new project, follow this standardized process:

### 1. Project Setup (CEO Responsibility)
- Assign unique 3-letter project code
- Create Google Drive shared drives (`{project-name}-dev` and `{project-name}-prd`)
- Define mini-company plan covering all 6 departments

### 2. Repository & Folder Structure (CTO Responsibility)
- Create dedicated project folder locally (`{project-name}/`)
- **Critical**: The project folder must contain only the repository subfolders; no additional files such as README.md, .gitignore, or memory files should be placed inside it.
- Initialize independent Git repositories inside project folder following naming conventions
- Repository names must use the assigned project code and layer format: `{project-code}-{layer}` (for example, `str-api`, `str-ui`)
- Set up project memory in `.github/memory/{project-name}/` using provided templates
- Configure workspace .gitignore to include the project folder (`{project-name}/`) to isolate it from the workspace Git repository
- Initialize GitFlow branching model for each repository
- Set up basic CI/CD pipelines and quality gates
- Configure infrastructure foundations (Terraform, cloud buckets)
- Establish coding standards and architectural patterns

**Validation checklist:**
- Project folder exists in the workspace root and is named for the project (for example `streeling/`).
- Project folder contains only repository subfolders (no extra files like README.md or .gitignore).
- Workspace `.gitignore` includes the project folder (`streeling/`).
- Each child repo folder inside the project folder has its own `.git` directory.
- Child repo folder names follow the convention `{project-code}-{layer}` (for example `str-api`, `str-ui`).
- The project folder is not tracked by the parent workspace Git repository.
- Project memory exists under `.github/memory/{project-name}/`.

### 3. Memory Initialization
Create project memory using templates from this skill:
- Copy [Project State Template](./references/project-state-template.md) → `project-state.md`
- Copy [Decisions Log Template](./references/decisions-log-template.md) → `decisions.log`
- Copy [Progress Lock Template](./references/progress-lock-template.json) → `progress.lock`

**Critical**: Memory files must only be updated when tasks specifically relate to that project.

## Key Standards

- [Project Structure](./references/project-structure.md)
- [Repository Standards](./references/repositories.md)
- [Constraints](./references/constraints.md)