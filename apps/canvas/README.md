# Arzov Canvas

Canvas is a local-only, read-only view of work tracked in Issues in `Arzov/arz-workspace`. GitHub remains the source of truth; Canvas has no write operation, hosted service, telemetry, remote database, or deployment workflow.

## Local setup

Requirements: Node.js 24+, npm 11+, and a GitHub fine-grained personal access token that can read the central repository.

1. Create a fine-grained token limited to `Arzov/arz-workspace` with **Issues: Read-only** and **Pull requests: Read-only** repository permissions. Metadata read access is included by GitHub. Do not grant write permissions.
2. Copy `.env.example` to `.env` and replace only the token placeholder if the other local defaults are suitable.
3. Install and run:

   ```sh
   npm ci
   npm run dev
   ```

4. Open `http://127.0.0.1:4321`.

The credential is named `CANVAS_GITHUB_TOKEN`, is consumed only by the server adapter, and is never returned by the API or written to the snapshot. There are no `PUBLIC_*` variables.

## Sync and offline behavior

The browser performs a GET-only startup refresh and the **Refresh from GitHub** button performs another GET. Each successful read normalizes Issue metadata and atomically replaces `.canvas/snapshot.json`. Individual malformed Issues become visible metadata errors while valid Issues remain available.

If GitHub is unavailable, Canvas reads the last token-free local snapshot and visibly marks the board offline. It also marks the snapshot stale after `CANVAS_STALE_AFTER_SECONDS`. If neither GitHub nor a valid snapshot is available, the API returns a service-unavailable response and the board explains that no snapshot exists.

Delete `.canvas/` to reset local state. GitHub data always overwrites local state on the next successful refresh; local changes are never sent to GitHub.

## Validation

```sh
npm ci
npm run check
npm test
npm run coverage
npm run build
```

Coverage starts by deleting its previous report and enforces at least 95% line, function, branch, and statement coverage for executable TypeScript.

## Docker

Docker Compose injects the token only into the server process, mounts a local named cache volume, runs a non-root image with a read-only filesystem, and publishes only on host loopback. The application listens on the container network solely so Docker's loopback port mapping can reach it.

```sh
docker compose build
docker compose up --detach
docker compose down
```

Open `http://127.0.0.1:4321`. The image and Compose file do not publish, deploy, host, configure a domain, or provision external infrastructure.

## Security boundaries

- Only GraphQL queries are sent to `https://api.github.com/graphql`; no mutation string or GitHub write route exists.
- The local API accepts GET only and always emits `Cache-Control: no-store`.
- The cache stores an explicit normalized allowlist: Issue identifiers, state, labels, milestone, assignees, hierarchy, linked pull requests, sync status, and generic metadata errors.
- No token is placed in browser code, responses, logs, snapshot files, image assets, or public environment variables.
- The default local host and Docker-published host are both `127.0.0.1`.
