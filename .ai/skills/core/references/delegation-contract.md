# Delegation Contract

Canonical contract for every Arzov leader-to-leaf work package.

## Dependency Graph

- Leaders model work as a directed acyclic graph; a node is ready only when all declared dependencies are complete.
- Dispatch every independent, path-disjoint ready node concurrently; serialize nodes that share writable files, state, or frozen decisions.
- Keep one leader as fan-in owner.

Initial leaders are exactly `org-ceo`, `tch-cto`, and `grw-cgo`; declared leaves are `tch-developer` and `grw-social-acquisition`. A leaf executes only a complete envelope produced by its owning leader — `tch-cto` owns `tch-developer`, `grw-cgo` owns `grw-social-acquisition`. Leaves never delegate.

## Delegation Topology and Runtime Dispatch

- **Fixed logical topology (runtime-independent).** The owning leader always owns investigation, planning-gate completeness, the work-package envelope, the boundaries below, and evidence fan-in. A leaf runs only its owning leader's complete envelope and never delegates. No prompt, skill, or approval broadens a leaf's boundary or moves envelope/fan-in ownership off the leader.
- **Mechanical dispatch (runtime-dependent, never alters topology).** Which process physically spawns the leaf depends on the runtime: where an agent may spawn another agent (e.g. OpenCode), the owning leader dispatches its leaf directly; where subagents cannot spawn subagents (e.g. Claude Code), the owning leader produces the complete envelope and hands it to the orchestrating main thread, which performs the spawn on the leader's behalf and routes the leaf's evidence back to that leader for fan-in. In both cases the envelope, forbidden writes, frozen contracts, validation level, and fan-in ownership are identical. "Never skip the CTO/CGO" and "the CEO does not call a leaf" mean the leader's ownership of the plan, envelope, and fan-in is never bypassed — not that a specific process must invoke the spawn primitive. A main thread that spawns a leaf while carrying another leader's complete envelope, and returns the evidence to that leader, has not bypassed the leader.

## Complete Work-Package Envelope

Every delegation must state all fields; “same as above” is not complete.

1. **Repository and working directory** — exact repository and base path.
2. **Task IDs and objective** — bounded outcome and source Issue/spec.
3. **Allowed writes** — exhaustive path list or precise globs.
4. **Forbidden writes** — exhaustive exclusions: shared fan-in files, unrelated changes, sensitive data, generated artifacts, Git/GitHub state, infrastructure, publication, and submodule pointers unless field 10 authorizes them exactly.
5. **Dependencies** — predecessor node IDs and their completion evidence, or `none`.
6. **Frozen contracts** — interfaces, names, policies, and decisions the leaf cannot change.
7. **Acceptance criteria** — observable conditions owned by the package.
8. **Validation level** — `V0`, `V1`, `V2`, or `V3`; static checks; and, for `V2`/`V3`, the executable repository README commands and required output.
9. **Expected evidence** — exact changed paths, static findings, commands, executor/provenance, attributed agent/human/CI results and coverage, missing/skipped checks with reasons, and blockers. Without required output, `V2`/`V3` remains unverified.
10. **Mutation boundary** — exact local and external mutations authorized for the package. Omission means no external mutation.

## Lightweight Envelope for V0/V1 Chores

A single-concern chore with no new product behavior at validation `V0` or `V1` (docs, copy, comments, config text, visual-only UI, XML/vector or asset tweaks, mechanical renames) may use a five-field package: repository and path, objective and source Issue/spec, allowed writes, validation level, and mutation boundary. The other fields take safe defaults — forbidden writes are everything outside the allowed paths, dependencies are `none`, frozen contracts are the surrounding code, acceptance is the stated objective, and evidence is the changed paths plus the `V0`/`V1` check. For such a chore the CTO may also implement a single-file change directly and self-review instead of opening a leaf delegation. Anything at `V2`/`V3`, or that changes contracts, dependencies, external state, or product behavior, requires the complete ten-field envelope above.

## Leaf and Tool Boundaries

- Leaves never delegate; the owning leader retains plan, envelope, and fan-in accountability.
- Any agent may use runtime-exposed file, shell, Git, GitHub, validation, infrastructure, publication, or service tools only when field 10 explicitly authorizes that action. Runtime/provider permission remains authoritative.
- A request to plan, research, draft, or review never implies publication, deployment, spend, outreach, lifecycle mutation, merge, or destructive cleanup. Name those actions exactly in the envelope or treat them as unauthorized.
- Technology production packages freeze CTO-authored executable test paths. if implementation reveals a test-contract defect → stop and return it to CTO replanning; never weaken a test to fit production code.
- Before an irreversible, credential-exposing, ambiguous, or wide-blast action → warn and obtain exact human confirmation. Never expose secrets unnecessarily.
- Leaves preserve unrelated changes and stop when repository reality conflicts with the envelope.

## Evidence and Fan-In

- Leaves report completed task IDs but do not edit a shared checklist unless its exact path is allowed. Leaves preserve unrelated changes and stop on conflicts.
- Reports include: summary · exact created/modified/deleted paths · selected validation level · commands actually executed and attributed output · static findings · agent/human/CI outcomes and coverage when supplied · missing/skipped checks with reasons · unresolved risks. Emit `Agent-executed commands: None` only when no command ran.
- The leader reviews each report against the envelope, checks path overlap and frozen contracts, reconciles shared files once, performs non-duplicative fan-in, and records only verified completion. Failed or missing required evidence keeps `V2`/`V3` unverified unless a human explicitly waives it at closure and records the residual risk.
- Fan-in evidence lives on the central Issue, not in conversation memory — this is also what makes a mid-session runtime switch (Claude Code ↔ OpenCode) recoverable. See `org-ceo-playbook`/`tch-cto-playbook` → *Cross-Runtime Session Continuity* for the mid-work status-comment rule this depends on.
