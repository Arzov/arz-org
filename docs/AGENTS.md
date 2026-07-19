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
| `tch-cto` | Investigation, architecture, `plan.md`/`tasks.md`, technical fan-in | allowed within envelope | ask; narrow `gh` allowlist, with version only allowed | only `tch-developer` |
| `grw-cgo` | Growth strategy, experiments, metrics, Growth fan-in | allowed within envelope | denied | only `grw-social-acquisition` |
| `tch-developer` | Bounded engineering implementation/evidence | allowed within envelope | default deny; approved local validation commands ask | denied |
| `grw-social-acquisition` | Bounded research, calendars, drafts, funnels, UTM/evidence | allowed within envelope | denied | denied |

Root policy denies direct reads/edits of `.git`, `projects/arzov/arz-credentials`, environment values, credential/service-account files, signing material, Terraform state, build/release directories, and mobile release artifacts while allowing placeholder templates. It also denies `gh` globally except for the version check; only the CTO's later per-agent rules reopen the narrow authenticated command shapes behind `ask`.

The CTO's GitHub CLI policy denies `gh` by default, allows the version check, and places only fixed read-only inspection plus narrow private-repository, central-Issue lifecycle, Project/Target Date, and [controlled label-bootstrap](operations/github-cli.md#controlled-label-bootstrap) shapes behind `ask`. The bootstrap is limited to the exactly 25 canonical tuples in `.github/issue-taxonomy.json`, including `work:final`; each label is one separately authorized, reviewed, unchanged-confirmed command with runtime `ask` and a postcondition receipt. Existing exact tuples are no-ops, while any tuple mismatch is a blocker rather than authority to force, edit, delete, or repair. A complete OpenCode restart, resolved-runtime validation, and accepted external repository-identity migration evidence are prerequisites. User/admin GitHub privileges are necessary but never sufficient to broaden agent policy.

Every mutation requires exact current authorization, a reviewed command-specific preview, confirmation, one command at a time, and a postcondition receipt. Generic API/GraphQL, GitHub MCP, destructive/project-wide commands, token exposure, aliases/wrappers, scripts/loops/pipelines/chaining, bulk mutation, and every unlisted or changed command remain denied. The CEO and CGO cannot run Bash and may only route an exact user-authorized operation to the CTO; neither may bootstrap labels. The Technology leaf's Bash policy is default-deny and allows only approved local build, test, lint, coverage, and validation command families behind an approval prompt; Git and GitHub commands, including label bootstrap, are not allowlisted. The Growth leaf has no Bash permission. Both leaves submit evidence to leaders and are forbidden by contract from Git/GitHub/external mutations, Issue close/reopen, and submodule-pointer changes. Skills and nested commands cannot broaden permissions. This local policy does not prove or create any external label, Issue, Project change, or migration.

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

The canonical wording is [delegation-contract.md](../.opencode/skills/core/references/delegation-contract.md). “Same as above” is invalid.

## Fan-In

Leaves preserve unrelated changes, stop on conflicts, and report exact paths, completed IDs, commands/results, clean coverage when required, skipped checks, and blockers. They do not update shared task checkboxes unless that exact file is allowed. The leader verifies scope, contracts, evidence, and path overlap; reconciles shared files once; and records only verified completion.

## SDD and Central Issues

Features follow `spec.md` (CEO) → `plan.md`/`tasks.md` (CTO) → leaf packages → leader review → human closure gate. The canonical [work-management reference](../.opencode/skills/work-management/references/work-management.md) defines planning, lifecycle, Target Date, branch, Growth, evidence, closure, cancellation, and reopen behavior; the [operator guide](operations/way-of-working.md) summarizes it without replacing it.

Company specifications live at `.opencode/specs/org-{feature}/`, completed company history lives under `.opencode/specs/history/`, and ordinary project specifications live at `projects/{project}/.opencode/specs/{scope-code}-{feature}/`; optional project history remains under that project `.opencode/specs/history/`. No `spec.md`, `plan.md`, or `tasks.md` may live under legacy `projects/{project}/specs/`. Root `opencode.json`, `.opencode/**`, `.github/**`, `README.md`, and `docs/**` own company runtime and governance; project directories may own only genuine project context.

Operational bodies, lifecycle state, ownership, hierarchy, dependencies, acceptance, approvals, blockers, evidence, and closure history live in central `Arzov/arz-org` Issues. `Arzov/arz-org` is the sole naming exception and owns company/ORG governance despite its `arz-` prefix; it never means `Scope=ARZ`. Initiatives have direct executable children only. Exactly one private organization Project, `Arzov Work`, may index only those Issues as non-canonical planning/portfolio metadata. It has exactly one table view named `Portfolio`; the target visible columns are exactly Title, Assignees, Status, Scope, Department, Priority, and Target Date. `Scope` options are `ORG`, `ARZ`, and `STG`; `Department` options remain `ORG`, `TCH`, and `GRW`. `Scope=ORG` means company-wide ownership, while `Department=ORG` means the Organization department. The external repository rename and field/option migration remain pending human-only work and evidence. Native `Status` begins with `Todo` and `Ready`, and `Target Date` is one DATE field; the Project does not duplicate Issue records, and conflicts resolve to the Issue. Todo means captured with planning incomplete; Ready means the planning gate passed. Done and cancelled are terminal. Non-code closure requires exact human acceptance; code closure requires the human-approved final merge with its approved close reference or an explicitly authorized repair after merge verification; cancellation closes as not planned with rationale; reopen is human-approved to Todo and full reassessment. Agent policy grants no mutation authority; exact supported operations require separate user authorization and the CTO's `github-operations` gates.

## Future Operations Boundary

External central Issue forms/labels, the private portfolio Project configuration, and GitFlow Actions/rulesets remain future operations unless supported by accepted external evidence. The local controlled-bootstrap policy only permits the CTO to request one exact canonical label operation after all prerequisites and gates; it does not establish that the taxonomy exists. Agents may apply documented policy only inside an explicitly authorized envelope. Arzov has exactly three environments: LOC, DEV, and PRD. LOC is exclusively local execution and is never provisioned, deployed, or managed by CI/infrastructure. Only DEV and PRD exist in CI/infrastructure: development prereleases target DEV; release candidates and final releases target PRD.
