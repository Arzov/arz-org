# Specification — Streeling v2.1.0 Release Candidate

Slug: `stg-171-v2-1-0-release-candidate`
Central work: `Arzov/arz-org#171`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | approved |
| §2 Delivery Plan | CEO | approved |
| §3 Evidence | CEO | approved |
| §4 Work Packages | CEO | done |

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

- [x] App, API, and infrastructure release PRs contain no unresolved release-control drift.
- [x] Human Android/iOS behavior evidence and explicit closure waivers record the missing repository V3 output.
- [x] MongoDB Terraform state migration evidence was recorded before the PRD infrastructure execution.
- [x] Separately authorized RC releases produced app and API provider receipts.
- [x] Release merges and `main` to `dev` reconciliation completed; the central gitlinks and lifecycle receipts complete through the final PR.

### Not Included

- Terraform state migration implementation.
- Final `v2.1.0` publication.
- Public App Store submission or Google Play production-track rollout.

The original infrastructure exclusion was superseded by the human's separate exact PRD deployment authorization after the MongoDB state migration succeeded.

## 2. Delivery Plan — HOW

### Approach

Create parallel release routes from verified `dev` SHAs, including an infrastructure coordination-only route. Inspect and repair release-control drift, collect human validation, then pause. After migration evidence and exact publication authorization, create `v2.1.0-rc.1` releases and observe provider results without executing infrastructure. Merge and reconcile only after human closure approval.

### Artifacts and External Actions

| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| Central coordination | `Arzov/arz-org` | `stg/171-v2.1.0-release-candidate` |
| App release candidate | `Arzov/stg-app` | `rel/stg-171-v2.1.0-release-candidate` |
| API release candidate | `Arzov/stg-api` | `rel/stg-171-v2.1.0-release-candidate` |
| Infrastructure release route | `Arzov/stg-infra` | `rel/stg-171-v2.1.0-release-candidate` |
| App RC release | GitHub · Google Play internal · TestFlight | Separate exact authorization |
| API RC release | GitHub · GHCR · deployment metadata | Separate exact authorization |
| Infrastructure | `Arzov/stg-infra` · PRD | Executed after migration evidence and separate authorization |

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
| E2 | R3 app | Human behavior report; repository command output waived at closure | Issue timeline | V3 unverified |
| E3 | R3 API | Human explicitly waived the missing repository test output | Issue timeline | V3 unverified |
| E4 | R4 app | GitHub Release and store receipts | `v2.1.0-rc.1` | provider |
| E5 | R4 API | GitHub Release, digest, metadata receipts | `v2.1.0-rc.1` | provider |
| E6 | R5 | Migration receipt preceding authorized PRD infrastructure execution | Issue timeline/provider | provider |

### Closure Receipts

- App RC and stores: `v2.1.0-rc.1`; GitHub Actions run `33591279358` succeeded on attempt 2. The successful upload used tag SHA `1390b81`; the preventive TestFlight routing fix merged afterward through app PR #35.
- API RC: run `33591280181`; immutable image `arzov/stg-api@sha256:98c9a581fdfda520dd1d2106f332d540f52d3b16072ca760625fa2925643d3c5`.
- Mongo state migration: infrastructure run `33586298684`.
- PRD infrastructure: run `33592197720` from the release branch succeeded.
- Release merges: app #35 at `ed59777`; API #34 at `8ba1ec2`; infrastructure #12 at `f78ed2e`.
- Reconciliation merges: app #36 at `8398c54`; API #35 at `d72f79d`; infrastructure #13 at `7fb1a90`.
- Residual risk accepted at closure: API `v2.1.0-rc.1` is not backward-compatible with the production app `v2.0.0` team-profile `statistics` contract.

### Technology Tests

Executable applicability: existing executable behavior only; no production behavior change is planned.

| Test ID | Type | Test path | Expected Red | Mock/fake boundaries |
|---|---|---|---|---|
| TT1 | Existing app suite | Repository-owned README commands | Not applicable | Existing suite boundary |
| TT2 | Existing API suite | `./gradlew test` | Not applicable | Existing suite boundary |

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | CEO | none | Issue, spec, central route, final PR | Done |
| W2 | CEO | W1 | App release route and intermediate PR | Done |
| W3 | CEO | W1 | API release route and intermediate PR | Done |
| W3a | CEO | W1 | Infrastructure release route and intermediate PR | Done |
| W4 | CEO or worker | W2, W3, W3a | Release diff and control-drift review | Done |
| W5 | Human | W4 | App behavior evidence and test-output waivers | Done with waiver |
| W6 | Human/approved operator | none | MongoDB Terraform state migration evidence | Done |
| W7 | CEO | W5, W6, exact authorization | App/API `v2.1.0-rc.1` releases and authorized PRD rollout | Done |
| W8 | CEO | W7 | Provider-result fan-in and closure recommendation | Done |
| W9 | CEO | Human closure | Release merges, reconciliation, central merge, cleanup | Completes with this final PR and terminal receipts |
