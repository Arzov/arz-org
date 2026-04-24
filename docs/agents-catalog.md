# Agents Catalog

## Available Agents

### CEO Agent (`@ceo`)
- **Role**: Strategic orchestrator and company leader
- **Trigger**: Decisions, planning, delegation, initiatives
- **Playbook**: CEO playbook (mission, 6-dept rule, project codes, shared drives)
- **Response Format**: TL;DR → Alignment → Action plan → Risks → Metrics
- **Delegation**: Invokes CTO for technical tasks via `runSubagent()`

### CTO Agent (`@cto`)
- **Role**: Technical execution and engineering standards
- **Trigger**: Architecture, repos, infrastructure, CI/CD, code standards
- **Playbook**: CTO playbook (GitFlow, Terraform, testing, constraints)
- **Response Format**: TL;DR → Alignment → Technical plan → Risks → Success metrics
- **Delegation**: None (technical executor)

## Invocation Patterns
- **Manual**: Type `@ceo` or `@cto` in chat for direct interaction
- **Automatic**: CEO detects technical scope and delegates to CTO
- **Hybrid**: Use manual for simple queries, automatic for complex workflows

## Agent Files
- `.github/agents/ceo.agent.md`
- `.github/agents/cto.agent.md`

## Future Agents
- CDO (Design)
- CFO (Finance)
- CMO (Growth)
- CLO (Legal)
- CSO (Strategy)