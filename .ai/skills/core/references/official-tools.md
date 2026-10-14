# Official Tools

Arzov framework official tools: GitHub, Google Cloud Platform (GCP), Google Drive. Availability/authentication is not authorization; new connections remain user-controlled. Explicit framework install uses existing connected Drive tools under [Drive policy](google-drive.md), separate from read-only bootstrap.

## Tool Map

| Official tool | Purpose | Native access / official source | Arzov owner |
|---|---|---|---|
| GitHub | Repositories, Issues, PRs, portfolio | Existing user `gh` session · [GitHub CLI manual](https://cli.github.com/manual/) | [github-operations](../../github-operations/SKILL.md) · [work tracking](work-tracking.md) |
| GCP | Authorized cloud investigation and bounded operations | Active user's native `gcloud` authentication · [gcloud authentication](https://cloud.google.com/sdk/docs/authorizing) | [Standards → Google Cloud Operator Authentication](standards.md#google-cloud-operator-authentication) |
| Google Drive | Corporate shared-drive framework, documents and deliverables | Existing connected corporate user access · [Drive file metadata](https://developers.google.com/workspace/drive/api/reference/rest/v3/files) | [Drive identity/scaffolding/secrets](google-drive.md) · [Artifact continuity](#artifact-continuity) |

## Access Boundaries

| Trigger | Action / authority |
|---|---|
| Tool installed, signed in, or visible | Verify applicable task envelope and actual runtime/provider permissions; no inferred mutation grant |
| Optional service connection | User-controlled separate decision; no account connection, connector configuration, or MCP setup under this guide |
| Native access unavailable | Report denied operation or missing capability; no credential request, silent identity switch, or automatic installation |
| GCP investigation | Active working user's native `gcloud`; service account only for the exact user-identified bounded test; [authentication owner](standards.md#google-cloud-operator-authentication) |
| GCP PRD mutation | Exact human notification/authorization and provider permission under the [PRD owner](standards.md#google-cloud-operator-authentication); tool availability never replaces this gate |
| GitHub mutation | Approved bounded operation under [GitHub authority](../../github-operations/SKILL.md); lifecycle gates remain [work management](../../work-management/references/work-management.md#lifecycle) |
| Drive artifact operation | Exact authorized artifact/action and visibility; no unrequested upload, download, sharing, export, or folder synchronization |
| Explicit framework install | [Drive scaffold gates](google-drive.md#bootstrap-and-install) and [INSTALL procedure](desktop-workspaces.md#explicit-framework-install); missing connection/admin verification → partial/pending, never personal fallback |
| Drive secret-storage advice | User-manual upload allowed with appropriate access; [manual-secret owner](google-drive.md#manual-secret-storage); no setup content processing, broad secret inventory, or secret copies |
| Additional tool, plugin, or skill discovered | Record useful evidence in the relevant internal skill reference within authorized work; [candidate procedure](../../technology/references/tool-candidates.md); no automatic adoption |

## Artifact Continuity

Provider record remains authoritative; repository records retain authorized supporting links/metadata, not an unrequested synchronized copy. Secret files use only [minimal restricted non-secret references](google-drive.md#manual-secret-storage), never the general metadata inventory below.

| Metadata | Record when authorized and available |
|---|---|
| Identity | Provider `id`, durable provider URL (`webViewLink` when available), artifact name, MIME type |
| Provenance | Related Issue/PR/spec, creator or owner, purpose, source repository/path/revision when derived from workspace content |
| Freshness | Provider `modifiedTime`, revision/version if exposed, observation/export date; unknown values explicitly unverified |
| Access | Intended audience, observed sharing/access scope, reviewing identity; no credential or token values |
| Disposition | Provider-native artifact or explicitly authorized detached export; canonical owner, approved next action, unresolved access/freshness gaps |

- if provider metadata or permission is unavailable → retain only authorized known facts and report the limitation; never invent access, revision, or synchronization guarantees.
- Session continuity: [Desktop workspaces](desktop-workspaces.md#cross-client-continuity); publication and external execution: [work-management owner](../../work-management/references/work-management.md#growth-and-external-execution).
