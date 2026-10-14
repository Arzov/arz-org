# Arzov Skills

Skills are instruction entrypoints with valid `SKILL.md` frontmatter. `.ai/` owns canonical content; client adapters provide discovery, not additional authority. New active skills require the agreement described below; no generation pipeline or automatic promotion.

## Active Discovery Boundaries

| Class | Location | Discovery |
|---|---|---|
| Canonical company skills | `.ai/skills/{name}/SKILL.md` | Source of truth; runtime stubs link here |
| OpenCode stubs | `.opencode/skills/{name}/SKILL.md` | Project discovery |
| Claude Code stubs | `.claude/skills/{name}/SKILL.md` | Claude Code discovery, including Desktop Code Local |
| Codex stubs | `.agents/skills/{name}/SKILL.md` | Codex local-project discovery |
| Approved project skills | `projects/{project}/.opencode/skills/{scope-code}-{capability}/SKILL.md` | Registered explicitly in root `opencode.json`; Claude root stub links to project canonical content |

Root runtime discovery does not privilege ORG, ARZ, STG, or any other project-skill path. When an approved project skill exists, register its exact `projects/{project}/.opencode/skills/{scope-code}-{capability}/` folder in root `opencode.json` — this path deliberately keeps the `.opencode/` name (unlike project `specs/`/`knowledge/`, which moved to `.ai/`) because OpenCode's own skill auto-discovery only recognizes the literal `.opencode/skills/`/`.claude/skills/`/`.agents/skills/` directory names, at any nesting level, not a custom name. Runtime discovery must never recursively scan a parent project skill root, project root, submodule, completed company specs under `.ai/specs/org-*`, or ordinary `projects/{project}/.ai/specs/` directory. Specification placement and skill discovery are independent. Project skill folders and frontmatter names use exactly one scope-code prefix, such as `arz-{capability}` or `stg-{capability}`, never a company or department prefix.

An active entrypoint is named exactly `SKILL.md` and has valid YAML frontmatter whose lowercase hyphenated `name` matches its folder and whose `description` states what the skill does and when it triggers. A project skill applies only to genuine project context. User-directed governance changes follow `.ai/skills/core/references/standards.md`; no project skill silently overrides company policy.

- Mirror each approved company/project skill in `.claude/skills/` and `.agents/skills/`; keep name, description, and canonical target aligned. OpenCode project folders remain explicitly registered as above.
- Cowork uses explicit local-file bootstrap, not assumed discovery of these folders; ordinary Chat does not imply repository access. Setup: [desktop workspaces](.ai/skills/core/references/desktop-workspaces.md).

## Global Skills

| Skill | Purpose / trigger |
|---|---|
| `core` | Shared mission, terminology, leadership, language, and delegation references. |
| `sdd` | Intent → Delivery Plan → Evidence → Work Packages for durable outcomes. |
| `work-management` | Canonical request, planning, scheduling, review, closure, cancellation, and reopen workflow for code and non-code work. |
| `org-ceo-playbook` | Sole-agent accountability, strategy, planning, worker orchestration, fan-in, and human routing. |
| `technology` | Architecture, GitFlow, infrastructure, backend, frontend, data, implementation, and technical review. |
| `engineering-quality` | CEO-authored tests first, mocked external boundaries, executable validation, coverage, duplication, dead code, and truthful V2/V3 reporting. |
| `growth` | Audiences, positioning, channels, experiments, funnels, metrics, and approval gates. |
| `social-acquisition` | Social listening, potential-user segments, competitive/channel scans, funnels, UTMs, authorized publication/campaign/outreach execution, and evidence. |
| `content-planning` | Marketing context document, content pillars, editorial calendars, draft packets, hooks, post/carousel templates, platform limits, repurposing, and short-form video scripts. |
| `commit` | Conventional Commit drafting and execution authorized by user request or implementation envelope. |
| `github-operations` | GitHub CLI conventions for authorized agents; GitHub is the permission authority and the CEO owns receipts. |
| `repository-provisioning` | New repository initialization with standard `dev`/`prd` environments and deployment branch policies. |
| `project-context` | Read project context during kickoff; ask missing-context questions only after routes exist. |
| `structure-lint` | Workspace layout audit: specification naming, skill placement, runtime mirrors, documentation location, and reference integrity. |

`work-management` triggers when a request plans, creates, schedules/retargets, reviews, blocks/resumes, closes, cancels, or reopens operational work. Its canonical reference is [`.ai/skills/work-management/references/work-management.md`](.ai/skills/work-management/references/work-management.md); role and project skills link to it rather than copying the full workflow.

- Resolve its tracking-mode decision before kickoff: concrete starts tracked by default; conversation and explicit user opt-out create no Issue/Project/numbered route. App changes never reset the user's choice.
- Corporate Drive naming, environment separation, explicit installation and manual secret guidance: [Google Drive](.ai/skills/core/references/google-drive.md); no new active skill or permission grant implied.

The commit skill defines commit preflight. `github-operations` supplies GitHub CLI conventions: the CEO or a bounded worker may execute exact authorized operations; GitHub enforces actual permissions and the CEO owns receipts.

## Agent Mapping

- `org-ceo` loads `org-ceo-playbook` at startup and capability/project skills on their triggers.
- `org-worker` loads only the skills required by its complete package envelope and never delegates.

Agents load skills on demand; an agent prompt stays thin. `work-management` loads only on its trigger. Project skills specialize project context; tools remain governed by the approved envelope and runtime/provider. Agents execute applicable validation/run commands when required.

## Sensing and Adding Skills

Agents watch for reusable patterns instead of running a generator:

- Useful external tools, plugins, or skills need not recur before documentation: record candidates in the relevant internal skill reference during authorized work; otherwise propose them conversationally. Schema and initial Blender candidate: [tool candidates](.ai/skills/technology/references/tool-candidates.md).
- Candidate documentation authorizes no installation, connection, new active skill, or adoption; official tools: [GitHub, GCP, Google Drive](.ai/skills/core/references/official-tools.md).

1. **Sense.** When the same non-trivial instruction or procedure recurs across several independent tasks, a leader proposes capturing it — naming the pattern, its triggers and non-triggers, and whether it is company-wide (global skill) or project-specific (`{scope-code}-{capability}` project skill).
2. **Route it to the right home first.** If the repetition is really policy, a playbook rule, or reference material, update that durable destination instead of creating a skill. A skill is for genuine contextual know-how that triggers on demand.
3. **Write it.** Once a human agrees, author the `SKILL.md` directly at the correct location with matching name/frontmatter. For a project skill, register its exact folder in root `opencode.json`.
4. **Review as normal work.** Warn about behavior/security/permission effects; a clear user-directed governance change proceeds under `.ai/skills/core/references/standards.md`. Nothing is auto-generated or auto-promoted.

## Discovery Validation

After active skill, frontmatter, or path changes → restart/reload affected clients. Run available native discovery and compare global/project names, frontmatter, and canonical targets; `opencode debug skill` is OpenCode's optional command. Desktop checks: [setup verification](.ai/skills/core/references/desktop-workspaces.md#verification-and-troubleshooting). Discovery proves loading only, not approval; report missing runtime evidence.
