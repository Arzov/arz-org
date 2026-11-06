# Zorg

Self-hosted server app (Fastify API, React web, SQLite). Organization definitions (agents, skills, projects, repositories) live in its database, never in this repository.

- Layout: `apps/api`, `apps/web`, `packages/*`, `tests/acceptance`, `docs/`.
- Checks: `pnpm typecheck`, `pnpm test:coverage` (95% threshold on every metric). Write the behavior test first.
- Test definitions live in `tests/fixtures/definitions`; organizations load their own definitions through the operator import command (`apps/api/src/import-cli.ts`). They are test data only: the conventions they describe (branches, workflows, policies) are not rules for this repository. Zorg is platform-agnostic: no code, prompt or doc may depend on a specific organization, repository or technology stack.
- Keys: organization and project keys are three uppercase letters; `ORG` is reserved for app and organization changes.
- Never print or commit secrets.
