# Agents

| Agent | Role | Trigger | Invocation |
|-------|------|---------|------------|
| `@ceo` | Strategic orchestrator | Decisions, planning, initiatives, delegation | Direct: `@ceo <request>` |
| `@cto` | Technical execution | Architecture, repos, infra, CI/CD, code standards | Direct: `@cto <request>` or delegated by CEO |
| `@fe` | Frontend Engineer | KMP/Compose UI, use cases, remote repos, entities | Delegated by CTO via `task(subagent_type="fe", ...)` |
| `@be` | Backend Engineer | Ktor routes, use cases, MongoDB repos, entities | Delegated by CTO via `task(subagent_type="be", ...)` |

## Agent Files

- `.opencode/agents/ceo.md`
- `.opencode/agents/cto.md`
- `.opencode/agents/fe.md`
- `.opencode/agents/be.md`
