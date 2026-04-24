# Project Structure Standards

## Local Project Structure

**Critical rule:** Each project must have its own independent Git repository within a dedicated project folder.

**Directory structure:**
```
{project-name}/                 # Project root folder (e.g., streeling/)
├── {project-code}-api/         # Independent Git repo for backend
├── {project-code}-web/         # Independent Git repo for web app
├── {project-code}-app/         # Independent Git repo for mobile app
└── {project-code}-infra/       # Independent Git repo for infrastructure
```

**Workspace .gitignore Configuration:**
- Add the project folder to the workspace `.gitignore` to prevent tracking of sub-repositories: `{project-name}/`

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

**Key principle:**
- Each repo inside the project folder is a **completely independent Git repository** with its own `.git` directory.
- The Arzov workspace itself is also a Git repo (separate from any project repos).
- Project folders must be listed in the workspace `.gitignore` to prevent the workspace repo from tracking sub-repos.
- This isolation allows teams to manage project repos independently while maintaining Arzov workspace integrity.

**Example (Streeling project - hypothetical example, code `str`):**
```
streeling/                   # ignored by the Arzov workspace
├── str-api/                 # git init'd, pushed to Arzov/str-api
├── str-web/                 # git init'd, pushed to Arzov/str-web
├── str-app/                 # git init'd, pushed to Arzov/str-app
└── str-infra/               # git init'd, pushed to Arzov/str-infra

.github/memory/streeling/    # Project tracking (in Arzov workspace)
├── project-state.md         # Current status and milestones
├── decisions.log            # Decision history
└── progress.lock            # Machine-readable state
```

**Validation checklist:**
- Project folder exists in the workspace root and is named for the project (for example `streeling/`).
- Project folder contains only repository subfolders (no extra files like README.md or .gitignore).
- The workspace `.gitignore` contains the project folder (`streeling/`).
- Each repo folder inside the project folder has its own `.git` directory.
- The project folder is not tracked by the parent workspace Git repository.
- Each child repo folder follows the naming convention `{project-code}-{layer}`.
- Project memory exists under `.github/memory/{project-name}/`.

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