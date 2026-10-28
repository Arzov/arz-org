# Runtime Identity and Commit Attribution

> **Superseded (2026-10-28).** The commit attribution builder (`<name> via Arzov Org`, a corporate service email) was never wired in and has been removed: commits use each person's own Git identity from their GitHub account, and email policies belong to each organization's skills. Kept as a historical record.

These pure domain contracts prepare provenance data only. Runtime execution, chat, account authentication, Git execution, and provider integration are absent from this implementation.

## Runtime Selection

Owner: `packages/domain/src/runtime-selection.ts` · `inheritRuntimeSelection`.

| Input / output | Contract |
|---|---|
| Harness | Exactly `codex`, `claude`, or `opencode`; selected harness must appear in the caller's supported list |
| Model, account reference, conversation ID | Nonblank strings; maximum 512 UTF-16 code units each; reject Unicode control/format characters and line/paragraph separators |
| Inheritance | New frozen object containing only `harness`, `model`, `accountRef`, `conversationId`, and `origin: 'inherited'`; input unchanged |
| Failure | Throw without harness, model, or account substitution; no fallback |
| Identity boundary | Account reference is opaque provenance, not a credential, authentication result, or proof of model availability |

## Commit Attribution

Owner: `packages/domain/src/commit-attribution.ts` · `buildCommitAttribution`.

| Input / output | Contract |
|---|---|
| Human actor | Stable actor ID and visible display name; no invented personal email |
| Names | Nonblank; maximum 200 UTF-16 code units each before the author suffix; reject `<`, `>`, Unicode control/format characters, and line/paragraph separators |
| Actor ID, task reference, agent key, run reference | Maximum 128 ASCII characters; grammar `[A-Za-z0-9][A-Za-z0-9._-]*`; no whitespace or trailer injection |
| Service identity | `verified === true` from trusted configuration; dot-atom email with exact case-insensitive `arzov.com` domain, local part maximum 64 characters, total maximum 254 characters |
| Verification boundary | Checks the supplied configuration assertion and email syntax; does not independently verify mailbox ownership, credential identity, or actor authorization |
| Environment data | Exactly four keys below; no caller-controlled arbitrary environment bag, process mutation, global Git configuration, or shell command |
| Trailer data | Exactly four ordered trailers below; no command execution or commit creation |

```text
GIT_AUTHOR_NAME: <displayName> via Arzov Org
GIT_AUTHOR_EMAIL: <service.email>
GIT_COMMITTER_NAME: <service.name>
GIT_COMMITTER_EMAIL: <service.email>
Arzov-Actor: <actor.id>
Arzov-Task: <taskRef>
Arzov-Agent: <agentKey>
Arzov-Run: <runRef>
```

The service/platform credential identity remains separate from the human actor and their authorization. Centralized attribution grants no merge, production, deployment, or provider rights; callers must enforce authorization separately. Returned environment values are data, never shell-interpolated commands.
