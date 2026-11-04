# ORG-280 · Local Work Folder and Docker Stack

## Objective

- Let the person choose where the local runner clones repositories and creates worktrees.
- Prefer running project commands in Docker so language toolchains do not accumulate on the host.

## Contract

| Concern | Decision |
|---|---|
| Default folder | `~/Zorg`, created with private permissions. |
| Override | `--root <folder>`; the runner validates, saves it in `~/.arzov-runner/config.json` and reports it as `worktreesRoot`. |
| UI | Local Connect shows the work folder and accepts an editable path that is appended safely to the launcher command. The runner, never the server, validates the chosen folder. |
| Layout | `<root>/<owner>__<repo>/<branch>/source`; each branch remains an isolated checkout. |
| Docker | Docker is preferred for approved build/test commands (`target: "container"`). Images are pinned per detected stack (Node, Python, Go, Rust, Maven/Gradle, Ubuntu fallback). |
| Isolation | Worktree bind-mounted at `/workspace`; named cache/node_modules volumes; UID/GID mapping; CPU, memory, PID limits; no host network, capabilities dropped, no-new-privileges. |
| Fallback | If Docker is missing or the daemon is unavailable, the runner reports `docker.usable: false` and executes the approved host-target action on the host with a visible notice. |
| Services | Long-running previews remain host-executed in this iteration; the card states that container services are not enabled yet. |
| Devices | `target: "device"` accepts flutter/adb/emulator commands; `mode: "device"` keeps a long-running app session without a loopback port. Host toolchains and an emulator AVD remain prerequisites. |
| Root precedence | `ARZ_WORKTREES_DIR` (tests/automation) → saved config → default. |
| Safety | The server never selects or opens a local path. The runner validates absolute, writable, non-root, non-home folders. Docker images are fixed and commands are approved argv, never shell strings. |
| IDE access | The root is user-readable (0750); elevated runs chown the root and checkout recursively to the invoking account so the person can inspect code in their own IDE. |
| Progress | Local job UI reuses the agent collapsible work block at the end of the chat. Its summary derives from server job state: spinner + “Working Local”, “Waiting for your approval”, or “Worked for …” from createdAt/updatedAt. The connection panel only connects, chooses the folder, shows the launcher and approves pairing. Approval states stay expanded. |

## Phase 1 Base

- Canonical skill: `.ai/skills/local-runner/SKILL.md` (runtime stubs in `.opencode`, `.claude`, `.agents`). Technology-agnostic detection, Docker-first, repository-named resources, explicit host consent, emulator/simulator-only Phase 1.
- Docker containers/cache volumes use `arzov-<owner>-<repo>-<hash>`; labels identify repository, stack and worktree.
- No silent host fallback for a Docker-target action: the runner returns the blocker; the agent must propose host separately.
- Deployed API `local-runner-phase1-20261103`; pending capability probe endpoint, provider registry, multi-image plans, device provider UI and real emulator smoke.

## Phase 2 — Stack Registry

- Technology registry (Node, Python, Go, Rust, Maven, Gradle, .NET, Flutter host-only) replaces hardcoded image choice. Detection uses manifests/paths only.
- Agent inspection reports detected technologies, all suggested images, host-only technologies and declared devcontainer/compose files. The container image is chosen from the nearest manifest at or above the command cwd, supporting monorepos.
- Declared devcontainer/compose execution, on-demand capability probing and generic device providers remain pending.
- Deployed API `local-runner-phase2-20261103`; typecheck/build/diff passed; no tests. Real Docker/multi-image execution not performed.

## Phase 3 — Device Providers

- Provider/tool registry in `packages/domain/src/local-devices.ts` (Android: adb/emulator/flutter; iOS simulator on macOS: xcrun/flutter). Device-target policy validates registry membership and platform, not a Flutter allowlist.
- On-demand discovery in `apps/local-runner/src/devices.ts` reports running Android emulators, configured AVDs and available macOS simulators; physical devices are filtered out. Inspection notes include provider/name/state; pairing capabilities expose provider availability.
- `target: "device"` + `mode: "device"` remains generic and host-executed. First deploy exposed an unescaped apostrophe in the prompt; fixed and redeployed healthy.
- Deployed API `local-runner-phase3-20261103`; pending tool capability endpoint, devcontainer/compose execution, UI diagnostics, multi-image execution and physical devices. No tests run.

## Phase 4 — Diagnostics

- Local Connect surfaces platform/arch, Git, GitHub CLI, Docker readiness, work folder and device providers. Working Local surfaces stack diagnostics from inspection: technologies, images, host-only items, declared devcontainer/compose, tool probes and emulator/simulator discovery.
- Technology probes run on demand only for detected technologies; missing tools are explicit and repository code is not executed.
- Deployed app/API `local-runner-phase4-20261103` healthy; no tests. Remaining: devcontainer/compose execution, multi-image execution and physical devices.

## Flutter Container and Worked Local

- Flutter is container-capable for dependency/build/test/web commands via `ghcr.io/cirruslabs/flutter:stable` and a `PUB_CACHE` volume. Emulator/device commands remain host-only; `flutter run -d chrome` needs a host browser. Host fallback remains separately approved.
- Local work summary says `Working Local`/`Worked Local` to distinguish it from the agent's Working/Worked.
- Deployed app/API `local-flutter-docker-20261103`; no tests. Real image pull/execution not performed.

## Evidence

- `pnpm typecheck` and `pnpm build` passed; deployed app/API `local-workspace-20261103` healthy on `localhost:3000`, health OK, unauthorized local-review 401, 0 active runs, five artifacts preserved. Runner bundle contains `--root`/`Zorg`; UI contains Work folder/Docker readiness. Private DB backup verified with `pg_restore --list`.
- Final app/API `android-device-target-20261103` healthy on 3000; health OK. Device target allows flutter/adb/emulator discovery and device-mode app sessions; host Flutter/Android SDK/AVD prerequisites remain. No test suite or coverage ran, per speed request. Real Docker pulls, emulator launch/app install, native folder dialog/browser interaction NOT PERFORMED. Container services/previews remain host-based. API restart requires re-pairing and relaunching the runner. No commit.

## Local Runner Skill UX Contract

- Docker-first with a Docker vs host matrix: runtimes, dependencies, builds, tests, services and bundlers in containers; GUI browsers, emulators/simulators, physical devices, Xcode and hardware on the host.
- If Docker is missing or its daemon is down, the agent proposes installing/starting Docker on the host with exact source/version and approval before falling back to host execution.
- Multi-provider plans and bridges are allowed: for React Native Android, build/Metro in Docker, emulator on host, APK via adb and Metro via 10.0.2.2 or adb reverse.
- The agent owns setup, commands, ports, caches, troubleshooting and cleanup. The person only needs to validate visually, review or test, plus approve install/privileged/irreversible actions.
- Canonical skill: `.ai/skills/local-runner/SKILL.md`; reload clients after changes.
