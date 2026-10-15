# Specification — Reclassify Corporate Drive Files

Central work: `Arzov/arz-org#269` · accountable: CEO · approver: requesting human.

## 1. Intent

| Concern | Contract |
|---|---|
| Goal | Reclassify the 779 files migrated by ORG-259 into the six approved departments under the Arzov and Streeling project trees |
| Layout | `{arzov-dev,arzov-prd}/projects/{arzov,streeling}/{tch,grw,dsn,lgl,fin,str}`; no separate root `org` folder |
| Authorization | Human approved execution after correcting the proposed layout; the approval includes the 18 bounded PRD moves |
| Decision filter | Assumption-based: Connect through one project taxonomy; Transcend through durable information architecture; Entertain not directly applicable |
| Acceptance | 779 migrated file IDs remain present once each under approved parents; 761 DEV and 18 PRD; names, MIME types, extensions and environments unchanged |
| Exclusions | No legacy-drive mutation, content inspection, rename, overwrite, format conversion, sharing change, or movement of the pre-existing `streeling-mockup.html` |

## 2. Delivery Plan

1. Freeze a metadata-only manifest of the 779 migrated IDs and their approved destination departments.
2. Create missing department folders under both known projects in DEV and PRD.
3. Move deterministic folder subtrees and individual root exceptions in DEV; validate all 761 migrated IDs.
4. Notify the human immediately before the approved PRD wave, move the 18 PRD files, and validate them.
5. Remove the empty root `org` folder only after its contents are proven relocated; retain both legacy shared drives unchanged.

| Concern | Boundary |
|---|---|
| Route | `chore/org-269-reclassify-drive-departments` → `dev`; central completing PR |
| Arzov placement | Organization-level and project-level artifacts share the same department roots; no `organization` or `project` intermediate folders |
| Reclassification | `architecture`, `credentials`, `backup`, `mongo-atlas`, `legacy` → TCH; `app`, `branding`, `logo`, `toolkit` → DSN; `stores`, `social-media`, `audios`, `videos` → GRW; `internal/business-model`, `studios`, `teams` → STR |
| Empty departments | LGL and FIN remain valid empty skeletons unless metadata supplies an unambiguous matching file; files are never forced into them |
| Collision rule | Stop the affected move if the destination already has a different same-name item; never overwrite or duplicate |
| Identity rule | Drive moves preserve the existing file or folder ID; every mutation receives metadata readback |

## 3. Evidence

| Criterion | Required evidence | Validation |
|---|---|---|
| Approved structure | Root and project folder listings by stable ID | V2 |
| Complete population | 779 migrated IDs: 761 DEV and 18 PRD | V2 |
| Correct department | Manifest destination parent compared with post-move parent chain | V2 |
| Format and identity preservation | Before/after ID, name, MIME type and extension comparison | V2 |
| Legacy preservation | Re-read the four legacy shared-drive inventories without mutation | V2 |
| Excluded file preservation | Pre-existing `streeling-mockup.html` remains at its original ID and parent | V2 |

Executable applicability: no. This is a provider-native metadata and file-parent operation; static specification review plus fresh Drive metadata readback are the required evidence.

## 4. Work Packages

| Package | Executor | Depends on | Deliverable |
|---|---|---|---|
| K1 | CEO | None | Issue, Project metadata, central route, spec and open PR |
| M1 | CEO | K1 | Frozen 779-file metadata manifest and collision checks |
| D1 | CEO | M1 | Missing DEV skeleton and 761 verified DEV moves |
| P1 | CEO | D1 | Human notification, missing PRD skeleton and 18 verified PRD moves |
| F1 | CEO | P1 | Root cleanup, full provider readback and PR/Issue fan-in |

External Drive state is shared and order-dependent; all folder and file mutations are serialized by the CEO.

## 5. Fan-In Evidence

Observed on `2026-10-15` through Google Drive metadata and provider-native move receipts. File contents, secret values, and sensitive filenames were not inspected or recorded.

| Check | Result |
|---|---|
| Preflight scope | New corporate drives only: `arzov-dev` and `arzov-prd`; no legacy-drive mutation was requested or issued |
| Manifest | 779 unique migrated IDs: 761 DEV and 18 PRD; one pre-existing DEV HTML file excluded |
| Skeleton | Created 8 missing department folders in DEV and 8 in PRD; both projects now expose `tch`, `grw`, `dsn`, `lgl`, `fin`, and `str` |
| DEV moves | 9 deterministic folder moves and 1 individual file move; all 761 migrated DEV IDs read back at their approved paths |
| PRD moves | 6 individual file moves; 2 remained TCH, 2 were correctly reclassified as LGL, and 2 as FIN; the remaining 12 were already correctly under Streeling TCH |
| Final department allocation | TCH 309 · GRW 178 · DSN 275 · LGL 2 · FIN 2 · STR 13 = 779 migrated files |
| Parent structure | Both new-drive roots contain only `projects`; no residual `org` folder or child folder remains |
| Identity and format | Zero missing IDs, duplicate IDs, path mismatches, name mismatches, or MIME mismatches; preserved names also preserve actual extensions |
| Excluded existing file | `streeling-mockup.html` retained its original ID, parent, and `text/html` MIME type |
| Forbidden actions | No legacy-drive move/copy/delete, file-content inspection, rename, overwrite, permission change, or format conversion performed |

Validation: V2 provider metadata readback passed. V3 unverified.
