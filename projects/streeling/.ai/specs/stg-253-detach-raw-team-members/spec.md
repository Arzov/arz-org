# Specification — Detach Raw Team Members from Terraform State

Slug: `stg-detach-raw-team-members`
Central work: `Arzov/arz-org#253`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | approved |
| §2 Delivery Plan | CEO | approved |
| §3 Evidence | CEO | approved |
| §4 Work Packages | CEO | approved |

## 1. Intent — WHAT/WHY

### Problem

STG-240 removed `raw_team_members` from Terraform configuration, but existing environment state may still own the protected table. A normal apply would attempt a destroy instead of preserving the table for the approved manual handoff.

### Decision Filter

Entertain: no · Connect: yes · Transcend: yes

### Requirements

- R1: Move only `google_bigquery_table.raw["raw_team_members"]` to a retirement address and remove that complete resource address from Terraform state.
- R2: Preserve the physical BigQuery table during the state transition.
- R3: Use normal reviewed Terraform configuration and CD; do not add an imperative `terraform state rm` command.
- R4: Keep the declaration until every intended environment state has processed it.

### Done When

- [x] AC1: Terraform accepts the keyed `moved` declaration followed by a resource-level `removed` declaration with `destroy = false`.
- [x] AC2: The DEV plan contains a state-only removal for `raw_team_members` and no table destroy or replacement.
- [x] AC3: DEV apply succeeds and state no longer contains the retired table address.
- [ ] AC4: The BigQuery table remains available for the human's manual deletion.

### Not Included

- BigQuery table deletion.
- PRD deployment or state mutation.
- Disabling deletion protection.
- General CD command hooks or unrelated BigQuery resources.

## 2. Delivery Plan — HOW

### Approach

Map the exact keyed table instance to a dedicated retirement address with `moved`, then remove that complete address with `destroy = false`. Raise the BigQuery stack minimum Terraform version to `1.7.0`, where declarative state removal is supported. Normal DEV CD performs both state transitions and preserves the remote table.

### Artifacts and External Actions

| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| Terraform state-detachment declaration | `Arzov/stg-infra` | `chore/stg-253-detach-raw-team-members` → `dev` · PR #23 |
| Specification and gitlink fan-in | `Arzov/arz-org` | `stg/253-detach-raw-team-members` → `main` · PR #254 |
| DEV plan/apply | GitHub Actions + Google Cloud DEV | Authorized by the request to implement this alternative; exact run follows accepted merge and API image digest |
| BigQuery table deletion | Google Cloud DEV | Human-only handoff; not authorized for agent execution |

### Dependencies and Risks

| Dependency/risk | Mitigation or evidence |
|---|---|
| CD previously accepted Terraform 1.3 | Require Terraform `>= 1.7.0`; setup action resolves a compatible version. |
| `removed` rejects keyed instances | First map the keyed instance to a complete resource address with `moved`; DEV plan is the provider proof. |
| Shared configuration also reaches PRD | Keep the `removed` block until a separately authorized PRD apply processes it. |
| Existing table must survive | Require `destroy = false`; reject any plan containing deletion or replacement. |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Validation |
|---|---|---|---|---|
| E1 | AC1 | `terraform fmt -check -recursive`, `terraform init -backend=false`, `terraform validate` | `infra/stg-api/bigquery` | V2 |
| E2 | AC2 | Authorized DEV saved plan review | GitHub Actions | Provider plan |
| E3 | AC3, AC4 | Apply receipt, state listing, and BigQuery existence check | GitHub Actions + Google Cloud DEV | Provider receipt |

### Observed Results

- E1 passed before merge: `terraform fmt -check -recursive`, `terraform init -backend=false`, and `terraform validate` completed successfully for `infra/stg-api/bigquery`.
- E2 passed in [`Arzov/stg-infra` run 37132556177, job 111230404050](https://github.com/Arzov/stg-infra/actions/runs/37132556177/job/111230404050). The saved plan reported that `google_bigquery_table.raw_team_members_retired`, moved from `google_bigquery_table.raw["raw_team_members"]`, would no longer be managed and would not be destroyed. Plan result: `0 to add, 0 to change, 0 to destroy`.
- E3 state detachment passed in the same job. Apply result: `0 added, 0 changed, 0 destroyed`; the resulting `raw_table_ids` output excludes `raw_team_members`.
- E3 live table existence remains unverified. On 2026-10-03, `bq show --format=prettyjson streeling-dev-478002:stg_api.raw_team_members` could not refresh the active user's expired Google Cloud credentials in the non-interactive runtime. The plan refreshed the table immediately before apply and the apply destroyed no resources, but a fresh post-apply provider read is still required before handoff.

### Technology Tests

Executable applicability: no. This is declarative Terraform; validation and provider plan replace separate executable tests.

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | CEO | Planning Gate | `infra/stg-api/bigquery/main.tf` declaration and local validation | Declarative implementation |
| W2 | CEO | W1 | Child merge, central gitlink/spec fan-in | Completed-code closure |
| W3 | CEO | W2 + API DEV digest | DEV CD dispatch and provider receipts | Authorized DEV deployment |
| W4 | Human | W3 | Manual BigQuery table deletion | Human-only handoff |

## Planning Decision

Planning Gate passed on 2026-10-02. Direct keyed removal was rejected by Terraform validation, so the approved design uses a keyed `moved` block followed by resource-level `removed`. This remains preferable to disabling protection or embedding a transient state command in CD. DEV is authorized; PRD and manual table deletion remain excluded.
