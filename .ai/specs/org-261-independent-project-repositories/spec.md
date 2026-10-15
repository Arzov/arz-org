# Specification — Independent Project Repositories

Central work: `Arzov/arz-org#261`

## 1. Intent

| Field | Contract |
|---|---|
| Approval | User approved implementation and `.ai/projects/` layout; follow-up confirmed all former project repositories beside primary `arz-org`, allowing obsolete containers/workspace removal after preservation |
| Owner | CEO; human retains closure and destructive-action gates |
| Scope | ORG / TCH; repository names remain independent of work scope |
| Alignment | Connect: shared project knowledge; Transcend: scalable independent repository operation |
| Outcome | Independent sibling repositories; centralized project knowledge; unified GitFlow; repository-owned worktrees |
| Exclusions | Initial no-merge gate superseded by explicit human closure below; no release, deployment, publication, secret inspection/decryption or signing-state mutation |

## 2. Delivery Plan

1. Inventory local state without reading secret contents; preserve existing changes and repository history.
2. Register projects in `.ai/projects/registry.yaml`; migrate README, knowledge, skills and specs into `.ai/projects/{project}/`.
3. Update canonical governance and runtime adapters together; project skill stubs resolve centralized canonical sources.
4. Create `dev` from verified `main`; existing `org/261-independent-project-repositories` → `main` is the legacy bootstrap. Under human closure merge child PRs, then PR #262, capture accepted `main` SHA, create non-closing `chore/org-261-bootstrap-dev` from that SHA → `dev`, merge and verify migration parity before Project `Done`, cleanup or new routes. This sole bootstrap reconciliation bypasses normal base/final-PR ordering, never protection.
5. Clone independent siblings; prove old HEAD ancestry and preserve original ignored configuration. User follow-up authorizes native `arz-credentials` clone at the same level, without secret inspection, decryption, rotation, Match execution or signing-branch mutation. Remove tracked gitlinks/containers in this route; retain originals until integration and safe artifact disposition.
6. Validate static references, runtime discovery, independent Git storage and cleanup rules; retain this task route until explicit human closure.

| Location | Contract |
|---|---|
| Project context | `.ai/projects/{project}/README.md`, `knowledge/`, `skills/`, `specs/` |
| Organization context | `.ai/skills/`, `.ai/specs/` |
| Clones | Siblings of primary arz-org by default; portable registry contains no personal absolute path |
| Worktrees | Each repository's ignored `.ai/.worktrees/{SCOPE}-{issue}-{slug}/` |

## 3. Evidence Contract

| Acceptance | Required proof |
|---|---|
| Knowledge preserved | Before/after inventory; migrated project documents and identifiers |
| Skills discoverable | Matching runtime stub names and canonical targets; available native discovery |
| Independent repositories | Expected remotes, HEADs, worktree registrations and self-contained Git directories; preserved dirty/untracked state |
| Unified GitFlow | Remote `dev` receipt; correct source/target grammar and legacy transition |
| Obsolete layout removed | No active gitlinks or `.gitmodules`; no active old paths; historical records explicitly excluded |
| Safe closure | Documented exact per-repository PR, branch and worktree inventory; no force cleanup or permanent-branch removal |

Declarative migration: static/schema/runtime validation, no artificial executable tests. No new imperative automation is planned.

## 4. Work Packages

| Package | Dependencies | Owner / allowed scope |
|---|---|---|
| Inventory | none | CEO: local Git and provider receipts |
| Lifecycle | inventory | Worker: canonical GitFlow, tracking and SDD guidance only |
| Project migration | inventory | CEO: project artifacts, registry and physical repository independence |
| Runtime | migrated paths | Worker: runtime adapters and skill discovery guidance only |
| Fan-in | all packages | CEO: root documentation, remaining references, validation and PR evidence |

## Evidence

- Initial primary HEAD: `68aa0e3f0c038d4dde49a534cbeb65d47c3cfdf2`; primary main fast-forwarded without tree changes.
- Existing unstaged gitlink differences: stg-api `44a7650075eaae28ea77240ac0b50b762f0e1b02`; stg-infra `4a35ed5a0533eb399463059ec3fd839fb8b7e0a5`. They are user state, not migration edits.
- Closure, merge and task-worktree cleanup: pending human acceptance.

### Route and Preservation Inventory

| Repository | Route / state |
|---|---|
| `Arzov/arz-org` | PR #262 → `main`; remote `dev` created at base `68aa0e3`, provider reports protected; post-main bootstrap reconciliation pending closure |
| `Arzov/stg-api` | Independent sibling `stg-api`; PR #51 `chore/org-261-repository-worktrees` → `dev`; old HEAD ancestor of new `dev` |
| `Arzov/stg-app` | Independent sibling `stg-app`; PR #46 same branch/target; old HEAD ancestor of new `dev` |
| `Arzov/stg-infra` | Independent sibling `stg-infra`; PR #24 same branch/target; old HEAD ancestor of new `dev` |
| `Arzov/arz-credentials` | Independent sibling `arz-credentials` cloned on administrative `main`; original and new HEAD `75940cea397c16c60f02de84201616a1fa98d5c9`; original untouched, no signing operations |

- Child worktrees: each owning clone `.ai/.worktrees/ORG-261-repository-worktrees/`; this central task retains its already allocated legacy bundle path until closure, no active-worktree move.
- Ignore-rule bootstrap: child primary clones do not ignore the new worktree root until their PRs integrate; primary `.ai/` is accounted local migration state. No broad add/clean there.
- Original API ignored state: `.env`, `.gradle/`, `.kotlin/`, `build/`; App: `.env`, `.gradle/`, `build/`, `composeApp/build/`, `iosApp/Configuration/Config.local.xcconfig`, `local.properties`. Contents not read/copied. Original Infra ignored inventory empty.
- Original primary `projects/` and workspace file remain on old `main` until authorized integration; physical removal waits for preservation/disposition, never force deletion.
- Historical specs moved without body changes; old paths inside records remain historical, current roots/registry govern resume. Knowledge/skill directories without content are not scaffolded.
- Review: fresh read-only worker found stale engineering GitFlow and missing dev bootstrap reconciliation; CEO corrected both before final validation.

### Confirmed Sibling Layout

```text
Arzov/
  arz-org/
  arz-credentials/
  stg-api/
  stg-app/
  stg-infra/
```

- User approved this location explicitly in follow-up; registry `workspace.clone_root: ..` already encodes it relative to primary `arz-org`, never the task worktree.
- CEO executed `git clone --branch main https://github.com/Arzov/arz-credentials.git /home/franco/Documentos/Arzov/arz-credentials` after verifying the destination parent and absence; native Git transferred repository objects, not a manual secret-file export. No secret contents inspected, printed or decrypted; remote signing branches were not mutated.
- CEO verified the signing clone's root, private `.git`, clean status, exact old HEAD ancestry and sole administrative `main` worktree; originals remain preserved until integration/cleanup, not evidence of a missing independent clone.
- Physical deletion of primary `projects/` remains pending integration plus preservation/disposition of original ignored configuration. The approved obsolete workspace removal is already committed in PR #262, not yet applied to primary `main`.

### Validation Receipts

| Executor / command | Observed result |
|---|---|
| CEO and workers: `git diff HEAD --check` | Passed; declarative changes only |
| CEO and runtime worker: `jq -e . opencode.json .claude/settings.json` | Both JSON files parse |
| CEO and runtime worker: `opencode debug skill --pure` | OpenCode 1.19.0 discovers 16 root stubs, including both migrated STG skills |
| CEO: `git ls-files -- projects`; indexed project modes | No tracked old project paths or gitlinks; moved historical specs retain identical Git blob IDs |
| CEO: owning-clone `git rev-parse --show-toplevel --absolute-git-dir`; `git merge-base --is-ancestor <old-head> HEAD` | Three independent `.git` directories; all old STG HEADs preserved in new dev ancestry |
| CEO: child `git diff --check`; `git check-ignore .ai/.worktrees/probe` | Passed in all three child routes; PR diffs contain only `.gitignore` |
| CEO: `gh api repos/Arzov/arz-org/branches/dev`; effective rules | Protected dev at verified base; deletion/non-fast-forward denial, squash PR review and corporate author/committer requirements; no ruleset mutation |
| Fresh review worker: exact-fix diff and whitespace review | Both P1 governance/bootstrap findings resolved; not independent execution of physical migration |

- Registry YAML: reviewed statically against its documented contract; no installed YAML/schema CLI was available. No custom script or tool installation introduced.
- Claude/Codex native UI discovery and effective permission semantics: not tested; restart/reload required after integration. OpenCode external directories now request native authorization rather than blanket access; signing-path protections follow independent clones.
- Full product builds/tests/coverage omitted: ignore-only child changes and declarative central policy/config; no executable product behavior changed. `V2 unverified`; `V3 unverified`.
- Conservation: worker baseline/final line/word counts strictly decrease for rewritten existing policy files; changed rules mapped by package. No exhaustive numbered normative-sentence census was completed, so exact rule-count parity is unverified. Approved amendments: paths, GitFlow, worktree ownership, scope semantics and portable protections; historical bodies preserved.
- Merge, bootstrap reconciliation, Issue closure, branch/worktree cleanup, release, deployment, publication, spend and outreach: `NOT PERFORMED`.

## Human Closure and Preservation

- Human explicitly requested task closure; dependency-ordered admin merges, bootstrap reconciliation, terminal record updates and eligible route cleanup are authorized. No publication/deployment/spend/outreach authority.
- Read-only worker inventoried source refs, reflogs, local/ignored paths and registrations before any retirement. Seven historical Infra commits were absent from fresh sibling reachability; other repositories had no missing commits.
- CEO imported original heads, remotes, tags and checkout HEAD into each sibling's local `refs/archive/org-261/pre-migration/` namespace using native `git fetch --no-tags --no-write-fetch-head <original-source> <explicit-refspecs>`. No remote branch, ordinary local branch or Git configuration was overwritten. All four source-to-sibling reachable-history comparisons, including reflogs, then reported zero missing commits.
- Original directories moved intact, without overwrite or content inspection, into private `/home/franco/Documentos/Arzov/.preserved-ORG-261/` (`0700`). API/App ignored inventory remains unchanged; explicit original `--git-dir` plus preserved `--work-tree` status checks are clean for all four snapshots. Original module storage is retained; snapshots' old relative `.git` pointers are historical, not active repositories.
- Config/caches remain recoverable in private snapshots rather than copied/activated in fresh sibling clones; local recovery README records paths and restrictions. This preserves all data while allowing the obsolete `projects/` container to disappear on primary integration.

| Intermediate PR | Verified accepted merge SHA |
|---|---|
| `Arzov/stg-api#51` | `38ea0fad079c60ef44476d8d8e52e302b00058ff` |
| `Arzov/stg-app#46` | `f9c212f4ed9a8dd29db2bca6bd0dbc4d719b70f7` |
| `Arzov/stg-infra#24` | `ea974bd6505ba316bac6314be7f932db07bad104` |

- All three merge attempts used `--squash --admin --match-head-commit <verified-head>`; provider receipts report `MERGED`. Sibling primary `dev` checkouts fast-forwarded; `.ai/.worktrees/` is now ignored by each owning primary.
- Remaining ordered closure evidence belongs in the final central PR/bootstrap PR and the single terminal Issue Resolution: central accepted SHA, dev tree parity, lifecycle reconciliation, exact route cleanup and preservation location. Earlier `NOT PERFORMED` entries describe pre-closure checkpoints, not the final outcome.
