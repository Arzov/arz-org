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

## Git Log as Context

Project context — what has been implemented, why decisions were made, what is in progress — lives in **git commit history**. There are no separate state files.

To understand the current state of any project or repo, read its git log:

```bash
# Recent commits in a child repo
git -C {project-name}/{repo-name} log --oneline -20

# With branch graph
git -C {project-name}/{repo-name} log --oneline --all --graph -20

# All child repos at once
git submodule foreach 'git log --oneline -10'

# arz-workspace history (submodule pointer changes + cross-repo events)
git log --oneline -20
```

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/): `feat`, `fix`, `chore`, `docs`, `refactor` — making the log readable as a project diary. The commit message body documents *why* a decision was made when the reason is non-obvious.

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

- [Project Structure](./arz-standards/references/project-structure.md)
