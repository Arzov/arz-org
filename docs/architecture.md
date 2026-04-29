# Architecture Overview

For technical architecture standards, see [CTO Skill](.opencode/skills/cto-playbook/SKILL.md).

## Agent Hierarchy
- CEO (@ceo) → CTO (@cto) → Frontend Engineer (@fe) / Backend Engineer (@be)

## Agent Communication
- CEO delegates to CTO using: `runSubagent(subagent="cto", prompt="...")`
- CTO delegates to fe/be using: `task(subagent_type="fe", prompt="...")` (Note: actual tool is `task` with `subagent_type`)

## Quick Reference
### Workspace Structure
- Root: `arz-workspace/` (central hub for Arzov multi-agent orchestration)
  - `docs/`: Usage documentation, agent communication patterns
  - `.opencode/skills/`: Agent-specific playbooks (CEO, CTO, fe, be)
  - Project folders (e.g., `streeling/`): Project-specific codebases as git submodules

### How to Use the System
1. Submit strategic requests to CEO Agent (@ceo)
2. CEO delegates technical tasks to CTO Agent (@cto)
3. CTO delegates frontend/backend implementation to @fe / @be subagents
4. All agents follow standardized response formats and playbook rules

### Links to Detailed Docs
- [CTO Playbook](.opencode/skills/cto-playbook/SKILL.md): Technical architecture, repo standards, CI/CD, testing
- [CEO Playbook](.opencode/skills/ceo-playbook/SKILL.md): Strategic alignment, project codes, delegation rules
- [Arzov Standards](.opencode/skills/arz-standards/SKILL.md): Shared company-wide standards
