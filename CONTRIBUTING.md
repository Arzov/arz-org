# Contributing to Zorg

Thanks for your interest in Zorg. Bug reports, ideas and pull requests are welcome.

## Before you start

- **Bugs and ideas:** open an issue with the matching template. Search existing issues first.
- **Security problems:** do not open a public issue; follow [SECURITY.md](SECURITY.md).
- **Larger changes:** open an issue describing the problem and the approach before writing code, so we can agree on the direction.

## Development setup

Requirements: Node 24.11–24.x and pnpm 10.14.0. The automated suite runs PostgreSQL in-process (PGlite), so no database, Docker or provider account is needed to run the tests.

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test:coverage
```

To run the full application (API, web, workspace and PostgreSQL), follow [Run Locally with Docker](README.md#run-locally-with-docker) and [local installation](docs/installation/local.md).

Layout: `apps/api` (Fastify API and agent runtimes), `apps/web` (React UI), `apps/local-runner` (runner for a person's own computer), `packages/*` (domain, persistence, configuration, definitions, runner, workspace), `tests/acceptance`, `docs/`.

## Rules for changes

- **Test first.** Write or adjust the behavior test in `tests/acceptance/` before the implementation. Coverage must stay at or above 95% on statements, branches, functions and lines.
- **Platform-agnostic.** Zorg knows no particular company, repository or technology stack. No code, prompt or doc may depend on a specific organization; organizations bring their own definitions. `tests/fixtures/definitions` is synthetic test data only.
- **No secrets.** Never commit credentials, tokens, `.env` files or real personal data. Use obviously fake values in tests (`example.com`, `synthetic-…`).
- **Keep it focused.** One logical change per pull request; match the surrounding code style.

## Pull requests

1. Fork the repository and create a branch from `dev` (for example `feat/short-description` or `fix/short-description`).
2. Use [Conventional Commits](https://www.conventionalcommits.org/) for commit messages (`feat: …`, `fix: …`, `docs: …`).
3. Run `pnpm typecheck` and `pnpm test:coverage` and make sure both pass.
4. Open the pull request against `dev` and fill in the template. `main` receives releases only.

Maintainers review pull requests as time allows. By contributing you agree that your contribution is licensed under the [Apache License 2.0](LICENSE).

## Code of conduct

This project follows the [Code of Conduct](CODE_OF_CONDUCT.md).
