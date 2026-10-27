# Local First Access

## Docker

1. Verify the intended checkout and optional `.env` configuration; `.env.example` contains no secrets. Set `ARZ_BOOTSTRAP_EMAIL` before first initialization if the default local identity is unsuitable.
2. Run `docker compose up --build -d`. Only `127.0.0.1:3000` is published; no public bootstrap.
3. Authorized operator only: retrieve `/data/initial-password` directly on the server and enter it into the local login form. The file is mode `0600`; never expose its contents to an agent or general log stream.
4. Replace the initial password with a different 12–128-character password. Normalization-equivalent replacements are rejected. Existing sessions are revoked by the maintained authentication library; the browser may need to reauthenticate.
5. View the projected catalog. The admin invitation form produces a private URL fragment; share it only with the intended collaborator. The application removes the fragment before network requests and accepts the secret once within 24 hours. An invitation is a bearer capability, not proof of email ownership.
6. Normal shutdown: `docker compose down`. Preserve the volume, authentication secret and database together.

## Native Development

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm dev
```

The API serves the fixed compiled web directory when present. Local data defaults to ignored `var/`; the password file is `var/initial-password`. The backend binds loopback unless `ARZ_CONTAINER=true` is explicitly set.

For UI development run Vite separately with `pnpm dev:web` and start the API with `ARZ_BASE_URL=http://localhost:5173 pnpm dev`; Vite binds loopback and proxies `/api` to port 3000. Same-origin checks use the configured external origin, never the untrusted Host header. The dev server is not a public deployment.

## Recovery and Limits

| Condition | Action |
|---|---|
| Restart | Same definitions and data reuse the installation; no password reset or duplicate identities |
| Source revision changed | Central repository: an administrator syncs (Projects → **Sync now**); any valid revision applies, invalid ones keep the last good snapshot. Image source: only content-only edits, added skills or a registered from/to reconciliation apply; other drift refuses startup |
| Checkout missing or invalid | Startup falls back to the image configuration (status `not-synced`) and keeps any synced snapshot; sync again to recover |
| Lost auth secret with existing database | Restore the corresponding original secret; startup does not generate a replacement |
| Interrupted first initialization | May leave an orphan setup file; inspect authorized installation state before any exact cleanup; never overwrite or reset blindly |
| Credentials misplaced or forgotten | Recovery UI/CLI not implemented; do not delete production data as an improvised password reset |
| Additional backend replica | Unsupported: SQLite is local and credential operations use a single-process identity lock |
| Public access | Blocked by release scope: requires MFA, TLS, proxy, recovery, audit and deployment hardening work |

Current test credentials are synthetic. Real subscription authentication, connector setup, account sharing, deployment and credential migration are not part of this slice.
