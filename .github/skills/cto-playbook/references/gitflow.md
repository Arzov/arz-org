# GitFlow Standards

## Branch Strategy

All project repos follow GitFlow. Every branch has a single owner and purpose.

| Branch | Base | Purpose |
|--------|------|---------|
| `master` | — | Production-ready code only. Tagged on every release. |
| `develop` | `master` | Integration branch. Always deployable. |
| `feature/{project-code}-{slug}` | `develop` | New features or enhancements. |
| `release/{version}` | `develop` | Release preparation. Only bugfixes allowed. |
| `hotfix/{project-code}-{slug}` | `master` | Urgent production fixes. |

Branch naming examples:
```
feature/stg-team-management
feature/stg-match-scheduler
release/1.2.0
hotfix/stg-login-crash
```

---

## Workspace Branch Alignment Rule

`arz-workspace` always mirrors the active branch of its submodules.

- When child repos are on `feature/X`, arz-workspace is also on `feature/X`
- The workspace commit pins the submodule pointers to the HEAD of that feature branch
- This ensures VS Code Source Control shows consistent state across all repos

---

## Starting a New Feature

Triggered by CEO delegation: _"Initiate feature `{slug}` in `{affected repos}`"_

### Step 1 — Create feature branches in all affected child repos
```bash
# Repeat for each affected repo
git -C {project-name}/{repo-name} checkout develop
git -C {project-name}/{repo-name} pull origin develop
git -C {project-name}/{repo-name} checkout -b feature/{project-code}-{slug}
git -C {project-name}/{repo-name} push -u origin feature/{project-code}-{slug}
```

### Step 2 — Create matching branch in arz-workspace and update submodule pointers
```bash
# In arz-workspace root
git checkout develop && git pull origin develop
git checkout -b feature/{project-code}-{slug}

# Stage updated submodule pointers (they now point to the feature branch HEAD)
git add {project-name}/
git commit -m "chore: start feature/{project-code}-{slug}"
git push -u origin feature/{project-code}-{slug}
```

---

## Completing a Feature

### Step 1 — Merge in each child repo
```bash
git -C {project-name}/{repo-name} checkout develop
git -C {project-name}/{repo-name} merge --no-ff feature/{project-code}-{slug}
git -C {project-name}/{repo-name} push origin develop
git -C {project-name}/{repo-name} push origin --delete feature/{project-code}-{slug}
```

### Step 2 — Sync and merge in arz-workspace
```bash
# Pull latest develop pointers from child repos
git submodule update --remote {project-name}/{repo-name}

# Stage and commit the updated pointers
git add {project-name}/
git commit -m "chore: sync submodules after feature/{project-code}-{slug} merge"

# Merge workspace feature branch into develop
git checkout develop
git merge --no-ff feature/{project-code}-{slug}
git push origin develop
git branch -d feature/{project-code}-{slug}
git push origin --delete feature/{project-code}-{slug}
```

---

## Hotfix Workflow

Hotfixes branch from `master`, not `develop`.

```bash
# Create hotfix
git -C {project-name}/{repo-name} checkout master && git pull origin master
git -C {project-name}/{repo-name} checkout -b hotfix/{project-code}-{slug}

# After fix: merge into BOTH master and develop
git -C {project-name}/{repo-name} checkout master
git -C {project-name}/{repo-name} merge --no-ff hotfix/{project-code}-{slug}
git -C {project-name}/{repo-name} tag -a v{patch-version}
git -C {project-name}/{repo-name} checkout develop
git -C {project-name}/{repo-name} merge --no-ff hotfix/{project-code}-{slug}
git -C {project-name}/{repo-name} push origin master develop --tags
git -C {project-name}/{repo-name} push origin --delete hotfix/{project-code}-{slug}
```

Mirror the same branch flow in arz-workspace following the same pattern as features.

---

## .gitmodules Branch Tracking

Each submodule tracks `develop` by default. Configure it once per submodule:
```bash
git config -f .gitmodules submodule.{project-name}/{repo-name}.branch develop
git commit -am "chore: set submodule default branch to develop"
```

To pull the latest `develop` from all submodules at once:
```bash
git submodule update --remote
git add .
git commit -m "chore: sync all submodules to latest develop"
```
