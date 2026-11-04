# Uniform Repository Worktrees

`arz-org` uses the same repository-owned worktree strategy as `stg-api`, `stg-app`, and `stg-infra`. Do not introduce a configuration-repository exception or migrate paths during a feature.

```text
{primary-checkout}/
└── .ai/
    └── .worktrees/                  # Ignored by the owning repository
        └── {reference}-{slug}/      # Registered Git worktree
```

| Concern | Rule |
|---|---|
| Location | Resolve from the owning primary checkout, never the current task worktree; no nested worktree roots |
| Reference | Actual approved Task/reference in path-safe kebab-case; no required GitHub Issue number |
| Changed repository | Its own worktree, temporary feature branch and authorized PR route |
| Read-only configuration | Read verified `arz-org` checkout; no central route or PR solely for coordination |
| Multiple repositories | Independent routes in each repository actually edited; no submodules or central/child worktree bundle |
| Existing user-selected route | Reuse it; no new worktree or branch unless specifically authorized |
| Normal shutdown | Never delete worktrees as filesystem cleanup; preserve active work and registration |
| Terminal cleanup | Verify owner/path/branch/HEAD, tracked/untracked/ignored data and artifact disposition; human gate, native non-forced Git removal |

## Visual Cleanup

1. Inspect Git status, branch and `git worktree list --porcelain`.
2. Inventory exact empty residual directories from superseded layouts; distinguish active source, dependencies, build output, runtime data and registered worktrees.
3. Remove only verified-empty obsolete shells with exact nonrecursive `rmdir`; no recursive deletion, `.git` traversal, `.ai/.worktrees` traversal, or wildcard removal.
4. Preserve nonempty content. Retiring referenced files requires a separate source migration, not visual housekeeping.
5. Recheck status and worktree registration. Empty directories are not Git-tracked, so successful housekeeping may leave no diff.

ORG-280 housekeeping removed 104 empty migration shells from prior canonical and client skill paths. Active source files, 17-skill client catalogs, project context, dependency/build/data contents, and registered worktrees were preserved. No cleanup migration to root `.worktrees/` was performed; a future cross-repository path change would require its own approved plan.
