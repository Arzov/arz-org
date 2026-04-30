# GitFlow Guide — Arzov

## Branch Strategy
| Branch | Base | Purpose |
|---|---|---|
| `master` | — | Production-ready only |
| `develop` | `master` | Integration branch |
| `feature/{slug}` | `develop` | New features |
| `fix/{slug}` | `develop` | Bug fixes |
| `release/{version}` | `develop` | Release preparation |
| `hotfix/{slug}` | `master` | Urgent production fixes |
| `chore/{slug}` | `develop` | Maintenance tasks |

## Common Operations
```bash
# New feature
git checkout develop && git pull origin develop
git checkout -b feature/{slug}
git push -u origin feature/{slug}

# Complete feature
git checkout develop && git merge --no-ff feature/{slug}
git push origin develop

# Hotfix (merge into BOTH master and develop)
git checkout master && git checkout -b hotfix/{slug}
git checkout master && git merge --no-ff hotfix/{slug} && git tag v{version}
git checkout develop && git merge --no-ff hotfix/{slug}
```

## CD Triggers (GitHub Actions)
- Tag `-dev.x` → DEV environment
- Tag `-rc.x` → PRE-PRD environment
- Tag (no suffix) → PRD environment
