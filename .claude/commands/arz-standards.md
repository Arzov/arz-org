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

## Memory and Governance

The Arzov standard skill defines cross-project memory and shared governance rules. Individual task ownership lives in the CEO and CTO skills.

### Dual Mirror Memory Rule

Project memory lives in **two locations simultaneously** — one per agentic CLI:

| Location | Read by |
|---|---|
| `.github/memory/{project-name}/` | GitHub Copilot agents |
| `.claude/memory/{project-name}/` | Claude Code agents |

**Both locations are always a perfect mirror of each other.**

> Whichever agent executes a task — Claude Code or GitHub Copilot — it MUST update memory in **both** locations before finishing. Never update one without the other. This ensures any agent picking up work next has the full current state regardless of which tool it is.

### Memory Initialization
When creating a new project, initialize memory in **both** locations:

```
.github/memory/{project-name}/
├── project-state.md
├── decisions.log
└── progress.lock

.claude/memory/{project-name}/
├── project-state.md
├── decisions.log
└── (no progress.lock — JSON state lives only in .github/memory/)
```

Use the templates from this skill:
- Copy [Project State Template](./arz-standards/references/project-state-template.md) → `project-state.md` (both locations)
- Copy [Decisions Log Template](./arz-standards/references/decisions-log-template.md) → `decisions.log` (both locations)
- Copy [Progress Lock Template](./arz-standards/references/progress-lock-template.json) → `.github/memory/{project-name}/progress.lock` only

**Critical**: Memory files must only be updated when tasks specifically relate to that project.

## Required Local Tools

These tools must be installed and authenticated before executing any Arzov workflow. Check first; install if missing.

### GitHub CLI (`gh`)
Used by the CTO for all GitHub operations: repo creation, branch management, PRs, settings.

```bash
# Check
gh --version

# Install (macOS)
brew install gh

# Authenticate
gh auth login
# → choose GitHub.com → HTTPS → Login with a web browser
```

### Google Drive CLI (`rclone`)
Used by the CEO for all Google Drive operations: creating Shared Drives, folders, uploading files.

```bash
# Check
rclone version

# Install (macOS)
brew install rclone

# Configure Google Drive (run once)
rclone config
# → n (new remote) → name: gdrive → Storage: drive → leave client_id blank
# → scope: drive → root_folder_id: blank → service_account: blank
# → advanced: n → auto config: y (browser will open for OAuth)
# → team drive: y if using Shared Drives → confirm
```

Common `rclone` commands for Arzov workflows:
```bash
# Create a folder in a Shared Drive
rclone mkdir "gdrive:{drive-name}/{folder}"

# List contents
rclone ls "gdrive:{drive-name}/"
```

> **Rule**: If either tool is not installed or not authenticated, install and authenticate before proceeding with any task that requires it. Never skip this step.

## Key Standards

- [Project Structure & Memory](./arz-standards/references/project-structure.md)
