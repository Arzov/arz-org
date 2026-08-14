# Arzov Agent Graph

OpenCode supports two delegation levels; Claude subagents cannot spawn subagents, so its main thread mechanically dispatches leader-authored leaf envelopes.

```text
org-ceo
├── tch-cto
│   └── tch-developer
└── grw-cgo
    └── grw-social-acquisition
```

## Ownership

| Agent | Accountability | Delegates to |
|---|---|---|
| `org-ceo` | Strategy · clarification · Planning · SDD intent · cross-department fan-in | `tch-cto`, `grw-cgo` |
| `tch-cto` | Architecture · executable tests · technical plan · technical fan-in | `tch-developer` |
| `tch-developer` | Bounded production implementation and evidence | None |
| `grw-cgo` | Growth strategy · authorized execution · Growth fan-in | `grw-social-acquisition` |
| `grw-social-acquisition` | Bounded research · drafts · authorized execution · evidence | None |

- Design, Finance, Legal, and Strategy have no separate leader; the CEO or a named human owns that work.
- Leaves never delegate. Leaders author complete envelopes and retain fan-in.

## Tool Authority

- Any agent may use runtime-exposed file, shell, Git, GitHub, validation, infrastructure, publication, advertising, outreach, analytics, or service tools when the approved envelope names the exact action.
- Roles define accountability, not a second tool-permission system. The runtime, operating system, GitHub, and external provider decide effective capability.
- Clear bounded operations covered by an approved decision proceed without per-command confirmation.
- Irreversible, credential-exposing, ambiguous, or wide-blast actions require warning and exact human confirmation.
- Sensitive access must be necessary to the envelope; never print, copy, persist, or expose secrets unnecessarily.
- Python/custom executable scripts require prior explanation and explicit human approval.

### Runtime Enforcement

- OpenCode: normal read/edit/Bash/external tools allowed; destructive, Python, and sensitive patterns use `ask`; delegation remains graph-scoped.
- Claude: agents list Bash and normal tools; session settings use `ask` for destructive, Python, and sensitive patterns.
- These are declarative prompts/settings, not OS isolation. Provider/managed settings may impose stricter limits.
- After runtime/agent/skill changes, restart OpenCode and Claude.

## Delegation

Every package states all ten fields from `.ai/skills/core/references/delegation-contract.md`:

1. repository and working directory;
2. task IDs and objective;
3. allowed writes;
4. forbidden writes;
5. dependencies;
6. frozen contracts;
7. acceptance criteria;
8. validation level;
9. expected evidence; and
10. exact mutation boundary.

- Leaders model a DAG and dispatch every ready path-disjoint node concurrently.
- Leaves preserve unrelated changes and stop on envelope/repository conflict.
- Evidence reports exact paths, commands/executor/results, validation, coverage when required, skipped checks, and blockers.

## Planning and Implementation

Canonical flow: `.ai/skills/work-management/references/work-management.md`.

| Flow | Summary |
|---|---|
| Planning | Request → investigation → clarification → draft → human approval → central Issue + `Arzov Work` receipt |
| Implementation | Ready request → leader → pre-execution/branches/tests → DAG execution → fan-in → human review → closure/cleanup |

- Every task has a central Issue; standalone work is allowed and initiatives are optional aggregate parents.
- Planning creates no branch. Versioned artifact changes create branches at approved work start; Issue-only/external-result work uses `no branch`.
- Human review owns acceptance, cancellation, reopen, and exact destructive/external actions.

## Technology Quality

- CTO writes executable behavior tests before production implementation.
- Purely declarative Terraform/HCL, YAML/JSON manifests, declarative SQL, policy, and configuration receive no separate executable tests; use applicable static/schema/lint/render/format/validate/dry-run/plan/provider evidence. Embedded imperative code remains test-first.
- External databases, networks, cloud APIs, payment gateways, devices, and services use mocks or in-memory fakes in automated tests.
- Developer production envelopes freeze CTO-owned test paths.
- Agents run applicable tests/builds/compiles by default unless the user says not to run them.
- No dead code, abandoned implementations, unused symbols/imports, obsolete tests, or accepted new duplication.

## Git/GitHub

- Any authorized agent may operate Git/GitHub inside the envelope; the accountable leader owns route correctness, dependency order, fan-in, and receipts.
- `Arzov/arz-org` has permanent `main`; child repositories retain `main`/`dev` and canonical temporary routes.
- Every approved executable project task creates its central coordinator branch in `Arzov/arz-org`: `{scope-code}/{issue}-{shortname}` from `main` to `main` (for example, `stg/134-visit-profiles`), with an immediate draft PR. Child/project routes are created only where their approved artifacts change and retain their normal GitFlow grammar. Gitlinks, specifications, and other `arz-org` artifacts are committed only on the central route, never local `main`.
- Exactly one completing PR carries `work:final` and the approved closing reference.
- Cleanup deletes eligible temporary branches only after verified Issue/Project terminal receipts; never delete `main` or `dev`.
- `Arzov/arz-credentials` is the Fastlane Match exception: persistent `{project}-{dev|prd}` branches are provider-managed signing state and never task-cleanup targets.

## Governance Changes

if the user asks to change policy, permissions, skills, agents, runtime configuration, or canonical information → warn about concrete effects, then perform the clear bounded non-destructive change without a second confirmation. Update canonical and runtime mirrors together; ask again only for destructive, ambiguous, credential-exposing, irreversible, or wide-blast changes.
