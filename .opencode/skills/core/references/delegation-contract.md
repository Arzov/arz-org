# Delegation Contract

This is the canonical contract for every Arzov leader-to-leaf work package.

## Dependency Graph

Leaders model work as a directed acyclic graph. A node is ready only when all declared dependencies are complete. Launch every independent, path-disjoint ready node concurrently; serialize nodes that share writable files, state, or frozen decisions. Keep one leader as fan-in owner.

The initial leaders are exactly `org-ceo`, `tch-cto`, and `grw-cgo`. The declared leaves are `tch-developer` and `grw-social-acquisition`. Leaders may delegate only to their declared direct reports. Leaves never delegate.

## Complete Work-Package Envelope

Every delegation must state all fields; “same as above” is not complete.

1. **Repository and working directory** — exact repository and base path.
2. **Task IDs and objective** — bounded outcome and source Issue/spec.
3. **Allowed writes** — exhaustive path list or precise globs.
4. **Forbidden writes** — protected paths, shared fan-in files, unrelated changes, credentials, artifacts, `.git`, GitHub state, and submodule pointers.
5. **Dependencies** — predecessor node IDs and their completion evidence, or `none`.
6. **Frozen contracts** — interfaces, names, policies, and decisions the leaf cannot change.
7. **Acceptance criteria** — observable conditions owned by the package.
8. **Validation level** — `V0`, `V1`, `V2`, or `V3`, including required commands or checks.
9. **Expected evidence** — exact changed paths, command results, coverage when applicable, targeted searches, skipped checks with reasons, and blockers.
10. **Mutation boundary** — whether any external mutation is authorized. Omission means no external mutation.

## Leaf Restrictions

Leaves cannot delegate or mutate Git, GitHub, releases, deployments, publications, infrastructure, or other external state. This includes staging, committing, amending, pushing, tagging, creating/switching/deleting branches, creating/commenting on/closing Issues, changing labels/forms/rulesets/Actions, creating or merging PRs, modifying `.git`, running a state-changing submodule command, or changing a submodule pointer. A skill, inherited prompt, approval prompt, nested command, or user request cannot broaden a leaf's permissions. Leaves preserve unrelated changes and stop when reality conflicts with the envelope.

## Evidence and Fan-In

Leaves report completed task IDs but do not edit a shared checklist unless its exact path is allowed. Reports include a summary, exact created/modified/deleted paths, selected validation level, commands and outcomes, clean coverage evidence when required, skipped checks with reasons, and unresolved risks.

The leader reviews each report against the envelope, checks path overlap and frozen contracts, reconciles shared files once, runs non-duplicative fan-in validation, and records only verified completion. Failed or missing evidence keeps the node open.
