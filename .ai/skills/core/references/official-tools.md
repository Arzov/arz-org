# Official Tools

Arzov framework official services: GitHub, Google Cloud Platform (GCP), and Google Drive. A configured Paperclip connector is the preferred path; native access is the audited fallback. Availability/authentication is not authorization; new connections remain user-controlled. Connector baseline: [Paperclip connectors](../../../paperclip/connectors.md). Drive scaffolding is a separately authorized provider operation under [Drive policy](google-drive.md).

## Tool Map

| Official service | Purpose | Preferred Paperclip connection | Native fallback | Arzov owner |
|---|---|---|---|
| GitHub | Repositories, Issues, PRs, portfolio | Configured GitHub connector | Existing user `gh` session · [GitHub CLI manual](https://cli.github.com/manual/) | [tch-github-operations](../../tch-github-operations/SKILL.md) |
| GCP | Authorized cloud investigation and bounded operations | Configured GCP connector/integration when supported | Active user's native `gcloud` authentication · [gcloud authentication](https://cloud.google.com/sdk/docs/authorizing) | [Standards → Google Cloud Operator Authentication](standards.md#google-cloud-operator-authentication) |
| Google Drive | Corporate shared-drive framework, documents and deliverables | Configured Google Drive connector | Existing connected corporate user access · [Drive file metadata](https://developers.google.com/workspace/drive/api/reference/rest/v3/files) | [Drive identity/scaffolding/secrets](google-drive.md) · [Artifact continuity](#artifact-continuity) |

## Access Boundaries

| Trigger | Action / authority |
|---|---|
| Tool installed, signed in, or visible | Verify applicable task envelope and actual runtime/provider permissions; no inferred mutation grant |
| Connector configured and authorized | Prefer it; retain the service's approval gates and record the actual connector result |
| Optional service connection | User-controlled separate decision; no account connection, connector configuration, or MCP setup under this guide |
| Preferred connector unavailable or insufficient | Use the native fallback when available; record the fallback and provider limitation; no credential request, silent identity switch, or automatic installation |
| GCP investigation | Use the configured approved GCP connector when supported; otherwise the active working user's native `gcloud`. Service account only for the exact user-identified bounded test; [authentication owner](standards.md#google-cloud-operator-authentication) |
| GCP PRD mutation | Exact human notification/authorization and provider permission under the [PRD owner](standards.md#google-cloud-operator-authentication); tool availability never replaces this gate |
| GitHub mutation | Approved bounded operation under [GitHub authority](../../tch-github-operations/SKILL.md); connector or fallback does not alter lifecycle gates |
| Drive artifact operation | Exact authorized artifact/action and visibility; no unrequested upload, download, sharing, export, or folder synchronization |
| Drive scaffold operation | [Drive scaffold gates](google-drive.md#drive-scaffolding); missing connection/admin verification → pending, never personal fallback |
| Drive secret-storage advice | User-manual upload allowed with appropriate access; [manual-secret owner](google-drive.md#manual-secret-storage); no setup content processing, broad secret inventory, or secret copies |
| Additional tool, plugin, or skill discovered | Record useful evidence in the relevant internal skill reference within authorized work; [candidate procedure](../../tch-technology/references/tool-candidates.md); no automatic adoption |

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
- Runtime continuity: [Repository workspace preflight](desktop-workspaces.md#runtime-continuity); publication and external execution: [work-management owner](../../work-management/references/work-management.md#growth-and-external-execution).
