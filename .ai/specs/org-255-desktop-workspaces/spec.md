# Specification — Desktop Workspaces

Slug: `org-255-desktop-workspaces`
Central work: `Arzov/arz-org#255`

| Section | Owner | Status |
|---|---|---|
| Intent | CEO | approved by user task-start |
| Delivery | CEO | approved within user-requested scope |
| Evidence | CEO | approved |
| Packages | CEO | approved |

## 1. Intent — WHAT/WHY

- Local `arz-org` workspace · portable CEO and canonical skills · no MCP dependency or installation.
- Official framework tools: GitHub, GCP, Google Drive; connection remains user-controlled.
- Additional tools, plugins, and skills: document candidates inside relevant internal skill references; never auto-install or auto-adopt.
- Decision filter: Connect — shared context across clients; Transcend — durable reusable organizational knowledge; assumption-based benefits, not measured outcomes.
- Human approver: requesting user; accountable owner: CEO; Scope `ORG`; Department `TCH`; Priority `Medium`; no deadline or dependencies.

### Acceptance

- [x] AC1: Installation guide distinguishes Codex, Claude Desktop Chat, Cowork, and Code; no unsupported folder or instruction-loading guarantee.
- [x] AC2: Compatible local entrypoints reference canonical CEO guidance and expose the approved skill set without duplicating authority; actual desktop loading remains unverified.
- [x] AC3: Official tools, candidate discovery, approval boundaries, and external artifact continuity are documented.
- [x] AC4: Canonical sources and affected runtime mirrors align; static validation and untested app behavior are reported.

### Exclusions

- MCP configuration; account connection; credentials; global app settings; new tool installation; infrastructure mutation; publishing; merge or closure.

## 2. Delivery Plan — HOW

| Package | Depends on | Ownership |
|---|---|---|
| Compatibility research | none | Read-only worker |
| Internal tool-reference proposal | none | Read-only worker |
| Local adapters and canonical alignment | Research fan-in | CEO |
| Static validation and bounded review | Implementation | CEO and fresh worker |

- Central-only route: `org/255-desktop-workspaces` → `main`; isolated worktree `.ai/.worktrees/ORG-255-desktop-workspaces/arz-org`.
- Preserve unrelated primary-checkout submodule changes; no child repository route required.
- Authorized mutations: bounded Markdown/declarative adapters and local links; commits, normal push, PR updates, Issue checklist maintenance; no terminal lifecycle transition.
- Risks: client-specific discovery, missing local access, stale exports, instruction-only limits, simultaneous writers; verify documentation before choosing adapters.

## 3. Evidence — PROOF

| Criterion | Required evidence | Level |
|---|---|---|
| AC1 | Official documentation and capability matrix review | V1 |
| AC2 | Entrypoint/link/frontmatter checks; available native discovery | V1 |
| AC3 | Policy and reference review | V1 |
| AC4 | Diff checks, runtime mirror inspection, actual command receipts | V1 |

- Declarative-only scope: no executable installer, hook, or separate executable test suite.
- Desktop interaction checks require an actual client session; unavailable sessions remain unverified.

## 4. Work Packages — STEPS

- Research workers receive read-only envelopes; CEO retains all decisions and shared-file writes.
- Implementation starts only after research fan-in freezes the client capability contract.
- Fan-in and closure evidence: pending; no acceptance or closure inferred from artifact completion.

### Planning Gate — Research Fan-In

- Official-doc research: Codex loads `AGENTS.md` and `.agents/skills`; Claude Code Local loads `CLAUDE.md` and `.claude/skills`; Cowork folder instructions use explicit bootstrap; ordinary Chat is uploaded context, not a verified local checkout.
- Freeze: declarative setup guide, no executable installer/plugin, no MCP; Codex stubs mirror approved Claude skill stubs; unsupported worker configuration means direct CEO execution, not another agent role.
- Package A, CEO: root entrypoints, `.agents/skills/*/SKILL.md`, canonical routing, runtime mirrors, continuity alignment.
- Package B, worker: new `.ai/skills/core/references/desktop-workspaces.md`, `.ai/skills/core/references/official-tools.md`, `.ai/skills/technology/references/tool-candidates.md`; no shared-file edits.
- Package C: static validation and read-only review after A + B; client UI behavior explicitly unverified without a desktop session.
- User task-start approves the bounded governance change; no further clarification needed; installation and provider connections remain excluded.

## Fan-In — Static Delivery

| Evidence | Executor | Observed result |
|---|---|---|
| Official compatibility research | Read-only worker | Official sources in desktop guide; documented support only, no UI validation |
| Three new reference files | Worker B; CEO corrections | Setup/bootstrap, official tools, candidate schema and untested Blender |
| Entrypoints and mirrors | CEO | 16 `.agents/skills` stubs; canonical routing; no permission/configuration mutation |
| Fresh bounded review | Read-only worker | No critical/high findings; detached-Chat bootstrap and stale restart instruction corrected by CEO |
| `git diff --check`; recursive stub comparison | CEO and review worker | No whitespace diagnostics; 16 names/descriptions/targets aligned; only two cosmetic stub differences |
| `opencode --version`; `opencode debug skill` | CEO | `1.18.34`; all 16 expected Arzov skills plus provider built-in; existing OpenCode discovery preserved |
| `claude --version`; `claude agents --json` | CEO | Claude Code `2.1.296`; agent listing `[]`, not a worker-availability pass; `claude agents` first refused non-TTY output |
| `command -v codex`; client UI sessions | CEO | Codex executable absent from PATH; desktop startup, instruction loading, native desktop discovery and integrations not tested |

- Declarative additions/amendments authorized by requesting user: new client adapters and setup, official-tool routing, candidate documentation, direct-CEO fallback, affected-client reload, durable continuity clarification. No compression-only rewrite or full conservation pass claimed.
- Preserved-rule mapping: CEO capability triggers unchanged plus two routes; worker exclusivity retained with availability fallback; shared-artifact continuity retained with explicit permissions/discovery limits; lifecycle and terminal-comment gates retained; S6 extends existing mirror rule; Technology adds one candidate reference; standards add owner pointers without replacing authentication/safety rules.

| Amended canonical file | Before lines/words | After lines/words | Delta |
|---|---|---|---|
| `org-ceo-playbook/SKILL.md` | 66 / 603 | 69 / 654 | +3 / +51 |
| `technology/references/delivery-playbook.md` | 377 / 3509 | 377 / 3495 | 0 / -14 |
| `core/references/delegation-contract.md` | 66 / 753 | 66 / 761 | 0 / +8 |
| `structure-lint/SKILL.md` | 61 / 570 | 61 / 571 | 0 / +1 |
| `technology/SKILL.md` | 23 / 185 | 24 / 195 | +1 / +10 |
| `core/references/standards.md` | 112 / 1383 | 113 / 1401 | +1 / +18 |

- Counts: native `wc -lw` against base and current files; relative paths in table are under `.ai/skills/`. Approved scope additions explain growth, not a strict-shrink pass.
- `V1` static evidence only; `V2 unverified`; `V3 unverified`. No executable installer/test suite applies; desktop and provider integration evidence remains missing.
- Provider connections, local application installation, GCP/Drive operations, publication, deployment, spend, outreach: `NOT PERFORMED`.
- PR: `https://github.com/Arzov/arz-org/pull/256`; central Issue remains open. Human acceptance/merge/closure pending; no terminal lifecycle transition authorized.

## Follow-Up — Corporate Drive and Tracking Choice

| Contract | User-approved amendment |
|---|---|
| Outcome | Extend this open framework task; reuse Issue `255` and PR `256`, no duplicate route |
| Drive | Corporate `@arzov.com` identity; enterprise shared drives `arzov-dev` and `arzov-prd`; no personal fallback |
| Structure | `org/` and `projects/{project}/`, department `tch` or `grw`, reusable references and Issue-linked work folders; ad-hoc folders only when needed |
| Secrets | User may manually upload secrets with appropriate environment access; recommend non-secret destination/name, never request values or process files during setup; PRD access verified for PRD secret guidance |
| Installation | Separate read-only bootstrap from explicit install; verify agents/skills and existing connected Drive identity/admin capability, inspect/create missing scaffolding only under bounded provider/PRD gates |
| Tracking | Concrete started tasks use central Issues and Project; questions/planning do not; explicit user opt-out precedes mandatory kickoff rules |
| Untracked repository edits | Isolated detached workspace, no fabricated Issue/numbered spec, no automatic branch/commit/push/PR; later route-dependent actions require a separate compatible plan |
| Exclusions | Actual Drive operations/connection/admin changes, secret access/upload, executable installers, MCP, CI rule changes, merge and closure |

### Follow-Up Delivery and Evidence Gate

- Requesting user approves the policy amendments; concrete secret-exposure risks warned before editing. CEO retains decisions and shared fan-in.
- Existing clean local route and live remote verified at `bfa2a4b51ef1a6c1250cb4afba9809d266455de1`; primary checkout/submodule changes preserved.
- Parallelism: read-only conflict research → independent Drive reference package and CEO lifecycle/entrypoint package → serialized static review/fan-in.
- Worker writes only `.ai/skills/core/references/google-drive.md`, `.ai/skills/core/references/desktop-workspaces.md`, `.ai/skills/core/references/official-tools.md`; CEO owns every other changed path.
- Acceptance F1: Drive structure/naming, identity/admin/ID verification, idempotent missing-scaffold plan, exact PRD gate and no personal fallback documented.
- Acceptance F2: Manual secret destination/name examples contain no values; no setup content reads, uploads or secret copies; access uncertainty reported.
- Acceptance F3: Explicit tracking opt-out honored across canonical policies, runtime mirrors and declarative taxonomy; default tracked automation unchanged.
- Acceptance F4: Explicit install versus bootstrap clear; static JSON/diff/discovery checks and fresh review; no claim of desktop/Drive execution.
- Evidence F1/F2: reference and source review; F3: active-instruction conflict review and JSON parsing; F4: actual native validation outputs and skipped UI/provider checks. All `V1`; no executable tests required for declarative-only amendments.

### Follow-Up Fan-In

| Criterion | Evidence / result |
|---|---|
| F1 | New `google-drive.md`: corporate/admin/ID checks, complete listing and retry safety, exact unit names, project/department layout and stable naming; official Google source review by Drive worker |
| F2 | User-manual secret storage expressly allowed; non-secret generic destinations and hypothetical names; PRD access/write distinction; no setup content access, inventories or credential activation |
| F3 | Tracking-mode owner precedes active route requirements; detached untracked contract, scope guards across capabilities/project entrypoints, taxonomy version `4`; tracked workflows/runtime permissions unchanged |
| F4 | CEO `git diff --check`, `jq empty` and `jq -e` assertions passed; OpenCode `1.18.34` discovery still lists 16 Arzov skills plus one provider built-in; Claude Code `2.1.296` agent listing remains `[]` |
| Fresh review | Read-only worker found no blocker; CEO corrected tracked-only Growth table and untracked handoff wording; relative links and taxonomy consumers statically reviewed |

- Rule amendments approved by requesting user: manual Drive secrets allowed with appropriate access; explicit install may inspect/create bounded scaffolding rather than being read-only; explicit no-Issue overrides automatic kickoff; all unchanged safety/authentication/permission gates retained. No claim of compression or strict-shrink conservation pass.
- Rule mapping: former all-task routes → tracked-only plus explicit detached opt-out; former user-only setup → user-only application/account setup plus bounded explicit framework install; ordinary provider artifact continuity → retained with restricted secret-metadata exception; identity availability → corporate organization/admin/ID verification; formerly unnamed Drive artifacts → environment/project/department/task naming.
- Worker reference-package baseline counts: new Drive owner `0/0` lines/words; desktop guide `118/1425`; official tools `39/452`. Additions and amendments intentionally extend policy; no normative rule silently dropped. Fresh static review confirms precedence rather than historical-spec rewrites.
- CEO final `wc -lw`: Drive owner `112/1183` (delta `+112/+1183`), desktop guide `148/1936` (`+30/+511`), official tools `41/514` (`+2/+62`); explicit scope amendments, not a shrink pass.
- Actual Drive identity/admin queries, unit/folder creation, PRD mutation, secret read/upload/download, account connection, desktop UI install, publication, deployment, spend and outreach: `NOT PERFORMED`. No Drive capability is claimed from local documentation.
- Remaining checks: actual app/Drive execution and detached-mode provider integration untested; `V2 unverified`; `V3 unverified`. Issue/PR stay open pending human acceptance/closure; primary Streeling changes remain untouched.
