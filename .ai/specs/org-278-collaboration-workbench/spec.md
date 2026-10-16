# Specification — Arzov Collaboration Workbench

Slug: `org-278-collaboration-workbench`
Central work: `Arzov/arz-org#278`

| Section | Owner | Status |
|---|---|---|
| §1 Intent | CEO | draft |
| §2 Delivery Plan | CEO | draft |
| §3 Evidence | CEO | draft |
| §4 Work Packages | CEO | draft |

## 1. Intent — WHAT/WHY

### Problem

Arzov needs one internal web workspace for projects, conversations, repository-aware development, document/image context, and controlled AI/tool integrations. Current tools and repository contexts are fragmented.

### Decision Filter

Entertain: no · Connect: yes · Transcend: yes

Assumption-based: collaboration centralization improves team coordination and durable product delivery; adoption evidence is not yet available.

### Requirements

- R1: Projects, memberships, conversations, messages, document/image attachments, immutable context versions, and task runs.
- R2: Dockerized local-first topology; no host repository mounts or Docker socket in central containers.
- R3: Provider and MCP integrations behind explicit ports, scoped grants, consent, audit, and revocation.
- R4: Optional local companion owns local filesystem/repository access; default v1 access is read-only and disabled.
- R5: Provider subscriptions are never assumed to grant API/automation access; only official, user-authorized interfaces may be evaluated.
- R6: Repository, document, image, integration, and chat access is tenant/project authorized and auditable.

### Done When

- [ ] AC1: A provisioned `Arzov/arz-workbench` repository has Dockerized collaboration-core code, README-owned validation, and an initial `main`/`dev` route.
- [ ] AC2: Authorized collaborators can create a project and isolated conversations; messages and attachments have project-scoped authorization and immutable context references.
- [ ] AC3: The collaboration core can execute a deterministic fake provider run, stream normalized state, cancel it, and persist an audit event without a real provider connection.
- [ ] AC4: Repository-aware v1 supports selected read-only snapshots through a workspace port; no central container accesses a host filesystem, host Git credentials, or Docker socket.
- [ ] AC5: Docker Compose starts `web`, `api`, `worker`, PostgreSQL, and local object storage with no production secret values committed or logged.
- [ ] AC6: Every high-risk action has server-side tenant/project authorization, short-lived scoped grant, append-only audit event, and revocation behavior.
- [ ] AC7: MCP, GitHub, Google Drive, local companion, and real provider connections remain disabled until each has an approved integration package, supported interface evidence, and explicit user authorization.

### Not Included

- Subscription credential capture, browser automation, token forwarding, shared provider sessions, or billing automation.
- Arbitrary MCP URLs/tools, local commands, shell execution, Docker socket access, repository-wide mounts, automatic synchronization, or autonomous write actions.
- Provider, GitHub, Drive, or MCP write/delete/share/export actions.
- PRD deployment, production OAuth connection, secret-manager selection/configuration, provider connection, external account creation, or local companion installation.
- Tenant-admin project-content access without an approved break-glass design.

## 2. Delivery Plan — HOW

### Approach

Create `Arzov/arz-workbench` as a Dockerized modular monolith: browser `web`, authenticated `api`, background `worker`, PostgreSQL metadata, and S3-compatible object storage. Use public/internal Docker networks; central containers have no host mounts or Docker socket.

The `api` owns authorization, project/conversation state, context manifests, capability grants, provider/MCP ports, and append-only audit events. The `worker` dispatches only normalized, explicitly selected context bundles. A separately installed local companion, excluded from v1, is the exclusive future boundary for local repository/filesystem/CLI access and binds to loopback or OS-protected IPC.

Use `ModelProviderPort` and `ToolProviderPort`; start with deterministic fakes. A provider adapter can be added only after official interface, terms, data policy, billing model, connection ownership, and credential-storage approval. An MCP server can be added only through version-pinned allowlisting and per-tool consent.

### Artifacts and External Actions

| Artifact/action | Location/provider | Branch or authorization |
|---|---|---|
| Architecture and security specification | `.ai/specs/org-278-collaboration-workbench/spec.md` | Central `feat/org-278-build-collaboration-workbench` → `dev` |
| Product source repository | Proposed `Arzov/arz-workbench` | Separate repository-provisioning approval and child route |
| Docker topology | Proposed `arz-workbench` | Planned collaboration-core package |
| Provider/MCP/local companion evaluation | Official provider interfaces / user machine | Separate human-approved integration package per provider/tool |
| GitHub/Google Drive connection | Provider accounts | Separate exact consent, scopes, and connection authorization |

### Trust Boundaries

| Zone | Boundary |
|---|---|
| Browser | Untrusted input/content; never authorizes tenant, project, tool, or provider scope |
| API/control plane | Server-side identity, project authorization, grants, policy, audit, and revocation |
| Project data | Per-tenant/project rows and storage prefixes; DB stores object IDs/hashes/metadata, not duplicate attachment blobs |
| Local companion | Opt-in, loopback/IPC-only, selected canonical roots, read-only baseline; no central host access |
| External provider/tool | Untrusted capability; receives only logged, task-scoped context and ephemeral least-privilege credentials |
| Secrets system | Separate from database/logs/prompts; encrypted per tenant/connection and never exposed in UI, artifacts, or telemetry |

### Dependencies and Risks

| Dependency/risk | Mitigation or evidence |
|---|---|
| Provider subscriptions may not expose supported automation interfaces | Treat each as unverified; fake provider first; evaluate official interface only under an approved package |
| Prompt/tool injection | Default-deny grants; MCP allowlist; explicit per-tool consent; no autonomous writes; untrusted tool output |
| Cross-project disclosure | Server-side project authorization; tenant/project scoped data; authorization recheck on background jobs |
| Local host compromise | No central mounts/socket; companion excluded from v1; selected roots and read-only baseline for later evaluation |
| Credential leakage | Dedicated secret manager decision; OAuth PKCE where supported; encryption/rotation/revocation; redaction |
| Untrusted files/images | Type/size quotas, malware-safe processing design, sandboxed previews, data classification before AI submission |
| Collaboration race/revocation | Ordered/idempotent events, cancellation semantics, membership recheck, immediate grant/session revocation |
| New repository and deployment topology | Repository provisioning and DEV environment are separate packages; PRD remains an exact human gate |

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
| E2 | Repository provisioning | GitHub readback, route receipts, README and Docker validation | Proposed `Arzov/arz-workbench` | V2 |
| E3 | Collaboration authorization/audit | CEO-authored unit/acceptance tests with fakes | Proposed `arz-workbench` test paths | V3 |
| E4 | Docker topology | Compose config/static validation and README command output | Proposed `arz-workbench` Docker files | V2 |
| E5 | Provider port/fake run | CEO-authored contract tests; no real provider claim | Proposed `arz-workbench` test paths | V3 |
| E6 | External integration | Exact authorization, official-interface evidence, provider receipt | Provider record + source repository | V3 / human gate |

### Technology Tests

Executable applicability: yes — after the product repository is provisioned.

| Test ID | Type | Test path | Expected Red | Mock/fake boundaries |
|---|---|---|---|---|
| TT1 | acceptance | `apps/api/test/project-conversation-authorization.*` | Cross-project conversation/attachment access denied | Database, identity, object store |
| TT2 | acceptance | `apps/api/test/context-grant-audit.*` | Missing/revoked grant blocks provider/context dispatch and emits audit decision | Provider, queue, audit sink |
| TT3 | contract | `apps/worker/test/model-provider-port.*` | Fake streamed run cannot normalize/cancel/persist state | AI provider |
| TT4 | integration boundary | `apps/api/test/repository-snapshot-port.*` | Unapproved path/context cannot be selected; server has no host-path adapter | Local companion, filesystem, Git |
| TT5 | configuration | Docker Compose validation and README commands | Required containers/networks/secret boundaries absent | Docker engine/object store/PostgreSQL |

## 4. Work Packages — STEPS

| ID | Executor | Depends on | Deliverable or exact paths | Envelope |
|---|---|---|---|---|
| W1 | CEO + worker | none | Architecture investigation and repository strategy | Completed V1 research |
| W2 | CEO + worker | none | Threat model, trust boundaries, and human decisions | Completed V1 research |
| W3 | CEO | W1, W2 | Approve this specification and resolve human decisions | Human planning gate |
| W4 | CEO | W3 | Provision `Arzov/arz-workbench`; register repository/project context; create child route | Separate repository-provisioning envelope |
| W5 | CEO | W4 | Author TT1–TT5 and Docker/readme contract before production code | V3 test-contract envelope |
| W6 | CEO/worker | W5 | Collaboration core: projects, chats, attachments, context, authorization, audit, fake provider | Path-disjoint implementation envelopes |
| W7 | CEO/worker | W6 | Repository snapshot port and Dockerized local development | Path-disjoint implementation envelopes |
| W8 | CEO | W7 | Per-provider/MCP/companion evaluation and authorization decision | Separate integration packages |
