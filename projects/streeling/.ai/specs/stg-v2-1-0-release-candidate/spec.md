# Specification — Streeling v2.1.0 Release Candidate

Slug: `stg-v2-1-0-release-candidate`
Central work: `Arzov/arz-org#171`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | approved |
| §2 Delivery Plan | CEO | approved |
| §3 Evidence | CEO | approved |
| §4 Work Packages | CEO | in-progress |

## 1. Intent — WHAT/WHY

### Problem

Streeling app and API development candidates need one coordinated production release candidate. Infrastructure must remain untouched until the MongoDB Terraform state migration is complete and evidenced.

### Decision Filter

Entertain: yes · Connect: yes · Transcend: yes

### Requirements

- R1: Prepare app, API, and infrastructure release routes from `dev` to `main` for `v2.1.0-rc.1`.
- R2: Preserve required release controls and permanent branch history.
- R3: Require fresh repository-owned validation before publication.
- R4: Keep RC publication, store upload, API image publication, and infrastructure execution as separate exact gates.
- R5: Execute no infrastructure operation before MongoDB Terraform state migration evidence.

### Done When

- [ ] App and API release PRs are validated and contain no unresolved release-control drift.
- [ ] Fresh app and API validation evidence covers the candidate SHAs.
- [ ] MongoDB Terraform state migration evidence is recorded before any infrastructure execution.
- [ ] Separately authorized RC releases produce app and API provider receipts.
- [ ] Release merges, `main` to `dev` reconciliation, central gitlinks, and lifecycle receipts are complete.

### Not Included

- Terraform state migration implementation.
- Terraform plan, apply, workflow dispatch, or PRD rollout.
- Final `v2.1.0` publication.
- Public App Store submission or Google Play production-track rollout.

## 2. Delivery Plan — HOW

### Approach

Create parallel release routes from verified `dev` SHAs, including an infrastructure coordination-only route. Inspect and repair release-control drift, collect human validation, then pause. After migration evidence and exact publication authorization, create `v2.1.0-rc.1` releases and observe provider results without executing infrastructure. Merge and reconcile only after human closure approval.

### Artifacts and External Actions

| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| Central coordination | `Arzov/arz-org` | `stg/171-v2.1.0-release-candidate` |
| App release candidate | `Arzov/stg-app` | `rel/stg-171-v2.1.0-release-candidate` |
| API release candidate | `Arzov/stg-api` | `rel/stg-171-v2.1.0-release-candidate` |
| Infrastructure release route | `Arzov/stg-infra` | `rel/stg-171-v2.1.0-release-candidate`; no Terraform execution |
| App RC release | GitHub · Google Play internal · TestFlight | Separate exact authorization |
| API RC release | GitHub · GHCR · deployment metadata | Separate exact authorization |
| Infrastructure | `Arzov/stg-infra` · PRD | Forbidden until migration evidence and separate authorization |

### Dependencies and Risks

| Dependency/risk | Mitigation or evidence |
|---|---|
| MongoDB Terraform state migration | External gate; record completion before infrastructure work |
| Release-process files absent from `dev` | Review both release diffs; preserve controls unless the human approves deletion |
| App delta: 175 commits | Human Android/iOS tests plus release build/provider evidence |
| API delta: 92 commits and startup migrations | Human API tests; review MongoDB backup, schema, indexes, and transaction support |
| App PRD environment lacks observed reviewer gate | Exact publication confirmation immediately before release creation |
| iOS Match may mutate credential state | Warn and confirm in the publication envelope; never expose credentials |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Validation |
|---|---|---|---|---|
| E1 | R1–R2 | Git/PR receipts and diff review | central, app, API routes | V1 |
| E2 | R3 app | Human unit and simulator test output | `stg-app/README.md` commands | V3 |
| E3 | R3 API | Human full test output | `stg-api/README.md` command | V3 |
| E4 | R4 app | GitHub Release and store receipts | `v2.1.0-rc.1` | provider |
| E5 | R4 API | GitHub Release, digest, metadata receipts | `v2.1.0-rc.1` | provider |
| E6 | R5 | Migration receipt and absence of infra execution | Issue timeline/provider | provider |

### Technology Tests

Executable applicability: existing executable behavior only; no production behavior change is planned.

| Test ID | Type | Test path | Expected Red | Mock/fake boundaries |
|---|---|---|---|---|
| TT1 | Existing app suite | Repository-owned README commands | Not applicable | Existing suite boundary |
| TT2 | Existing API suite | `./gradlew test` | Not applicable | Existing suite boundary |

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | CEO | none | Issue, spec, central route, final PR | Approved work start |
| W2 | CEO | W1 | App release route and intermediate PR | Git/GitHub only; no release |
| W3 | CEO | W1 | API release route and intermediate PR | Git/GitHub only; no release |
| W3a | CEO | W1 | Infrastructure release route and intermediate PR | Git/GitHub only; no Terraform command |
| W4 | CEO or worker | W2, W3, W3a | Release diff and control-drift review | Read-only until replanned writes |
| W5 | Human | W4 | Fresh app/API validation output | README-owned commands |
| W6 | Human/approved operator | none | MongoDB Terraform state migration evidence | Separate work; no implied infra deployment |
| W7 | CEO | W5, W6, exact authorization | App/API `v2.1.0-rc.1` releases | No `stg-infra` execution |
| W8 | CEO | W7 | Provider-result fan-in and closure recommendation | Read-only receipts |
| W9 | CEO | Human closure | Release merges, reconciliation, central merge, cleanup | Completed-code closure contract |
