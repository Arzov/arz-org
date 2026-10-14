# Specification — Desktop Workspaces

Slug: `org-255-desktop-workspaces`
Central work: `Arzov/arz-org#255`

| Section | Owner | Status |
|---|---|---|
| Intent | CEO | approved by user task-start |
| Delivery | CEO | approved within user-requested scope |
| Evidence | CEO | approved |
| Packages | CEO | approved |

## 1. Intent — WHAT/WHY

- Local `arz-org` workspace · portable CEO and canonical skills · no MCP dependency or installation.
- Official framework tools: GitHub, GCP, Google Drive; connection remains user-controlled.
- Additional tools, plugins, and skills: document candidates inside relevant internal skill references; never auto-install or auto-adopt.
- Decision filter: Connect — shared context across clients; Transcend — durable reusable organizational knowledge; assumption-based benefits, not measured outcomes.
- Human approver: requesting user; accountable owner: CEO; Scope `ORG`; Department `TCH`; Priority `Medium`; no deadline or dependencies.

### Acceptance

- [x] AC1: Installation guide distinguishes Codex, Claude Desktop Chat, Cowork, and Code; no unsupported folder or instruction-loading guarantee.
- [x] AC2: Compatible local entrypoints reference canonical CEO guidance and expose the approved skill set without duplicating authority; actual desktop loading remains unverified.
- [x] AC3: Official tools, candidate discovery, approval boundaries, and external artifact continuity are documented.
- [x] AC4: Canonical sources and affected runtime mirrors align; static validation and untested app behavior are reported.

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

### Planning Gate — Research Fan-In

- Official-doc research: Codex loads `AGENTS.md` and `.agents/skills`; Claude Code Local loads `CLAUDE.md` and `.claude/skills`; Cowork folder instructions use explicit bootstrap; ordinary Chat is uploaded context, not a verified local checkout.
- Freeze: declarative setup guide, no executable installer/plugin, no MCP; Codex stubs mirror approved Claude skill stubs; unsupported worker configuration means direct CEO execution, not another agent role.
- Package A, CEO: root entrypoints, `.agents/skills/*/SKILL.md`, canonical routing, runtime mirrors, continuity alignment.
- Package B, worker: new `.ai/skills/core/references/desktop-workspaces.md`, `.ai/skills/core/references/official-tools.md`, `.ai/skills/technology/references/tool-candidates.md`; no shared-file edits.
- Package C: static validation and read-only review after A + B; client UI behavior explicitly unverified without a desktop session.
- User task-start approves the bounded governance change; no further clarification needed; installation and provider connections remain excluded.

## Fan-In — Static Delivery

| Evidence | Executor | Observed result |
|---|---|---|
| Official compatibility research | Read-only worker | Official sources in desktop guide; documented support only, no UI validation |
| Three new reference files | Worker B; CEO corrections | Setup/bootstrap, official tools, candidate schema and untested Blender |
| Entrypoints and mirrors | CEO | 16 `.agents/skills` stubs; canonical routing; no permission/configuration mutation |
| Fresh bounded review | Read-only worker | No critical/high findings; detached-Chat bootstrap and stale restart instruction corrected by CEO |
| `git diff --check`; recursive stub comparison | CEO and review worker | No whitespace diagnostics; 16 names/descriptions/targets aligned; only two cosmetic stub differences |
| `opencode --version`; `opencode debug skill` | CEO | `1.18.34`; all 16 expected Arzov skills plus provider built-in; existing OpenCode discovery preserved |
| `claude --version`; `claude agents --json` | CEO | Claude Code `2.1.296`; agent listing `[]`, not a worker-availability pass; `claude agents` first refused non-TTY output |
| `command -v codex`; client UI sessions | CEO | Codex executable absent from PATH; desktop startup, instruction loading, native desktop discovery and integrations not tested |

- Declarative additions/amendments authorized by requesting user: new client adapters and setup, official-tool routing, candidate documentation, direct-CEO fallback, affected-client reload, durable continuity clarification. No compression-only rewrite or full conservation pass claimed.
- Preserved-rule mapping: CEO capability triggers unchanged plus two routes; worker exclusivity retained with availability fallback; shared-artifact continuity retained with explicit permissions/discovery limits; lifecycle and terminal-comment gates retained; S6 extends existing mirror rule; Technology adds one candidate reference; standards add owner pointers without replacing authentication/safety rules.

| Amended canonical file | Before lines/words | After lines/words | Delta |
|---|---|---|---|
| `org-ceo-playbook/SKILL.md` | 66 / 603 | 69 / 654 | +3 / +51 |
| `technology/references/delivery-playbook.md` | 377 / 3509 | 377 / 3495 | 0 / -14 |
| `core/references/delegation-contract.md` | 66 / 753 | 66 / 761 | 0 / +8 |
| `structure-lint/SKILL.md` | 61 / 570 | 61 / 571 | 0 / +1 |
| `technology/SKILL.md` | 23 / 185 | 24 / 195 | +1 / +10 |
| `core/references/standards.md` | 112 / 1383 | 113 / 1401 | +1 / +18 |

- Counts: native `wc -lw` against base and current files; relative paths in table are under `.ai/skills/`. Approved scope additions explain growth, not a strict-shrink pass.
- `V1` static evidence only; `V2 unverified`; `V3 unverified`. No executable installer/test suite applies; desktop and provider integration evidence remains missing.
- Provider connections, local application installation, GCP/Drive operations, publication, deployment, spend, outreach: `NOT PERFORMED`.
- PR: `https://github.com/Arzov/arz-org/pull/256`; central Issue remains open. Human acceptance/merge/closure pending; no terminal lifecycle transition authorized.
