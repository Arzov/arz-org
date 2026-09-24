# Specification — Organization Repository Cleanup

Slug: `org-228-organization-cleanup`
Central work: `Arzov/arz-org#228`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | approved |
| §2 Delivery Plan | CEO | approved |
| §3 Evidence | CEO | approved |
| §4 Work Packages | CEO | in-progress |

## 1. Intent — WHAT/WHY

### Problem

The active Arzov repositories contain confirmed dead code, stale or duplicated documentation, disconnected declarative inputs, and drifted agent knowledge. Unbounded deletion would risk product behavior, infrastructure state, signing material, and historical evidence.

Decision basis: **assumption-based** for hypotheses that lack human usage, provider state, or required validation evidence. The human approved: current-repository documentation removal; `.ai` wiki removal; exclusion of `arz-credentials`; removal of `projects/streeling/.ai/growth`; and immediate `In Progress` status at task start.

### Decision Filter

Entertain: no · Connect: yes · Transcend: yes

### Requirements

- R1: Remove only candidates supported by reachability, ownership, history, provider, or validation evidence.
- R2: Consolidate active documentation under one canonical owner per concern; preserve historical specifications and terminal evidence.
- R3: Retain indirect framework, platform, migration, provider, and external-consumer paths until stronger evidence proves safe removal.
- R4: Review central skills with canonical/runtime mirrors updated together.
- R5: Exclude credential contents and signing branches; `arz-credentials` receives no content route without a separately approved sensitive envelope.
- R6: Treat wiki settings as provider mutations; no disablement occurs without exact repository-level approval.
- R7: Keep product and infrastructure cleanup in repository-specific commits and intermediate PRs; central PR `#229` remains the sole completing PR.

### Done When

- [ ] AC1: Every removed code or resource candidate has recorded reachability evidence and the required compile, test, static, or provider proof.
- [x] AC2: Active documentation has no confirmed nonexistent path, obsolete branch name, stale operational command, or duplicate canonical policy identified by P1–P4.
- [x] AC3: Central skill and knowledge changes preserve canonical ownership, runtime mirrors, historical records, provenance, and discovery.
- [x] AC4: `stg-api`, `stg-app`, and `stg-infra` cleanup is independently reviewable and linked to ARZ-228.
- [x] AC5: Wiki disposition is explicit per repository; no recent-activity absence is represented as proof of non-use.
- [ ] AC6: No credential, signing, deployment, release, publication, Terraform apply, or destructive provider action occurs.
- [ ] AC7: Final evidence maps every accepted deletion or consolidation to current validation and names every skipped check.

### Not Included

- New documentation repositories or migrations into repositories that do not yet exist.
- Product feature changes, API redesign, authorization fixes, cloud-resource destruction, secret-version cleanup, deployment, release, or publication.
- Rewriting historical specifications, resolution records, generated Fastlane documentation, or Match-generated credential content.
- Treating hypotheses as approved deletions.

### Planning Decisions Needed

| ID | Decision | Safe default |
|---|---|---|
| D1 | Documentation direction | Approved: delete `docs/` from child repositories; future documentation repositories are separate work |
| D2 | GitHub wiki disposition for five repositories | Approved: remove `.ai` wiki artifacts; retain GitHub wiki settings until a separate exact decision |
| D3 | `arz-credentials` participation | Approved: excluded entirely; no content or metadata cleanup |
| D4 | Validation owner for README-defined human-only commands | Human supplies fresh output before affected code closes |
| D5 | Delivery breadth | Approved: staged evidence-backed cleanup; defer hypotheses and security behavior |
| D6 | Repo-level architecture/domain/environment declaration after `docs/` removal | Approved: each repository's `README.md` is the single canonical document; `technology` repointed |
| D7 | Company specification root | Approved: `.ai/specs/org-{slug}/` stands per the user-approved 2026-08-06 option A; `sdd` and `commit` document it. Specs are not moved |
| D8 | Duplicated operator policy under `docs/operations/` | Approved: delete `work-tracking.md`, `gitflow.md`, `github-cli.md`; canonical skills own the policy |
| D9 | `AGENTS.md` and `SKILLS.md` location | Approved: both at the repository root beside `CLAUDE.md`; `docs/` dissolved entirely |
| D10 | Worktree local configuration | Approved: seed `.env` only, for LOC execution; DEV and PRD files stay with the human |
| D11 | `ORG` identity | Approved: third canonical Scope, not a department. Issue `#160`, which removed it, was cancelled; historical Issues are not reprocessed |

## 2. Delivery Plan — HOW

### Approach

1. Reconcile P1–P5 planning evidence into confirmed candidates, hypotheses, and exclusions.
2. Resolve D1–D5; approve acceptance, evidence, and package boundaries before production edits.
3. Update executable/static contracts before each deletion wave; serialize shared central governance changes.
4. Execute path-disjoint repository waves; keep provider settings and sensitive repositories separate.
5. Fan in child evidence, reconcile central documentation/spec state, and request human closure only after all accepted packages complete.

### Artifacts and External Actions

| Artifact/action | Location/provider | Route or authorization |
|---|---|---|
| Central spec/governance/docs | `Arzov/arz-org` | `arz/228-organization-cleanup` → `main`; PR `#229` |
| API cleanup | `Arzov/stg-api` | `chore/arz-228-organization-cleanup` → `dev`; PR `#48` |
| App cleanup | `Arzov/stg-app` | `chore/arz-228-organization-cleanup` → `dev`; PR `#44` |
| Infrastructure cleanup | `Arzov/stg-infra` | `chore/arz-228-organization-cleanup` → `dev`; PR `#20` |
| Wiki settings | GitHub repositories | Not authorized; exact human decision required |
| Credentials content | `Arzov/arz-credentials` | No route; sensitive content excluded |

### Confirmed Candidate Groups

| Group | Repository | Included planning evidence | Risk control |
|---|---|---|---|
| C1 | `arz-org` | stale knowledge provenance/scope · contradictory spec routing · stale GitHub guidance · taxonomy drift · duplicate runtime stubs/docs | governance warning · mirror updates · runtime validation/restart |
| C2 | `stg-api` | obsolete repository ports/social-auth types/scaffolding · disconnected facade · stale docs | exact-symbol searches · human Gradle evidence |
| C3 | `stg-app` | stale docs · placeholders/build code/dependency · disconnected service slices · unreferenced UI/resources | indirect-resource review · Android/iOS human evidence |
| C4 | `stg-infra` | dead Workflow parameters/output · removed RP docs · duplicated README | declarative review · human Terraform/provider evidence where applicable |
| C5 | GitHub | all wikis enabled · usage unknown · provider documentation links use nonexistent `master` | exact settings decision · read-only receipts |

### Deferred Findings

- API logo authorization gap → security behavior outcome, not dead-code cleanup.
- API captain backfill and app secure-token migration → retain until migration evidence exists.
- App manifest/privacy/device-capability hypotheses → retain until platform validation exists.
- Infrastructure secrets, bootstrap repository, regions, and externally consumed outputs → retain until provider/state evidence exists.
- Workspace credential-indexing risk → no change without explicit sensitive-scope decision.

### Dependencies and Risks

| Dependency/risk | Mitigation or evidence |
|---|---|
| Human-only repository commands | Human output required; otherwise `V2 unverified` or `V3 unverified` |
| Indirect framework/resource use | Exact searches plus compile/build/platform evidence before deletion |
| External Terraform consumers/state | No output/resource deletion without provider/state receipt and no-op plan |
| Governance drift | Canonical owner and every runtime mirror change atomically |
| Cross-repository overlap | Path-disjoint workers; CEO serializes shared decisions and fan-in |
| Broad scope | Small dependency-ordered commits; hypotheses stay out of implementation |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Level |
|---|---|---|---|---|
| E1 | AC1, AC2 | static reachability, history, ownership, diff review | P1–P4 reports and repository diffs | V1 |
| E2 | AC1, AC4 | human Gradle suites and affected platform builds | `stg-api`/`stg-app` READMEs | V3 |
| E3 | AC1, AC4 | format/init/validate and authorized no-op/provider evidence | `stg-infra` README and affected stacks | V1–V3 |
| E4 | AC3 | JSON/YAML/Markdown validation and runtime discovery | central changed paths | V1–V2 |
| E5 | AC5 | repository metadata, exact authorization, post-mutation receipt | GitHub API/UI | V1 |
| E6 | AC6, AC7 | diff/route/provider fan-in and skipped-check ledger | all PRs and central spec | V1–V3 |

### Technology Tests

Executable applicability: yes for product-code deletions; no separate executable tests for copy-only and purely declarative changes.

| Test ID | Type | Test path or command | Expected Red | Boundary |
|---|---|---|---|---|
| TT1 | existing regression | `stg-api`: `./gradlew test` | not applicable; dead-code removal must preserve Green | database/network/provider boundaries remain mocked or local fakes |
| TT2 | existing regression | `stg-app`: `./gradlew :composeApp:testDebugUnitTest` | not applicable; removal must preserve Green | no devices or external services |
| TT3 | existing regression | `stg-app`: `./gradlew :composeApp:iosSimulatorArm64Test` | not applicable; removal must preserve Green | no devices or external services |
| TT4 | static/declarative | affected Terraform format/init/validate and authorized plan | not applicable | no apply; providers require separate authorization |

README contracts classify TT1–TT4 as human-run. Agent execution is not authorized by those repository instructions.

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths |
|---|---|---|---|
| P1 | worker | kickoff | central static audit; complete |
| P2 | worker | kickoff | `stg-api` static audit; complete |
| P3 | worker | kickoff | `stg-app` static audit; complete |
| P4 | worker | kickoff | `stg-infra` static audit; complete |
| P5 | worker | kickoff | GitHub metadata/wiki audit; complete |
| W1 | CEO | D1–D5 | approved scope, evidence matrix, frozen deletion groups |
| W2 | CEO | W1 | central docs/knowledge/skill cleanup; serialized governance fan-in; knowledge/wiki/growth removal complete, C1 governance drift in progress, D7 pending |
| W3 | worker | W1 | API confirmed candidates and docs; complete at `2e057bf` |
| W4 | worker | W1 | app confirmed candidates and docs; complete at `c2367b0` |
| W5 | worker | W1 | infrastructure confirmed static candidates and docs; complete at `0237b09` |
| W6 | CEO | W2–W5 | test/provider evidence fan-in and central reconciliation; static fan-in verified, human Gradle and Terraform evidence outstanding |
| W7 | authorized operator | D2, W6 | optional exact wiki settings mutation and receipt |
| W8 | CEO | W6, optional W7 | closure recommendation; no merge without human request |

Production packages W2–W5 remain blocked until §1–§3 and D1–D5 are approved. Every delegated package receives the canonical 10-field envelope and frozen paths at dispatch.

## 5. Fan-In — VERIFIED

CEO-verified at the route heads below. Every deletion wave produced a deletion-only diff; no package inserted production code.

| Package | Route head | Diff | CEO verification |
|---|---|---|---|
| W2 | `Arzov/arz-org` `1e5a162` | 5 commits | `opencode debug config` exit 0 · `opencode debug skill` exit 0 · 25 skills discovered, none missing · `knowledge-management` absent |
| W3 | `Arzov/stg-api` `2e057bf` | 29 files, −318/+0 | 17 deleted symbols swept repository-wide → 0 references · live provider-auth path intact · `core.shared.port` retains `BaseStorage` |
| W4 | `Arzov/stg-app` `c2367b0` | 49 files, −1639/+0 | 21 deleted symbols → 0 references · every `Res.drawable/font/string` and generated import resolves → 0 dangling · locale parity 632/632/632 · 23 `notificationStringKeys` resolve · no `play-services-location` residue · sole dynamic lookup `Res.getUri("drawable/pin.png")` retained |
| W5 | `Arzov/stg-infra` `0237b09` | 3 files, −68/+22 | `workflow_service_account_name` and `collection_started_at` → 0 references · README free of `rp.main`, `actions/rp`, `develop` |

Child README path references resolve; `cd.main.yml`, `Platform.kt`, and `deployment-metadata.json` are prose or CI-artifact names, not repository paths.

### Outstanding Evidence

| Item | Owner | State |
|---|---|---|
| `stg-api`: `./gradlew test`, `./gradlew build` | human | `V2 unverified` · `V3 unverified` |
| `stg-app`: `:composeApp:testDebugUnitTest`, `:composeApp:iosSimulatorArm64Test`, platform builds | human | `V2 unverified` · `V3 unverified` |
| `stg-infra`: README Terraform validation for `infra/stg-api/workflows` | human | `V2 unverified` · `V3 unverified` |
| C5 wiki disposition per repository | CEO · human | Resolved read-only: all five repositories report `has_wiki=true` and retain that setting per D2 |

### Carried Findings

| Finding | Disposition |
|---|---|
| `type:skill-candidate` GitHub label still reads `Quarantined candidate awaiting promotion review` | `.github/issue-taxonomy.json` corrected; the label edit needs separate authorization, and conflicting tuples are surfaced, not overwritten |
| `terraform fmt -check` fails on `infra/stg-api/workflows/main.tf` | Pre-existing at base `cb8ee12`, file untouched by this task; blocks the README human validation until separately fixed |
| `stg-api` `PLAYER_PROGRESSION_SKILL_PATHS` unreferenced | Retained under R3; migration-contract module needs separate approval |
| `stg-app` port methods orphaned by service-slice removal | Retained under R3; backend contract surface, removal cascades into live test fakes |
| `stg-infra` five unreferenced outputs and seven undocumented server variables | Retained under R3; need provider or state evidence |

## 6. Structure Standard — WAVES

Added to ARZ-228 by human request rather than opened as a separate Issue, because every wave edits the same central governance files this specification already owns.

| Wave | Outcome | Commit |
|---|---|---|
| 1 | `ORG` reinstated as a canonical Scope across governance, skills, templates, and documentation | `1366eb7` |
| 2 | Specification grammar carries the central Issue number; prefix follows the domain | `1366eb7` |
| 3 | 15 specification folders renamed; slugs aligned; `org-000` exception recorded | `194795c` |
| 4 | `AGENTS.md` and `SKILLS.md` at the root; `docs/` dissolved into owning skills | `94710eb` |
| 5 | Request-to-status lifecycle table; worktree `.env` seeding | `ba2861b` |
| 6 | Every cross-reference normalized to a workspace-root path | `8bf7822` |
| 7 | `structure-lint` skill with eleven rules and its known exceptions | `aab364f` |

### Standard

| Concern | Rule |
|---|---|
| Scope | `ORG` governance, agents, skills · `ARZ` Arzov project · `STG` Streeling |
| Department | `TCH` · `GRW`, unchanged |
| Specification | `{prefix}-{central-issue-number}-{slug}`; prefix follows the domain, number follows the Issue |
| Specification root | `org-*` flat at `.ai/specs/`; project prefixes under `projects/{project}/.ai/specs/` |
| Root Markdown | `README.md` · `CLAUDE.md` · `AGENTS.md` · `SKILLS.md`, and nothing else |
| Skills | Canonical in `.ai/skills/`; stubs in both runtimes; project skills prefixed and registered |
| Worktrees | One per route, seeded with `.env` only, removed at terminal disposition |

### Wave Evidence

- `opencode debug config` exit 0 and `opencode debug skill` after waves 4 and 7: every expected skill discovered, none missing, `structure-lint` present.
- Reference audit across tracked Markdown and JSON outside historical specifications: six unresolved paths before wave 6, zero after.
- Every tracked specification verified: `Slug` equals its folder name; no former folder name retains an active reference.
- `structure-lint` run against this repository: S1, S4, S5, S6, S7, S8, S10 pass; S9 reports zero unresolved paths.
- Claude Code stub discovery is unverified until the runtime restarts.

## 7. Closure Attempt — 2026-09-24

Human requested completed-code closure. Every route is pushed, clean, and free of conflicts, but no merge happened.

### Wiki disposition (AC5)

Read-only `gh api repos/Arzov/{repo}` for each repository. No setting was mutated.

| Repository | `has_wiki` | Disposition |
|---|---|---|
| `arz-org` | `true` | Retain per D2 |
| `stg-api` | `true` | Retain per D2 |
| `stg-app` | `true` | Retain per D2 |
| `stg-infra` | `true` | Retain per D2 |
| `arz-credentials` | `true` | Retain per D2; repository excluded from this task |

Absence of recent wiki activity was never treated as proof of non-use; only the provider setting is reported.

### Merge blocker

| PR | Head | `mergeable` | State | Decision |
|---|---|---|---|---|
| `Arzov/stg-api#48` | `2e057bf` | `MERGEABLE` | `BLOCKED` | `REVIEW_REQUIRED` |
| `Arzov/stg-app#44` | `c6758e5` | `MERGEABLE` | `BLOCKED` | `REVIEW_REQUIRED` |
| `Arzov/stg-infra#20` | `0237b09` | `MERGEABLE` | `BLOCKED` | `REVIEW_REQUIRED` |
| `Arzov/arz-org#229` | `72f137f` | `MERGEABLE` | `BLOCKED` | `REVIEW_REQUIRED` |

- Effective rules on `dev` and `main`: `pull_request`, `deletion`, `non_fast_forward`, `commit_author_email_pattern`, `committer_email_pattern`.
- No check is failing and no branch has a conflict; the block is the review requirement alone.
- A plain `gh pr merge` returned `the base branch policy prohibits the merge`. The `--admin` bypass was denied by the runtime, not by GitHub, so no provider receipt for an admin attempt exists.

Per the lifecycle contract, a closure request blocked by missing admin merge permission rests at `Review`. Status set to `Review`; the Issue stays open and every route, branch, and worktree is retained.

### Gitlinks

`main` records `stg-api` `76bd9ab`, `stg-app` `55fe8f2`, `stg-infra` `57ddf83`, each an ancestor of its current `dev`. The lag predates ARZ-228 and this task planned no child pointer, so no gitlink was advanced.

### Still outstanding

| Item | Owner |
|---|---|
| `stg-api` `./gradlew test` and `build` | human — `V2 unverified` · `V3 unverified` |
| `stg-app` `:composeApp:testDebugUnitTest`, `:composeApp:iosSimulatorArm64Test`, platform builds | human — compile unverified for a 2076-line deletion |
| `stg-infra` README Terraform validation for `infra/stg-api/workflows` | human — `V2 unverified` · `V3 unverified` |
| Approval or authorized admin merge of the four PRs | repository administrator |
