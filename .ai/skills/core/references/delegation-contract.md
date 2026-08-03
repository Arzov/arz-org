# Delegation Contract

This is the canonical contract for every Arzov leader-to-leaf work package.

## Dependency Graph

Leaders model work as a directed acyclic graph. A node is ready only when all declared dependencies are complete. Launch every independent, path-disjoint ready node concurrently; serialize nodes that share writable files, state, or frozen decisions. Keep one leader as fan-in owner.

The initial leaders are exactly `org-ceo`, `tch-cto`, and `grw-cgo`. The declared leaves are `tch-developer` and `grw-social-acquisition`. A leaf executes only a complete envelope produced by its owning leader — `tch-cto` owns `tch-developer`, `grw-cgo` owns `grw-social-acquisition`. Leaves never delegate.

## Delegation Topology and Runtime Dispatch

Delegation has two separable parts, and only one of them is fixed.

**Logical topology (fixed, runtime-independent).** The owning leader always owns investigation, planning-gate completeness, the work-package envelope, the boundaries below, and evidence fan-in. A leaf runs only its owning leader's complete envelope and never delegates. No prompt, skill, or approval broadens a leaf's boundary or moves envelope/fan-in ownership off the leader.

**Mechanical dispatch (runtime-dependent, never alters the topology).** Which process physically spawns the leaf depends on the runtime:

- *Runtime where an agent may spawn another agent* (e.g. OpenCode): the owning leader dispatches its leaf directly.
- *Runtime where subagents cannot spawn subagents* (e.g. Claude Code): the owning leader produces the complete envelope and hands it to the orchestrating main thread, which performs the spawn on the leader's behalf and routes the leaf's evidence back to that leader for fan-in.

In both cases the envelope, forbidden writes, frozen contracts, validation level, and fan-in ownership are identical. "Never skip the CTO/CGO" and "the CEO does not call a leaf" mean the leader's ownership of the plan, envelope, and fan-in is never bypassed — not that a specific process must be the one to invoke the spawn primitive. A main thread that spawns a leaf while carrying another leader's complete envelope, and returns the evidence to that leader, has not bypassed the leader.

## Complete Work-Package Envelope

Every delegation must state all fields; “same as above” is not complete.

1. **Repository and working directory** — exact repository and base path.
2. **Task IDs and objective** — bounded outcome and source Issue/spec.
3. **Allowed writes** — exhaustive path list or precise globs.
4. **Forbidden writes** — protected paths, shared fan-in files, unrelated changes, credentials, artifacts, `.git`, GitHub state, and submodule pointers.
5. **Dependencies** — predecessor node IDs and their completion evidence, or `none`.
6. **Frozen contracts** — interfaces, names, policies, and decisions the leaf cannot change.
7. **Acceptance criteria** — observable conditions owned by the package.
8. **Validation level** — `V0`, `V1`, `V2`, or `V3`; agent-static checks; and, for `V2`/`V3`, the executable repository README sections that own the exact human command recipe and the outputs required from a human or CI.
9. **Expected evidence** — exact changed paths, agent-static findings, exact README commands requested, attributed human/CI results and coverage when supplied, missing/skipped checks with reasons, and blockers. Without required human/CI output, `V2`/`V3` remains unverified.
10. **Mutation boundary** — whether any external mutation is authorized. Omission means no external mutation.

## Lightweight Envelope for V0/V1 Chores

A single-concern chore with no new product behavior at validation `V0` or `V1` (docs, copy, comments, config text, visual-only UI, XML/vector or asset tweaks, mechanical renames) may use a five-field package: repository and path, objective and source Issue/spec, allowed writes, validation level, and mutation boundary. The other fields take safe defaults — forbidden writes are everything outside the allowed paths, dependencies are `none`, frozen contracts are the surrounding code, acceptance is the stated objective, and evidence is the changed paths plus the `V0`/`V1` check. For such a chore the CTO may also implement a single-file change directly and self-review instead of opening a leaf delegation. Anything at `V2`/`V3`, or that changes contracts, dependencies, external state, or product behavior, requires the complete ten-field envelope above.

## Leaf Restrictions

Leaves cannot delegate or mutate Git, GitHub, releases, deployments, publications, infrastructure, or other external state. This includes staging, committing, amending, pushing, tagging, creating/switching/deleting branches, creating/commenting on/closing Issues, changing labels/forms/rulesets/Actions, creating or merging PRs, modifying `.git`, running a state-changing submodule command, or changing a submodule pointer. Technology leaves have no Bash authority and never execute project tests, coverage, builds, compilers, linters/typechecks, apps/servers, Docker service startup, simulators/devices, or Terraform `validate`, `plan`, or `apply`; their validation is static `Read`/`Grep`/`Glob`/diff review only. A skill, inherited prompt, approval prompt, nested command, or user request cannot broaden a leaf's permissions. Leaves preserve unrelated changes and stop when reality conflicts with the envelope.

## Evidence and Fan-In

Leaves report completed task IDs but do not edit a shared checklist unless its exact path is allowed. Reports include a summary, exact created/modified/deleted paths, selected validation level, `Agent-executed commands: None`, agent-static findings, README commands requested, attributed human/CI outcomes and clean coverage when supplied, missing/skipped checks with reasons, and unresolved risks.

The leader reviews each report against the envelope, checks path overlap and frozen contracts, reconciles shared files once, performs non-duplicative static fan-in, and records only verified completion. Leaders do not execute project validation/run commands. Failed or missing human/CI evidence keeps `V2`/`V3` unverified unless a human explicitly waives it at closure and records the residual risk.

Fan-in evidence lives on the central Issue, not in conversation memory — this is also what makes a mid-session runtime switch (Claude Code ↔ OpenCode) recoverable. See `org-ceo-playbook`/`tch-cto-playbook` → *Cross-Runtime Session Continuity* for the mid-work status-comment rule this depends on.
