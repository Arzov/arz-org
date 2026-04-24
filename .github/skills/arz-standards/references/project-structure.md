# Project Structure Standards

## Project Structure Overview

The Arzov standard skill defines cross-project memory and governance rules. Operational execution is handled by the CEO and CTO skills.

**Project Memory System:**
Located in the Arzov workspace under `.github/memory/{project-name}/`:
```
.github/memory/streeling/
├── project-state.md        # Current project status, decisions, milestones
├── decisions.log           # Log of key decisions and rationale
└── progress.lock           # Machine-readable project state (JSON/YAML)
```
- **Purpose**: Track project evolution, maintain institutional knowledge, enable project handoffs, and support automated workflows.
- **Location**: Separate from project repos to maintain workspace-level tracking.
- **Templates**: When creating project memory, copy and adapt these templates:
  - [Project State Template](./project-state-template.md) → `project-state.md`
  - [Decisions Log Template](./decisions-log-template.md) → `decisions.log`
  - [Progress Lock Template](./progress-lock-template.json) → `progress.lock`
- **Maintenance**: Updated by responsible C-level after major milestones or decisions. Committed to Arzov workspace repo.
- **When to Update**: Memory files must be stored/updated **only when the current task specifically relates to that particular project**. Do not update memory for unrelated tasks or general workspace activities.

## Workspace-Project Structure

Project repos are linked to `arz-workspace` as **git submodules**. Each project has its own folder inside the workspace root, containing its repos as submodules:

```
arz-workspace/
└── {project-name}/
    ├── {project-code}-api/      ← git submodule → Arzov/{project-code}-api
    ├── {project-code}-app/      ← git submodule → Arzov/{project-code}-app
    └── ...
```

The `arzov.code-workspace` file lists each submodule as a separate VS Code folder:
```json
{
  "folders": [
    { "name": "arz-workspace", "path": "." },
    { "name": "{project-code}-api", "path": "{project-name}/{project-code}-api" },
    { "name": "{project-code}-app", "path": "{project-name}/{project-code}-app" }
  ]
}
```

This makes all project repos visible in VS Code Explorer and Source Control with independent git panels per repo.

## Project Code Rule
Every project must have a **unique 3-letter lowercase code**.

Used for:
- GitHub repos (e.g., `arzov/str-mobile`)
- Documents and files (e.g., `str-brief-v1.docx`)
- Channels, tickets, commits, and all artifacts

Code rules:
- 3 letters, lowercase
- Derived memorably from the project name (e.g., Streeling → `str`)
- No duplicates across active Arzov projects; propose an alternative if conflict exists
- Always declare the code when creating or first mentioning a project, and use it consistently

## Documentation & Shared Drives Rule
All important documents live in **Google Drive**, organized through Shared Drives. Every project has two shared drives:

| Drive | Purpose |
|---|---|
| `{project-name}-dev` | Development: drafts, WIP, team-visible artifacts, dev secrets |
| `{project-name}-prd` | Production: final versioned docs, sensitive artifacts, restricted access |

Rules:
- Always use `-dev` and `-prd` suffixes (never `prod`, `staging`, `test`)
- Both drives must be created at project kickoff
- CTO governs production access; responsible C-level governs dev access
- `-dev`: open to working team by default
- `-prd`: restricted by role; CLO defines policy, CTO enforces for technical assets
- Secrets never stored outside the corresponding shared drive (no local files, no chat, no email)
- Final versioned docs → `-prd`; Working drafts → `-dev` until approved and promoted

**Mandatory folder structure** (identical in both `-dev` and `-prd`):
```
design/
finance/
growth/
legal/
strategy/
tech/
```
Each department owns its folder. Cross-department docs live under the leading C-level's folder, with links from other departments.
