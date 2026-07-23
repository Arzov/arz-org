# Arzov Agent Graph

Root `opencode.json` fixes maximum subagent depth at two. Agent files are thin role boundaries; playbooks contain operating detail. OpenCode 1.18.3 or newer is required for the published `subagent_depth` schema field.

## Exactly Three Leaders

```text
org-ceo (primary Organization leader)
├── tch-cto (Technology leader)
│   └── tch-developer (Technology leaf)
└── grw-cgo (Growth leader)
    └── grw-social-acquisition (Growth leaf)
```

No Design, Finance, Legal, or Strategy leader is approved. `tch-developer` and `grw-social-acquisition` are the only initial specialist leaves.

## Ownership and Exact Runtime Permissions

| Agent | Ownership | Edit | Bash | Delegation |
|---|---|---|---|---|
| `org-ceo` | Strategy, company and ordinary-project `spec.md`, cross-department fan-in | Root company specs plus ordinary project specs and project READMEs | denied | only `tch-cto`, `grw-cgo` |
| `tch-cto` | Investigation, architecture, `plan.md`/`tasks.md`, technical fan-in | allowed within envelope | `gh` allowed; GitHub is the permission authority | only `tch-developer` |
| `grw-cgo` | Growth strategy, experiments, metrics, Growth fan-in | allowed within envelope | denied | only `grw-social-acquisition` |
| `tch-developer` | Bounded engineering implementation/evidence | allowed within envelope | default deny; approved local validation commands ask | denied |
| `grw-social-acquisition` | Bounded research, calendars, drafts, funnels, UTM/evidence | allowed within envelope | denied | denied |

Root policy denies direct reads/edits of `.git`, `projects/arzov/arz-credentials`, environment values, credential/service-account files, signing material, Terraform state, build/release directories, and mobile release artifacts while allowing placeholder templates. For `gh`, GitHub is the permission authority: the CTO runs `gh` freely — reads and mutations — once the user has approved the plan, work start, or closure decision; the other agents get no Git/GitHub surface.

The CTO's GitHub CLI policy follows [`github-operations`](operations/github-cli.md): approval lives in the plan, not in the command — after the user approves, `gh` operations execute without per-command confirmation and each mutation is verified with a read-only receipt. GitHub authenticates the current user and enforces server-side what that user may do, so the agent layer keeps no per-command allowlist. Labels are created from the `.github/issue-taxonomy.json` tuples via `gh`; an existing exact tuple is a no-op and a name that exists with a different color/description is a conflict to surface rather than overwrite.

Never expose tokens, and confirm intent before irreversible or wide-blast `gh` operations (delete/rename/transfer, `--force`, `--admin` bypass of a protected branch, bulk edits). The CEO and CGO cannot run Bash and only route an authorized operation to the CTO. The Technology leaf's Bash policy is default-deny and allows only approved local build, test, lint, coverage, and validation command families behind an approval prompt; Git and GitHub commands are not allowlisted. The Growth leaf has no Bash permission. Both leaves submit evidence to leaders and are forbidden by contract from Git/GitHub/external mutations, Issue close/reopen, and submodule-pointer changes. Skills and nested commands cannot broaden permissions.

## Dependency Graph and Parallel Work

Leaders map work to a dependency graph. A node is ready after all predecessors have verified evidence. Dispatch every independent, path-disjoint ready node concurrently; serialize overlapping writes and external state. One leader owns fan-in and shared checklists.

Every delegation repeats the complete envelope:

1. repository and working directory;
2. task IDs and objective;
3. exhaustive allowed writes;
4. forbidden writes;
5. dependencies;
6. frozen contracts;
7. acceptance criteria;
8. validation level and required checks;
9. expected evidence; and
10. external-mutation boundary.

The canonical wording is [delegation-contract.md](../.ai/skills/core/references/delegation-contract.md). “Same as above” is invalid.

## Fan-In

Leaves preserve unrelated changes, stop on conflicts, and report exact paths, completed IDs, commands/results, clean coverage when required, skipped checks, and blockers. They do not update shared task checkboxes unless that exact file is allowed. The leader verifies scope, contracts, evidence, and path overlap; reconciles shared files once; and records only verified completion.

## SDD and Central Issues

Features follow `spec.md` (CEO) → `plan.md`/`tasks.md` (CTO) → leaf packages → leader review → human closure gate. The canonical [work-management reference](../.ai/skills/work-management/references/work-management.md) defines planning, lifecycle, Target Date, branch, Growth, evidence, closure, cancellation, and reopen behavior; the [operator guide](operations/way-of-working.md) summarizes it without replacing it.

Company specifications live at `.ai/specs/org-{feature}/`, completed company history lives under `.ai/specs/history/`, and ordinary project specifications live at `projects/{project}/.opencode/specs/{scope-code}-{feature}/`; optional project history remains under that project `.ai/specs/history/`. No `spec.md`, `plan.md`, or `tasks.md` may live under legacy `projects/{project}/specs/`. Root `opencode.json`, `.opencode/**`, `.github/**`, `README.md`, and `docs/**` own company runtime and governance; project directories may own only genuine project context.

Operational bodies, lifecycle state, ownership, hierarchy, dependencies, acceptance, approvals, blockers, evidence, and closure history live in central `Arzov/arz-org` Issues. `Arzov/arz-org` is the sole naming exception and owns company/ORG governance despite its `arz-` prefix; it never means `Scope=ARZ`. Initiatives have direct executable children only. Exactly one private organization Project, `Arzov Work`, may index only those Issues as non-canonical planning/portfolio metadata. It has exactly one table view named `Portfolio`; the target visible columns are exactly Title, Assignees, Status, Scope, Department, Priority, and Target Date. `Scope` options are `ORG`, `ARZ`, and `STG`; `Department` options remain `ORG`, `TCH`, and `GRW`. `Scope=ORG` means company-wide ownership, while `Department=ORG` means the Organization department. Native `Status` begins with `Todo` and `Ready`, and `Target Date` is one DATE field; the Project does not duplicate Issue records, and conflicts resolve to the Issue. Todo means captured with planning incomplete; Ready means the planning gate passed. Done and cancelled are terminal. Non-code closure requires exact human acceptance; code closure requires the human-approved final merge with its approved close reference or an explicitly authorized repair after merge verification; cancellation closes as not planned with rationale; reopen is human-approved to Todo and full reassessment. Agent policy grants no mutation authority; exact supported operations require separate user authorization and the CTO's `github-operations` gates.

## Future Operations Boundary

Central Issues, labels, the portfolio Project, and GitFlow Actions/rulesets are managed via `gh` or the GitHub UI under `github-operations`; agents act only inside an explicitly authorized envelope. Arzov has exactly three environments: LOC, DEV, and PRD. LOC is exclusively local execution and is never provisioned, deployed, or managed by CI/infrastructure. Only DEV and PRD exist in CI/infrastructure: development prereleases target DEV; release candidates and final releases target PRD.
