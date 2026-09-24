# Specification — Google Cloud Operator Authentication Policy

Slug: `org-gcloud-operator-authentication`
Central work: `Arzov/arz-org#236`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | approved |
| §2 Delivery Plan | CEO | approved |
| §3 Evidence | CEO | approved |
| §4 Work Packages | CEO | done |

## 1. Intent — WHAT/WHY

### Problem

Agents need a consistent, safe way to investigate Google Cloud with the working user's authorized account without silently changing authentication mode or blocking an explicitly authorized production action.

### Decision Filter

Entertain: no · Connect: yes · Transcend: yes

### Requirements

- R1: Prefer the active working user's native `gcloud` authentication for Google Cloud investigation.
- R2: Use a service account only when the user explicitly identifies a bounded test that uses one.
- R3: Treat DEV as the normal Google Cloud working environment.
- R4: Require notification and exact explicit authorization before any PRD mutation; execute the authorized bounded action if provider access permits it.
- R5: Report unavailable or insufficient Google Cloud permissions as an external provider limitation.

### Done When

- [x] AC1: Canonical policy defines user authentication, service-account exception, and permission-denial handling.
- [x] AC2: Canonical policy defines DEV and PRD investigation/mutation behavior without contradicting existing safety rules.
- [x] AC3: CEO and worker runtime instructions point to the canonical policy.
- [x] AC4: Static reference and diff validation confirms the policy is present and internally consistent.

### Not Included

- Changing Google Cloud IAM, projects, service accounts, secrets, workloads, or deployments.
- Saving, printing, or distributing credentials.
- Changing non-Google Cloud provider authentication policy.

## 2. Delivery Plan — HOW

### Approach

Add the durable operator policy to shared standards and the Technology engineering reference. Keep runtime instructions concise and point them at the canonical policy so the two supported runtimes behave consistently.

### Artifacts and External Actions

| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| Canonical policy | `.ai/skills/core/references/standards.md` | Central route |
| Technology policy | `.ai/skills/technology/references/engineering-standards.md` | Central route |
| Runtime mirrors | `AGENTS.md`, `CLAUDE.md`, `.claude/agents/`, `.opencode/agents/` | Central route |
| Google Cloud mutation | Google Cloud | Not authorized by this work |

### Dependencies and Risks

| Dependency/risk | Mitigation or evidence |
|---|---|
| Active `gcloud` account lacks a requested permission | Report the provider denial; do not change authentication implicitly. |
| PRD mutation is mistaken for investigation | Notify and request exact authorization before the mutation. |
| Service-account credentials could be exposed | Never print, persist, or request credentials; use only a user-named bounded test. |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Validation |
|---|---|---|---|---|
| E1 | AC1–AC3 | Static review | Changed policy and runtime files | V1 |
| E2 | AC4 | Reference search and diff check | Central route | V1 |

### Technology Tests

Executable applicability: no. This is a declarative policy/documentation change.

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | CEO | none | Policy and runtime-mirror edits | Done — user-approved bounded governance change; no Google Cloud mutation |
| W2 | CEO | W1 | Static validation and PR evidence | Done — V1 reference/diff review |
