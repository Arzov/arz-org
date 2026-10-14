# Specification — Desktop Workspaces

Central work: `Arzov/arz-org#255`

| Section | Owner | Status |
|---|---|---|
| Intent | CEO | approved by user task-start |
| Delivery | CEO | planning |
| Evidence | CEO | planning |
| Packages | CEO | planning |

## 1. Intent — WHAT/WHY

- Local `arz-org` workspace · portable CEO and canonical skills · no MCP dependency or installation.
- Official framework tools: GitHub, GCP, Google Drive; connection remains user-controlled.
- Additional tools, plugins, and skills: document candidates inside relevant internal skill references; never auto-install or auto-adopt.
- Decision filter: Connect — shared context across clients; Transcend — durable reusable organizational knowledge; assumption-based benefits, not measured outcomes.
- Human approver: requesting user; accountable owner: CEO; Scope `ORG`; Department `TCH`; Priority `Medium`; no deadline or dependencies.

### Acceptance

- [ ] AC1: Installation guide distinguishes Codex, Claude Desktop Chat, Cowork, and Code; no unsupported folder or instruction-loading guarantee.
- [ ] AC2: Compatible local entrypoints load canonical CEO guidance and expose the approved skill set without duplicating authority.
- [ ] AC3: Official tools, candidate discovery, approval boundaries, and external artifact continuity are documented.
- [ ] AC4: Canonical sources and affected runtime mirrors align; static validation and untested app behavior are reported.

### Exclusions

- MCP configuration; account connection; credentials; global app settings; new tool installation; infrastructure mutation; publishing; merge or closure.

## 2. Delivery Plan — HOW

| Package | Depends on | Ownership |
|---|---|---|
| Compatibility research | none | Read-only worker |
| Internal tool-reference proposal | none | Read-only worker |
| Local adapters and canonical alignment | Research fan-in | CEO |
| Static validation and bounded review | Implementation | CEO and fresh worker |

- Central-only route: `org/255-desktop-workspaces` → `main`; isolated worktree `.ai/.worktrees/ORG-255-desktop-workspaces/arz-org`.
- Preserve unrelated primary-checkout submodule changes; no child repository route required.
- Authorized mutations: bounded Markdown/declarative adapters and local links; commits, normal push, PR updates, Issue checklist maintenance; no terminal lifecycle transition.
- Risks: client-specific discovery, missing local access, stale exports, instruction-only limits, simultaneous writers; verify documentation before choosing adapters.

## 3. Evidence — PROOF

| Criterion | Required evidence | Level |
|---|---|---|
| AC1 | Official documentation and capability matrix review | V1 |
| AC2 | Entrypoint/link/frontmatter checks; available native discovery | V1 |
| AC3 | Policy and reference review | V1 |
| AC4 | Diff checks, runtime mirror inspection, actual command receipts | V1 |

- Declarative-only scope: no executable installer, hook, or separate executable test suite.
- Desktop interaction checks require an actual client session; unavailable sessions remain unverified.

## 4. Work Packages — STEPS

- Research workers receive read-only envelopes; CEO retains all decisions and shared-file writes.
- Implementation starts only after research fan-in freezes the client capability contract.
- Fan-in and closure evidence: pending; no acceptance or closure inferred from artifact completion.
