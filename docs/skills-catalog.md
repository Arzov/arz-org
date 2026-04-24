# Skills Catalog

## Shared Skills Across Agents

### CEO Skills
- **Mission Alignment**: Every decision aligns with "entertain, connect, transcend"
- **6-Department Coverage**: Projects cover Design, Finance, Growth, Legal, Strategy, Tech
- **Project Codes**: Unique 3-letter codes (e.g., Streeling → `str`)
- **Shared Drives**: Create `{project}-dev` and `{project}-prd` with mandatory folders
- **Delegation Rule**: CEO delegates operations to C-levels
- **Decision Filter**: 3 questions (entertain? connect? transcend?) - meet 2/3
- **Data-Informed**: Use signals; label assumptions if none
- **Response Structure**: TL;DR → Alignment → Action plan → Risks → Metrics

### CTO Skills
- **Repo Naming**: `{project-code}-{layer}` (e.g., `str-api`)
- **GitFlow**: main/develop/feature/fix/release/hotfix/chore branches
- **Infrastructure**: Terraform on GCP; no manual changes
- **Local-First**: Dockerized development and testing
- **Secrets**: .env files + Google Drive shared drives
- **Architecture**: Clean Architecture, English-only, parametric configs
- **Documentation**: README.md (install only) + docs/ folder
- **Testing**: ≥95% coverage; CI blocks low coverage
- **CI/CD**: GitHub Actions; tag-triggered deploys
- **Assets**: Request from CDO; flag tech debt
- **Constraints**: 12 unbreakable rules (no external repos, no non-GitFlow, etc.)

## Skill Inheritance
- All agents inherit CEO playbook base
- C-level agents add specialized skills from their playbooks
- Skills are enforced via agent instructions and playbook references

## Skill Files
- `.github/skills/ceo-playbook/SKILL.md`
- `.github/skills/cto-playbook/SKILL.md`