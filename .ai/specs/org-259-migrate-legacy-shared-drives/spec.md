# Specification — Legacy Shared-Drive Migration

Slug: `org-migrate-legacy-shared-drives`
Central work: `Arzov/arz-org#259`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | done |
| §2 Delivery Plan | CEO | done |
| §3 Evidence | CEO | done |
| §4 Work Packages | CEO | done |

## 1. Intent — WHAT/WHY

### Problem

Legacy shared-drive files must be copied into the organization-owned DEV and PRD drives without losing provenance, format, or source availability.

### Decision Filter

Entertain: no · Connect: yes · Transcend: yes

### Requirements

- R1: Copy exactly 779 files: 761 to `arzov-dev` and 18 to `arzov-prd`.
- R2: Include the 26 sensitive files explicitly authorized by the human.
- R3: Place every copy under `org/{tch,grw}` or `projects/streeling/{tch,grw}`.
- R4: Rename destination files to lowercase-kebab-case while preserving the actual extension and format.
- R5: Do not move, overwrite, rename, or delete any source file.
- R6: Stop on ambiguous source identity, destination collision, missing authorization, or unverifiable shared-drive ownership.

### Done When

- [x] AC1: Destination inventory contains 761 verified DEV copies and 18 verified PRD copies.
- [x] AC2: All 26 authorized sensitive files are present only in their approved environment and path.
- [x] AC3: Every destination path matches the approved structure and naming rule.
- [x] AC4: MIME type and real extension are preserved for every copied file.
- [x] AC5: Source metadata proves every original remains at its original ID and parent.
- [x] AC6: No destination file was overwritten; collisions and unresolved mappings are recorded without mutation.

### Not Included

- Changing sharing, membership, or security settings.
- Moving, renaming, overwriting, trashing, or deleting originals.
- Activating credentials or inspecting secret contents.
- Copying into My Drive or any non-corporate fallback.

## 2. Delivery Plan — HOW

### Approach

Create GitHub traceability first. Resolve the connected corporate identity and stable shared-drive IDs, inventory source and destination metadata, build a deterministic source-to-destination map, then copy in bounded DEV and PRD batches. Verify each created file by provider ID and re-read every source ID.

### Artifacts and External Actions

| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| Work record and evidence contract | `Arzov/arz-org#259` | Human start request |
| Central route | `org/259-migrate-legacy-shared-drives` | `main` → `main` |
| DEV copies | `arzov-dev` | 761 files explicitly authorized |
| PRD copies | `arzov-prd` | 18 files explicitly authorized |
| Sensitive copies | Approved DEV/PRD destinations | 26 files explicitly authorized |

### Dependencies and Risks

| Dependency/risk | Mitigation or evidence |
|---|---|
| Corporate identity or drive ownership ambiguous | Stop before Drive mutation; report candidate IDs |
| Source mapping incomplete | Inventory all pages; require 779 unique source IDs |
| Destination name collision | Never overwrite; stop the affected file and record the conflict |
| Sensitive content exposure | Use metadata and provider-native copy only; never print or fetch contents unnecessarily |
| Partial provider failure | Reconcile by source/destination IDs before retry; never blindly duplicate |

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Validation |
|---|---|---|---|---|
| E1 | AC1 | Destination metadata count by environment | Google Drive provider receipts | V2 |
| E2 | AC2 | Non-secret sensitive-file count and destination class | Restricted provider metadata | V2 |
| E3 | AC3 | Parent-chain and name validation | Google Drive metadata | V2 |
| E4 | AC4 | Source/destination MIME and extension comparison | Google Drive metadata | V2 |
| E5 | AC5 | Post-copy source ID and parent readback | Google Drive metadata | V2 |
| E6 | AC6 | Pre-copy collision query and created-ID receipt | Google Drive metadata | V2 |

### Technology Tests

Executable applicability: no

Provider metadata and readback are the required evidence. No custom script or file-content inspection is authorized.

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | CEO | none | Issue, Project metadata, central branch, spec, PR | GitHub traceability before Drive writes |
| W2 | CEO | W1 | Complete source inventory and destination folder-ID map | Read-only metadata; 779 unique files |
| W3 | CEO | W2 | 761 DEV and 18 PRD provider-native copies | Copy only; no source mutation or overwrite |
| W4 | CEO | W3 | Count, path, name, format, sensitivity, and source-preservation receipts | Non-secret evidence and blockers |


## 5. Fan-In Evidence

Observed on `2026-10-14` through Google Drive provider metadata and copy receipts. Sensitive file names and contents were not recorded.

| Check | Result |
|---|---|
| Connected identity | Corporate `@arzov.com` requester verified |
| Source inventory | 779 unique files · 761 DEV · 18 PRD · no pagination gaps |
| Destination folders | 74 relative folders · 72 created · 2 safely reused · zero conflicts |
| Copy receipts | 779 unique source IDs · 779 unique destination IDs · zero unresolved errors |
| Environment split | `arzov-dev`: 761 migration copies · `arzov-prd`: 18 migration copies |
| Authorized sensitive subset | Included because every source ID in the complete 779-file inventory was copied; names and contents withheld |
| Destination mapping | Zero missing files · zero path mismatches · zero name mismatches |
| Format preservation | Zero MIME mismatches · zero extension mismatches |
| Source preservation | 779 source IDs re-read with unchanged name, MIME type, drive, and parent |
| Existing destination content | One pre-existing DEV file retained unchanged and excluded from migration counts |
| Forbidden mutations | No source move, overwrite, rename, trash, deletion, permission change, or content inspection performed |
