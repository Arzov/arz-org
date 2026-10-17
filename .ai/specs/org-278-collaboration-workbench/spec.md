# Specification — Arzov Collaboration Workbench

Slug: `org-278-collaboration-workbench`
Central work: `Arzov/arz-org#278`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | approved |
| §2 Delivery Plan | CEO | approved |
| §3 Evidence | CEO | in-progress |
| §4 Work Packages | CEO | in-progress |

## 1. Intent — WHAT/WHY

### Problem

Arzov needs one internal web workspace for projects, conversations, repository-aware development, document/image context, and controlled AI/tool integrations. Current tools and repository contexts are fragmented.

### Decision Filter

Entertain: no · Connect: yes · Transcend: yes

Assumption-based: collaboration centralization improves team coordination and durable product delivery; adoption evidence is not yet available.

### Requirements

- R1: Projects, memberships, conversations, messages, document/image attachments, immutable context versions, and task runs.
- R2: Implement in `arz-org` with a Dockerized local-first topology; no host repository mounts or Docker socket in central containers.
- R3: Provider and MCP integrations behind explicit ports, scoped grants, consent, audit, and revocation.
- R4: Optional local companion owns local filesystem/repository access; default v1 access is read-only and disabled.
- R5: Provider subscriptions are never assumed to grant API/automation access; only official, user-authorized interfaces may be evaluated.
- R6: Repository, document, image, integration, and chat access is tenant/project authorized and auditable.
- R7: A static visual mockup defines the initial collaboration, repository context, and asset-generation experience before application stack implementation.
- R8: Project creation and project conversations are chat-first; project context is available by default and each chat attaches additional sources from its composer only when needed.
- R9: Providers, model catalogs, GitHub, Google Drive, MCP servers, credentials, and integration policy are application-global; projects receive explicit grants and chats select a permitted global model.
- R10: An opt-in local companion may discover supported user-installed CLIs (initially OpenCode, Claude Code, Codex, `gh`, and `gcloud`) and their non-secret readiness state. The companion alone may dispatch a user-approved request to an enabled CLI under the same OS account; it never reads, imports, displays, forwards, or stores CLI subscription credentials. Bounded mutations are warned and authorized, then executed when the active user's provider permissions allow them; the companion does not impose a separate policy prohibition.

### Done When

- [ ] AC1: `arz-org` has Dockerized collaboration-core code, README-owned validation, and the existing `main`/`dev` route.
- [ ] AC2: Authorized collaborators can create a project and isolated conversations; messages and attachments have project-scoped authorization and immutable context references.
- [ ] AC3: The collaboration core can execute a deterministic fake provider run, stream normalized state, cancel it, and persist an audit event without a real provider connection.
- [ ] AC4: Repository-aware v1 supports selected read-only snapshots through a workspace port; no central container accesses a host filesystem, host Git credentials, or Docker socket.
- [ ] AC5: Docker Compose starts `web`, `api`, `worker`, PostgreSQL, and local object storage with no production secret values committed or logged.
- [ ] AC6: Every high-risk action has server-side tenant/project authorization, short-lived scoped grant, append-only audit event, and revocation behavior.
- [ ] AC7: MCP, GitHub, Google Drive, local companion, and real provider connections remain disabled until each has an approved integration package, supported interface evidence, and explicit user authorization.
- [ ] AC8: The local companion reports only allowlisted CLI presence/version/readiness over loopback or OS-protected IPC; chat dispatch requires explicit per-provider enablement, permitted project/model policy, bounded context, and an audit event.

### Not Included

- Subscription credential capture, browser automation, token forwarding, shared provider sessions, or billing automation.
- Arbitrary MCP URLs/tools, local commands, shell execution, Docker socket access, repository-wide mounts, automatic synchronization, or autonomous write actions.
- Provider, GitHub, Drive, or MCP write/delete/share/export actions.
- PRD deployment, production OAuth connection, secret-manager selection/configuration, provider connection, external account creation, or local companion installation.
- Tenant-admin project-content access without an approved break-glass design.

## 2. Delivery Plan — HOW

### Approach

Implement the workbench in `arz-org` as a Dockerized modular monolith: browser `web`, authenticated `api`, background `worker`, PostgreSQL metadata, and S3-compatible object storage. Use public/internal Docker networks; central containers have no host mounts or Docker socket.

The `api` owns authorization, project/conversation state, context manifests, capability grants, provider/MCP ports, and append-only audit events. The `worker` dispatches only normalized, explicitly selected context bundles. A separately installed local companion, excluded from v1, is the exclusive future boundary for local repository/filesystem/CLI access and binds to loopback or OS-protected IPC.

Use `ModelProviderPort` and `ToolProviderPort`; start with deterministic fakes. The local companion can provide a `CliRuntimePort` for an allowlisted CLI executable only after its supported interface, terms, data policy, billing model, connection ownership, and explicit user enablement are approved. The browser and central containers never probe a host executable or access its authentication material. An MCP server can be added only through version-pinned allowlisting and per-tool consent.

### Artifacts and External Actions

| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| Architecture and security specification | `.ai/specs/org-278-collaboration-workbench/spec.md` | Central `feat/org-278-build-collaboration-workbench` → `dev` |
| Visual mockup | `prototypes/collaboration-workbench/index.html` | Central `feat/org-278-build-collaboration-workbench` → `dev` |
| Product source | `Arzov/arz-org` | Existing central route; application layout pending architecture decision |
| Docker topology | `arz-org` | Planned collaboration-core package |
| Provider/MCP/local companion evaluation | Official provider interfaces / user machine | Separate human-approved integration package per provider/tool |
| GitHub/Google Drive connection | Provider accounts | Separate exact consent, scopes, and connection authorization |

### Trust Boundaries

| Zone | Boundary |
|---|---|
| Application configuration | Organization-owned provider profiles, connector credentials, model catalog, MCP allowlist, global policy, and audit configuration |
| Browser | Untrusted input/content; never authorizes tenant, project, tool, or provider scope |
| API/control plane | Server-side identity, project authorization, grants, policy, audit, and revocation |
| Project data | Per-tenant/project rows and storage prefixes; DB stores object IDs/hashes/metadata, not duplicate attachment blobs |
| Local companion | Opt-in, loopback/IPC-only, selected canonical roots and allowlisted CLI discovery; read-only baseline; no central host access, credential access, or arbitrary shell execution |
| External provider/tool | Untrusted capability; receives only logged, task-scoped context and ephemeral least-privilege credentials |
| Secrets system | Separate from database/logs/prompts; encrypted per tenant/connection and never exposed in UI, artifacts, or telemetry |

### Dependencies and Risks

| Dependency/risk | Mitigation or evidence |
|---|---|
| Provider subscriptions may not expose supported automation interfaces | Treat each as unverified; fake provider first; evaluate official interface only under an approved package |
| Local CLI may be installed but not authenticated, supported, or permitted for automation | Report presence/readiness without secrets; keep disabled until the user enables that provider and the supported-interface package is approved |
| Prompt/tool injection | Default-deny grants; MCP allowlist; explicit per-tool consent; no autonomous writes; untrusted tool output |
| Cross-project disclosure | Server-side project authorization; tenant/project scoped data; authorization recheck on background jobs |
| Local host compromise | No central mounts/socket; companion excluded from v1; selected roots and read-only baseline for later evaluation |
| Credential leakage | Dedicated secret manager decision; OAuth PKCE where supported; encryption/rotation/revocation; redaction |
| Untrusted files/images | Type/size quotas, malware-safe processing design, sandboxed previews, data classification before AI submission |
| Collaboration race/revocation | Ordered/idempotent events, cancellation semantics, membership recheck, immediate grant/session revocation |
| Central repository and deployment topology | Application layout must preserve governed artifacts; DEV environment is a separate package; PRD remains an exact human gate |

### Human Decisions

1. Identity provider, MFA/session policy, corporate domains, and external-collaborator policy.
2. Single internal tenant versus future tenant isolation; roles, break-glass, and audit access.
3. First provider to evaluate, official interface, data-processing terms, billing ownership, retention/training policy, and allowed data classes.
4. GitHub/Drive scopes and v1 read-only versus write workflows.
5. Secret manager, key ownership/rotation/revocation, retention/deletion/legal-hold, and incident-response owner.
6. MCP allowlist governance, hosting model, consent UX, and forbidden tool classes.
7. Local companion platforms, approved roots, endpoint protection, and whether a later write capability is ever needed.

## 3. Evidence — PROOF

| ID | Covers | Evidence method | Source/path | Validation |
|---|---|---|---|---|
| E1 | Architecture and exclusions | CEO + adversarial worker review | This specification | V1 |
| E2 | Application layout | Repository static review, route receipts, README and Docker validation | `Arzov/arz-org` application paths | V2 |
| E3 | Collaboration authorization/audit | CEO-authored unit/acceptance tests with fakes | `arz-org` application test paths | V3 |
| E4 | Docker topology | Compose config/static validation and README command output | `arz-org` Docker files | V2 |
| E5 | Provider port/fake run | CEO-authored contract tests; no real provider claim | `arz-org` application test paths | V3 |
| E6 | External integration | Exact authorization, official-interface evidence, provider receipt | Provider record + source repository | V3 / human gate |

### Technology Tests

Executable applicability: yes — TypeScript with `pnpm`, Vitest, strict TypeScript compilation, and in-memory external-boundary fakes.

| Test ID | Type | Test path | Expected Red | Mock/fake boundaries |
|---|---|---|---|---|
| TT1 | acceptance | `apps/api/test/project-conversation-authorization.test.ts` | Cross-project conversation/attachment access denied | Database, identity, object store |
| TT2 | acceptance | `apps/api/test/context-grant-audit.test.ts` | Missing/revoked grant blocks provider/context dispatch and emits audit decision | Provider, queue, audit sink |
| TT3 | contract | `apps/worker/test/model-provider-port.*` | Fake streamed run cannot normalize/cancel/persist state | AI provider |
| TT4 | integration boundary | `apps/api/test/repository-snapshot-port.*` | Unapproved path/context cannot be selected; server has no host-path adapter | Local companion, filesystem, Git |
| TT5 | configuration | Docker Compose validation and README commands | Required containers/networks/secret boundaries absent | Docker engine/object store/PostgreSQL |

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | CEO + worker | none | Architecture investigation and repository strategy | Completed V1 research |
| W2 | CEO + worker | none | Threat model, trust boundaries, and human decisions | Completed V1 research |
| W3 | CEO | W1, W2 | Create and review the static visual mockup | Completed V1 prototype review |
| W4 | CEO | W3 | Approve this specification and resolve human decisions | Completed human planning gate |
| W5 | CEO | W4 | TypeScript + `pnpm` baseline; API entity boundaries under `apps/api`; no host CLI in central containers | Completed architecture decision |
| W6 | CEO | W5 | Author TT1–TT2 and README test contract before production code | Completed V3 test-contract envelope |
| W7 | CEO/worker | W6 | Collaboration core: membership authorization, context grant denial/audit, and in-memory fakes | In progress |
| W8 | CEO/worker | W7 | Repository snapshot port and Dockerized local development | Path-disjoint implementation envelopes |
| W9 | CEO | W8 | Per-provider/MCP/companion evaluation and authorization decision | Separate integration packages |
