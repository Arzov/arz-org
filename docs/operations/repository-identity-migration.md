# Repository Identity Migration — Human Runbook

Status: prepared locally · External repository state: pre-rename · Last updated: 2026-07-19

This runbook prepares the one-time rename to `Arzov/arz-org`. The target is the sole repository-naming exception: despite its `arz-` prefix, it owns company/ORG governance and central Issues and never means `Scope=ARZ`. `ORG` remains company scope, `projects/arzov` remains the ordinary ARZ project, and the local folder may remain `arz-workspace`.

> **Human-only external operation:** Agents must not execute the rename, alter a Git remote, broaden the GitHub CLI allowlist, or infer authorization from this document. External GitHub state remains at `Arzov/arz-workspace` until an authorized human supplies post-command evidence. While local contracts and external identity differ, pause central-Issue mutations, Project item additions/updates, label sync, and release-policy workflows that resolve the central repository.

## Preconditions and Pause

1. Announce a short change window and pause central Issue/Project mutations and workflows that read this governance repository.
2. Confirm no repository named `Arzov/arz-org` is visible to the authorized organization operator. The 2026-07-19 read-only preparation check returned “Could not resolve to a Repository,” which is availability evidence only, not a reservation.
3. Record the current repository URL, default branch, visibility, Issue count, Project #6 item sources, rulesets, Actions callers, secrets/access configuration, and local `origin` URL without exposing credentials.
4. Confirm the working tree and submodule pointers are preserved. Do not rename the local folder.
5. Stop on a name collision, insufficient administrator authority, active critical workflow, unexpected remote, or incomplete rollback evidence.

## Execute the External Rename

An authorized human runs exactly:

```sh
gh repo rename -R Arzov/arz-workspace arz-org
```

Do not chain this command with another command. If it fails or returns an unexpected owner/name, stop and retain the receipt. The agent `github-operations` surface intentionally forbids repository rename and cannot execute this step.

## Verify Before Changing the Local Remote

The human verifies all of the following before touching `origin`:

- the canonical repository resolves as `Arzov/arz-org`, remains private, retains its expected default branch, Issues, settings, and access;
- existing Issue numbers and URLs resolve under the new identity, and `Arzov Work` Project #6 items point only to Issues from `Arzov/arz-org`;
- root Actions and every reusable-workflow checkout/reference resolve the new repository identity at the approved revision;
- repository links, Issue/PR references, labels, rulesets, webhooks/apps, tokens, and protected settings remain intact or have an explicitly approved repair plan;
- the old GitHub URL redirects only as migration compatibility and is not treated as the active contract; and
- no central lifecycle, Target Date, close/reopen, release, deployment, or publication action occurred as a side effect.

If any required postcondition fails, keep automation and central mutations paused and use the rollback section or a separately approved repair plan.

## Update This Worktree Remote

Only after the GitHub rename receipt passes, an authorized human runs exactly in this worktree:

```sh
git remote set-url origin https://github.com/Arzov/arz-org.git
```

Then verify the fetch and push URLs are exactly the new URL and perform a read-only remote reachability check. Do not change submodule remotes or pointers unless separately reviewed and authorized.

## Resume Checklist

- [ ] Human evidence identifies `Arzov/arz-org` as the renamed repository with expected visibility and default branch.
- [ ] Existing Issues and Project #6 item sources resolve under the new identity.
- [ ] Reusable-workflow and Actions references resolve the target repository and approved revision.
- [ ] Local `origin` fetch/push URLs use `https://github.com/Arzov/arz-org.git`.
- [ ] The local folder remains intentionally named `arz-workspace`, or any separate local-folder change is explicitly approved.
- [ ] Central Issue, Project, label-sync, and release-policy operations are resumed only after all checks pass.
- [ ] The receipt states that no unrelated GitHub, Git history, submodule, release, or deployment mutation occurred.

## Rollback

Rollback is a human decision. Keep all affected automation and central mutations paused, record the failed postcondition, and ensure no new repository has claimed the old name. If rollback is approved, the authorized human reverses the GitHub rename with:

```sh
gh repo rename -R Arzov/arz-org arz-workspace
```

If this worktree's `origin` was already changed, restore it with:

```sh
git remote set-url origin https://github.com/Arzov/arz-workspace.git
```

Verify the restored repository identity, Issue/Project sources, workflow resolution, and remote URL. Local target contracts still describe the future `Arzov/arz-org` identity, so do not resume central automation against the rolled-back identity; either reattempt the approved migration later or authorize a separate local contract rollback.
