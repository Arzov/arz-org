# Corporate Google Drive

Canonical Drive framework · existing connected tools only · no MCP or executable installer. Setup inspects identity, capabilities, and scaffold metadata, never file contents.

## Identity and Authority

| Trigger | Required action |
|---|---|
| Existing Drive connection | Verify effective connected requester is corporate `@arzov.com`, belongs to Arzov's Workspace organization, and targets organization-owned shared drive IDs; email suffix alone is insufficient |
| Official units | Exactly `arzov-dev` (DEV) and `arzov-prd` (PRD); no LOC unit, My Drive folder substitute, personal account, or personal-drive fallback |
| Name match | Names are not unique; resolve organization ownership and stable `driveId`, read back by ID; duplicates or ambiguous ownership → stop, report candidates without choosing by name |
| Identity verified | Membership or corporate identity is not administrator authority; verify applicable administrative capability and provider creation permissions before create-if-absent |
| Admin verification unavailable | No creation; report provider/user limitation and pending exact operation, never invent a capability or silently change identity |
| Connection absent or insufficient | Partial local framework installation; Drive pending with missing capability/denied operation; no account connection, credential request, automatic tool installation, or readiness guarantee |
| Sharing, membership, security settings | Separate exact authorization; installation never silently changes permissions, restrictions, membership, or security posture |

## Bootstrap and Install

| Intent | Boundary |
|---|---|
| Read-only bootstrap | [Desktop bootstrap](desktop-workspaces.md#copyable-folder-bootstrap); load local framework and report readiness, no Drive mutation |
| Explicit `install framework` | [Desktop install](desktop-workspaces.md#explicit-framework-install); verify agents/skills and existing Drive connection; bounded metadata inspection and safe missing scaffolding under the sequence below |
| Missing DEV unit/folders | if install authorized, corporate organization/admin capability verified, absence proven, and provider permits → create only exact necessary DEV scaffold |
| Missing PRD unit/folders | Notify user of exact create action and target (existing `driveId`/parent IDs, or organization and proposed new unit); obtain exact explicit authorization before creation; generic install is insufficient |
| PRD content or permissions | No automatic creation/upload or permission change; scaffold authorization does not authorize content or security changes |

### Idempotent Scaffold Sequence

1. Verify local framework, connected identity, corporate organization, administrative capability, and available shared-drive operations. Do not activate stored keys or impersonate another identity.
2. List shared-drive metadata through every `nextPageToken`; verify appropriate organization-wide visibility with proven administrator privilege. `useDomainAdminAccess=true` is not a privilege grant. Hidden/inaccessible drives, incomplete listing, denied admin enumeration, or unsupported tools → absence unverified, not missing; no creation.
3. Resolve each official name to its corporate `driveId`; read back metadata, ownership/organization evidence and permissions/capabilities. No result from membership-only visibility or a not-found response does not prove nonexistence.
4. Inspect only necessary folder metadata under the verified drive and parent IDs; include shared-drive support, folder MIME type, non-trashed state, and complete pagination. Verify write capability on each parent; same-name duplicate, wrong parent, inaccessible folder, or incomplete result → stop that target, never create a substitute.
5. Build an exact missing-unit/folder plan from the layout below; reuse verified existing IDs. Create-if-absent only after the environment gate above. Recheck before each create; shared-drive retries retain the same provider idempotency `requestId` and body when supported. Folder creation is not name-idempotent: after uncertain results, reconcile metadata before retrying, never blindly duplicate.
6. Read back every created unit/folder by ID; verify name, organization/drive, parent, and folder type as applicable. Report reused/created IDs, verified targets, authorization, and unresolved gaps with non-secret metadata only; do not claim completion from an accepted request alone.

## Layout

Expand braces only to the listed known projects/departments. All folder segments and document slugs use lowercase kebab-case; file extensions preserve the actual format.

```text
{arzov-dev,arzov-prd}/projects/{arzov,streeling}/{tch,grw,dsn,lgl,fin,str}/
{department-root}/reference/
{department-root}/work/{lowercase-scope}-{github-issue}-{slug}/drafts/
{department-root}/work/{lowercase-scope}-{github-issue}-{slug}/deliverables/
{department-root}/work/{lowercase-scope}-{github-issue}-{slug}/evidence/
{department-root}/ad-hoc/{yyyy-mm-dd}-{slug}/
```

| Trigger | Placement / creation |
|---|---|
| Framework installation | Necessary known-project and listed-department skeleton only; organization-level artifacts belong to the applicable Arzov department, with no separate root `org` tree; no invented projects/departments or speculative work/ad-hoc folders |
| Reusable approved material | Department `reference/`; create only when needed, subject to environment gate |
| Concrete tracked work | Central Issue in `Arzov/arz-org`, then `Arzov Work` under [work-management owner](../../work-management/references/work-management.md); real Issue number before Issue-linked folder, no fabricated Issue |
| Conversation or planning only | No Issue and no empty work folder per chat; no automatic artifacts |
| Explicit tracking opt-out | No Issue/Project creation; [work-management owner](../../work-management/references/work-management.md) governs untracked work; no invented work ID |
| Needed untracked artifact | Optional dated `ad-hoc/` folder, only under authorized artifact/environment action; no fake Issue linkage |

## Names and Continuity

```text
work-folder = {lowercase-scope}-{github-issue}-{slug}
work-id = {lowercase-scope}-{github-issue}
native-document = {work-id}-{artifact}-{description}
detached-export = {work-id}-{artifact}-{description}-{yyyy-mm-dd}-v{NN}.{ext}
ad-hoc-native-document = {yyyy-mm-dd}-{slug}-{artifact}-{description}
ad-hoc-export = {yyyy-mm-dd}-{slug}-{artifact}-{description}-v{NN}.{ext}
```

| Artifact | Rule |
|---|---|
| Native document | Stable name and provider ID/URL; revisions remain provider-native, no date/version rename per edit |
| Export | Explicit authorized detached copy; date and zero-padded version such as `v01`; real extension, never a renamed incompatible format |
| Hypothetical examples only | Folder `org-123-framework-review`; files `org-123-decision-summary`, `org-123-decision-summary-2026-10-13-v01.pdf`, `2026-10-13-team-notes-summary` — not real Issues/artifacts |
| Handoff | [Official tools metadata](official-tools.md#artifact-continuity) and [desktop continuity](desktop-workspaces.md#cross-client-continuity); local work mode versus detached uploads explicit, no unrequested copy or synchronization |

## Manual Secret Storage

User permits Drive secret storage with appropriate access, including PRD. User-manual upload is the default; a dedicated vault is recommended, not required. Setup never processes secret files.

| Trigger | Guidance / boundary |
|---|---|
| PRD destination advice | Verify corporate requester's PRD access and target drive identity; manual upload requires write access to the exact destination, not administrator status; if unverifiable → conditional recommendation only, explicitly no claim of authorization or access |
| Environment | PRD secrets only in authorized PRD storage; DEV holds DEV secrets only, never PRD credentials |
| Before manual upload | User checks actual sharing, inherited membership/permissions, link access, external recipients, and download/copy risks; `access` or `security` directory labels do not enforce access control |
| Sharing unsafe or unverified | Report uncertainty; user verifies/restricts access under separate authorization before upload, no silent permission repair |
| Setup | No secret-content read/search/index/upload/download/export/sync; folder/identity/capability metadata only, no browsing secret-file inventory |
| Agent input or evidence | Never request secret values, contents, or actual credential filenames identifying sensitive IDs; never copy secrets into Git, chat, logs, or evidence |
| Secret-file metadata | Minimal non-secret purpose/environment and restricted reference only when authorized; no broad index, public inventory, or general continuity table containing sensitive identifiers |
| Stored GCP keys | Storage is not activation authority; [native-user authentication owner](standards.md#google-cloud-operator-authentication) unchanged; service account only for user-identified bounded test |

Recommended destinations/names below are hypothetical templates, not upload requests or verified access grants. Substitute a non-sensitive purpose; retain the real extension (`.json` only for actual JSON).

```text
{shared-drive}/projects/{project}/{department}/access/{provider}/{purpose}/
{shared-drive}/projects/arzov/{department}/access/{provider}/{purpose}/
arzov-prd/projects/streeling/tch/access/gcp/{purpose}/
stg-prd-gcp-{purpose}-{yyyy-mm-dd}-v01.json
arzov-dev/projects/streeling/tch/access/gcp/{purpose}/
stg-dev-gcp-{purpose}-{yyyy-mm-dd}-v01.json
```

## Official Sources

Reviewed `2026-10-13` · documentation evidence only · no Drive connection, account, or scaffold tested.

| Subject | Official source |
|---|---|
| Creation prerequisites, domain-admin privilege, ID readback, idempotent drive retries | [Manage shared drives](https://developers.google.com/workspace/drive/api/guides/manage-shareddrives) |
| Complete listing and visibility | [drives.list](https://developers.google.com/workspace/drive/api/reference/rest/v3/drives/list) |
| Shared-drive file/folder operations | [Shared-drive support](https://developers.google.com/workspace/drive/api/guides/enable-shareddrives) |
| Inherited permissions and capabilities | [Manage sharing](https://developers.google.com/workspace/drive/api/guides/manage-sharing) |
