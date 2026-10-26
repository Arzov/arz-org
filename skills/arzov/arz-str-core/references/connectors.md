# Arzov Control Connector Baseline

Arzov Control connectors are the preferred operational path for Arzov's official services when they are available, configured, and authorized. Native CLIs are auditable fallbacks, not a reason to bypass connector permissions or human gates.

## Initial Configuration List

| Service | Preferred Arzov Control capability | Fallback | Minimum configuration | Boundaries |
|---|---|---|---|---|
| GitHub | GitHub connector | `gh` | Arzov organization access; least-privilege repository read/write and pull-request permissions; selected repositories only | GitHub remains authoritative for repository state and PR permissions. No token values in Tasks, skills, logs, or Git. |
| Google Drive | Google Drive connector | Existing authorized corporate Drive access | Verified `@arzov.com` identity; `arzov-dev` and `arzov-prd` shared-drive access; minimum file/folder scopes | No personal fallback, unrequested synchronization, sharing changes, or secret-content access. |
| Google Cloud | GCP connector or approved Arzov Control integration when supported | Active user's native `gcloud` | User-approved corporate identity; bounded DEV project access; least privilege for declared operations | No silent identity switch. PRD mutation still requires exact human authorization. A service account is only for a user-identified bounded test. |

## Configuration Procedure

1. Confirm the connector/integration exists in the installed Arzov Control version. If unavailable, report the capability gap in the Task and use an authorized fallback; no candidate registry, plugin installation, or repository edit.
2. Connect manually through Arzov Control using the approved corporate identity. Never paste, copy, or commit credentials.
3. Limit scopes, repositories, shared drives, projects, and environments to the declared need.
4. Validate one bounded read-only operation from `CEO`; record the connector name, identity class, allowed target, timestamp, and result without secrets.
5. Enable the connector for `CEO` and only for workers that need it. Workers retain their bounded-package and approval restrictions.
6. If the connector is unavailable, denied, or lacks a needed operation, use the native fallback under the same approval and evidence rules. Record the fallback and provider limitation.

## Prohibited Defaults

- No automatic connector installation, account connection, scope expansion, secret import, or credential rotation.
- No organization-wide GitHub administration, Drive sharing change, or GCP PRD mutation solely because a connector is available.
- No treating connector availability or successful authentication as authorization.
