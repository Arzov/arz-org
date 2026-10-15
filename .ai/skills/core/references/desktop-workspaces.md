# Desktop Workspaces

Local `arz-org` · canonical CEO guidance · approved skills · no MCP dependency. Application/account setup remains user-only; read-only bootstrap and explicit framework install are separate intents. Neither authorizes local application installation, account connection, global changes, or arbitrary workspace writes.

## Owners
| Concern | Authority |
|---|---|
| Roles and configured workers | [AGENTS.md](../../../../AGENTS.md) |
| Claude entrypoint | [CLAUDE.md](../../../../CLAUDE.md) |
| Approved skills and addition gate | [SKILLS.md](../../../../SKILLS.md) |
| CEO operating instructions | [org-ceo-playbook](../../org-ceo-playbook/SKILL.md) |
| Permissions and Google Cloud authentication | [Standards](standards.md#runtime-and-tool-authority) |
| Durable work and route lifecycle | [Work management](../../work-management/references/work-management.md) |
| External tools and artifacts | [Official tools](official-tools.md) |
| Corporate Drive installation and secret-storage guidance | [Google Drive](google-drive.md) |

## Client Capability Contract
| Client / mode | Instruction loading | Skill access | Boundary |
|---|---|---|---|
| Codex · local repository | Automatic `AGENTS.md` discovery; effective chain may include overrides | Repository `.agents/skills/*/SKILL.md` stubs → canonical sources | Verify actual root and loaded guidance; no universal `org-worker` configuration |
| Claude Desktop · Code · Local | `CLAUDE.md` project instructions | `.claude/skills/*/SKILL.md` stubs → canonical sources | Verify Local environment, effective permissions, and configured agents |
| Claude Desktop · Cowork · selected folder | Explicit folder instructions and bootstrap prompt below | Read canonical files explicitly; no assumed repository-stub discovery | No assumed `CLAUDE.md` autoload; folder access can differ from shell workspace |
| Claude Desktop · ordinary Chat / uploaded Project context | Uploaded documents and explicit project instructions | Uploaded approved skill context; no assumed local discovery | Detached context; not guaranteed live local-folder mode |

- Instruction files express obligations, not a cross-client security sandbox; only actual runtime, OS, and provider controls enforce permissions.
- if `org-worker` is not configured and available → direct CEO execution; no substitute company role or delegation to general built-ins.

## Manual Setup by Client

### Common Preflight
1. Select the assigned `arz-org` checkout/worktree; record path, branch, HEAD, dirty state. No duplicate route for client setup.
2. Verify root `CLAUDE.md`, `AGENTS.md`, `SKILLS.md`, `.ai/skills/`, and required `.ai/projects/` context. Select the route root, not its parent or a sibling clone.
3. Record client version, OS, mode, and visible permission controls; check current official availability before relying on screenshots or old menu names.
4. Complete the client-specific steps; run the read-only bootstrap before any task. Missing access or conflicting instructions → report the gap, not guessed context. To install the framework, use the separate [INSTALL procedure](#explicit-framework-install).

| Repository resolution | CEO action |
|---|---|
| Project context | Read `.ai/projects/registry.yaml` and `.ai/projects/{project}/README.md`; skills under `skills/`, specs under `specs/`, knowledge under `knowledge/` |
| Local code | Default independent clones: siblings of primary `arz-org`; verify repository root, remote, branch, HEAD and dirty state before use; clone on demand only within task authorization |
| Task routes | Each repository owns `.ai/.worktrees/{SCOPE}-{issue}-{slug}/`; central knowledge stays in `arz-org`, not clones |
| External access | Native client/OS permissions authoritative; no blanket external grants or automatic additional-directory registration; unavailable access → report boundary |
| Skill discovery | Root stubs → canonical `.ai/skills/` or `.ai/projects/{project}/skills/`; never recursively register project/spec roots |

### Codex · Local
1. User-only setup · current official [Codex app guide](https://developers.openai.com/codex/app/), supported OS; unavailable → stop, no workaround. Open intended existing local `arz-org` checkout/worktree root, not remote/cloud copy.
2. Verify automatic root `AGENTS.md` loading and repository `.agents/skills` in native skills UI; no skill installer or global instructions.
3. Send bootstrap; verify absolute root, revision, instruction chain, permissions before work.

### Claude Desktop · Code · Local
1. User-only download/update · official [Desktop documentation](https://code.claude.com/docs/en/desktop); verify OS/account eligibility. Open **Code** → **Local** → existing `arz-org` root/assigned worktree; no Cloud/SSH.
2. Inspect session permission mode, no global changes; verify project `CLAUDE.md` and expected `.claude/skills` names via skills menu or `/` selector.
3. Send bootstrap; separately verify configured `org-worker`, not just skills. No task mutations during setup.

### Claude Desktop · Cowork · Folder

1. User-only setup · [Get started with Cowork](https://support.claude.com/en/articles/13345190-get-started-with-cowork); verify current local-file capability, plan/OS eligibility. Select only intended existing `arz-org` via folder-access control; no broad home access or service connections.
2. User-only folder instructions · paste bootstrap there and send as initial prompt; no assumed `CLAUDE.md` autoload or `.claude/skills` registration.
3. Verify accessible folder mapping/original local root; inaccessible Git metadata/skill targets → revision/access unverified; stop local mutation until verified in a capable client.

### Claude Desktop · Chat · Uploaded Context

1. User-only setup · official [Claude download](https://claude.com/download), [Projects guide](https://support.claude.com/en/articles/9517075-what-are-projects). User-only attachments · approved root instructions, CEO playbook, standards, writing style, task-relevant skills/references only; preserve paths; no credentials/unrelated private data.
2. Manifest · repository, source branch/HEAD, export date, included paths, known dirty changes. Bootstrap in project instructions/first message; explicitly uploaded, not live checkout.
3. Snapshot conversation/planning/review only; local execution/mutation claims require verified local-capable session. Uploads prove no current root, permissions, or revision.

## Copyable Folder Bootstrap

Paste unchanged for folder-capable clients; in Chat, supply the named files and identify them as a detached upload.

```text
Act as Arzov's org-ceo for this arz-org workspace.
Read root CLAUDE.md, AGENTS.md, and SKILLS.md.
Read .ai/skills/org-ceo-playbook/SKILL.md.
Read .ai/skills/core/references/standards.md and writing-style.md in that directory.
Follow canonical links and load only the approved skills relevant to the task.
Before tasks, report the exact accessible root, branch, HEAD revision, dirty state, loaded instructions, available approved skills, and actual permissions.
For local-folder mode, mark inaccessible or unverified context explicitly; stop operational work if the required workspace cannot be verified.
For uploaded Chat context, verify the supplied manifest and named files; mark live root, HEAD, dirty state, and tool access unavailable. Permit snapshot-only conversation, planning, and review; no operational execution or claim of live workspace readiness.
Use direct CEO execution if org-worker is not configured; do not substitute other agents.
This is read-only bootstrap: no file writes, installs, plugins, MCP, account connections, global settings, or external mutations.
Report readiness and gaps; do not start an operational task from this setup prompt.
```

## Explicit Framework Install

`install framework` is a separate user authorization, not a synonym for read-only bootstrap. Declarative procedure only; no installer script, MCP, automatic application install, account connection, or credential processing.

1. Complete the bootstrap; verify canonical core standards, CEO playbook, approved skill sources/runtime discovery, loaded agents and actual permissions. Missing worker → direct CEO, not a substitute agent; missing files → partial installation, no invented readiness.
2. Follow [work-management owner](../../work-management/references/work-management.md) for started work versus conversation and explicit tracking opt-out; reuse an existing assigned route. This procedure does not grant arbitrary local file edits or runtime repairs.
3. Read [Corporate Google Drive](google-drive.md); use only EXISTING connected Drive tools. Verify effective corporate requester, organization, shared-drive IDs, visibility, administrative capability and parent write permissions; no silent account/identity switch.
4. Apply [idempotent scaffold sequence](google-drive.md#idempotent-scaffold-sequence): exact safe DEV missing scaffolding may proceed under install authorization; before any missing PRD unit/folder creation, notify the user and obtain exact explicit action/target authorization. No automatic PRD content or permissions.
5. Report local verification, reused/created non-secret scaffold metadata and readback, blocked targets and missing capabilities. No Drive tools → partial local installation / pending Drive, never claim corporate Drive is installed or accessible. Secret storage guidance remains [manual and access-conditional](google-drive.md#manual-secret-storage).

### Copyable INSTALL Prompt

Use in a verified local-folder session; detached uploads permit snapshot guidance only, not installation execution.

```text
INSTALL the Arzov framework in this existing arz-org local workspace.
First run the read-only bootstrap from .ai/skills/core/references/desktop-workspaces.md.
Verify core standards, approved skills, effective agents, root/revision and actual permissions; report missing local context as partial, not ready.
Read .ai/skills/core/references/google-drive.md and follow its exact identity, visibility, admin, naming, layout and secret-storage rules.
Use only EXISTING connected Drive tools; verify the effective @arzov.com corporate organization and shared drive IDs, never My Drive/personal fallback or a silent identity change.
Under this install authorization, inspect scaffold metadata and create only exact safe missing DEV scaffolding after verified administrative capability, proven absence and provider permission.
Before creating any missing PRD shared drive or folder, notify me of the exact action and target and obtain my exact explicit authorization; never infer it from INSTALL.
Do not change sharing, membership or security settings, create PRD content, install applications/MCP, connect accounts, write arbitrary local files or process credentials.
No secret-content read, search, index, upload, download, export or sync during setup; manual secret placement recommendations only, conditional when PRD access is unverified.
Follow work-management for tracking choice; reuse an existing assigned task route, honor explicit opt-out, never fabricate Issues or work IDs or create empty work folders per chat.
Read back created scaffold IDs and report verification, reused/created targets, limitations and pending actions; absent Drive tools means partial local installation with Drive pending, not a full-install guarantee.
```

## Verification and Troubleshooting

| Trigger | Check / response |
|---|---|
| Wrong root or revision | Compare session root and Git HEAD with the intended route; reopen the exact root; no mutations until reconciled |
| Missing skill | Check expected name in `SKILLS.md`, runtime stub, canonical target, and folder accessibility; explicit canonical read is not proof of native discovery |
| Native discovery available | Optionally inspect Codex skills UI or Claude skills selector; `opencode debug skill` only in an authorized OpenCode session; discovery proves loading, not authorization |
| Unexpected instructions | Inspect effective global/project/nested instruction chain; report conflicts; do not edit global settings or remove overrides as setup |
| Missing `org-worker` | Direct CEO; record no configured worker; provider internal helpers are not Arzov delegation destinations |
| Changed entrypoint, skill, or runtime files | Reload/new session or quit and restart the relevant client; verify again; record tested version rather than assume hot reload |
| Unsupported OS, mode, or menu | Recheck linked official docs and installed version; choose an available verified local mode or report limitation; no automatic workaround |
| Inaccessible folder or link target | Report exact inaccessible path and permission boundary; do not widen access silently |
| Install cannot verify Drive identity/admin/absence | Follow [Drive gates](google-drive.md#identity-and-authority); no creation or personal fallback; report partial local installation / pending Drive |
| Detached exports stale | Compare manifest against current authorized source; user refreshes approved context after changes; no automatic folder synchronization |

## Cross-Client Continuity

| Transition | Required continuity |
|---|---|
| Local task execution | One mutating client session per task worktree; bounded path-disjoint workers only through CEO-owned envelopes; no independent competing client writers |
| Resume in another client | Stop the previous mutating session; reopen the same authorized route; reverify root, revision, dirty state, skills, and permissions |
| Handoff | Tracked: durable Issue/PR/spec links, exact route/HEAD and pending decisions/evidence/blockers. Untracked: explicit opt-out, authorized objective/deliverable, detached path/HEAD if applicable, evidence/blockers; Issue/PR fields `not applicable`; preserve the authorized context rather than assuming another client shares chat memory |
| External artifact | Preserve provider link and metadata through [Official tools](official-tools.md#artifact-continuity); no implied upload, sharing, or synchronization |

## Official Compatibility Sources

Documentation baseline: `2026-10-13` · source review only · no actual desktop UI or integration validation.

| Subject | Official source |
|---|---|
| Codex skills and repository discovery | [Build skills](https://developers.openai.com/codex/build-skills.md) |
| Codex instruction chain | [AGENTS.md configuration](https://developers.openai.com/codex/agent-configuration/agents-md.md) |
| Claude Code Local, permissions, and desktop modes | [Desktop application](https://code.claude.com/docs/en/desktop) |
| Claude Code skill discovery | [Skills](https://code.claude.com/docs/en/skills) |
| Cowork local access and folder instructions | [Get started with Cowork](https://support.claude.com/en/articles/13345190-get-started-with-cowork) |
| Chat uploaded project knowledge | [What are projects?](https://support.claude.com/en/articles/9517075-what-are-projects) |
