# ORG-280 · Chat Worktree Explorer

## Objective

Read the files of the person's server-side worktrees without leaving Chat, and keep worktree and environment management in the same place.

## Scope

- One inspector column on the Chats screen with two panels: `Files` and `Local Connect`.
- `Files` lists every file of an owned worktree, including Git-ignored ones such as `.env`, with per-file Git state.
- Opening a file replaces the conversation with a read-only viewer and `Back to chat`.
- Stop environment, Remove environment and Remove worktree move from the Workspaces page into the Files panel.
- The Workspaces navigation route and page are removed.

## Contract

| Concern | Decision |
|---|---|
| Ownership | Only the person who owns the worktree may list or read it; everyone else receives `404`, including admins. |
| Listing | `GET /api/worktrees/:id/tree?path=` returns directories first, then names; `.git` is never listed; at most 2,000 entries per folder. |
| Reading | `GET /api/worktrees/:id/file?path=` returns UTF-8 text; symlinks, binaries, folders and files above 512 KiB are refused with `409`. |
| Safety | Paths are resolved inside the worktree; `..`, absolute escapes and any `.git` segment are refused. |
| Sensitivity | `.env*`, private keys, certificates and package-manager credential files are flagged, never hidden. |
| Local only? | No. The explorer reads the worktree on the server (`/workspaces`); the person's computer is not contacted. |
| Management | Removal still requires confirmation and `force=true` only when uncommitted work or unpushed commits would be lost. |

## Evidence

| Check | Observed receipt |
|---|---|
| Executable tests | `tests/acceptance/worktrees-api.test.ts` (owner listing/reading, traversal, `.git`, symlink, binary, size, non-owner) and `tests/acceptance/worktree-explorer.test.tsx` (tree, ignored/sensitive files, viewer, management confirmations). |
| Runner test | `tests/acceptance/worktrees.test.ts` covers Git porcelain state mapping, own-folder restriction and a failing Git. |
| Full suite | 127 files, 830 tests passed. |
| Static | `pnpm typecheck`, `pnpm build`, `git diff --check` passed. |
| Coverage | Global 94.51% statements / 90.79% branches / 94.97% functions: below the configured 95% threshold, reported as failing. |
| Deployment | `arzov-org-app:chat-files-20261102` and `arzov-org-api:chat-files-20261102` on `127.0.0.1:3000`; health `{"status":"ok"}`; served bundle contains the explorer. |

## Residual Risk

- Browser rendering and real file browsing by the agent: `NOT PERFORMED`; `V3 unverified`.
- The editor is read-only in this iteration; writing and syncing files remain out of scope.
