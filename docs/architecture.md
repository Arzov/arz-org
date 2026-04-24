# Arzov Workspace Architecture

## Overview
The `arz-workspace` is the central hub for Arzov multi-agent orchestration in VS Code. It contains specialized agents (CEO, CTO, future C-levels) that collaborate to execute company initiatives.

## Agent Hierarchy
- **CEO Agent**: Strategic orchestrator
  - Delegates technical tasks to CTO via `runSubagent()`
  - Follows CEO playbook for mission alignment, project codes, shared drives
  - Response format: TL;DR → Alignment → Action plan → Risks → Metrics

- **CTO Agent**: Technical executor
  - Handles repos, infrastructure, CI/CD, code standards
  - Follows CTO playbook for GitFlow, Terraform, testing gates
  - Response format: TL;DR → Alignment → Technical plan → Risks → Success metrics

## Delegation Flow
```
User Request → CEO Agent
                   ↓ (if technical)
              runSubagent(cto, prompt)
                   ↓
              CTO Agent Response
                   ↓
              CEO Consolidates & Reports
```

## Skills Shared
- CEO skills: Mission alignment, 6-dept coverage, decision filter, delegation
- CTO skills: Repo naming, branching, infrastructure, testing, constraints

## Future Expansion
- Add CDO, CFO, CMO, CLO, CSO agents following same pattern
- Integrate project-specific folders (e.g., streeling/) as multi-root in workspace