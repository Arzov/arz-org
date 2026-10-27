# Persistence Ownership

| Owner | Data |
|---|---|
| Git | Application source, migrations, declarative organization/projects/agents/skills, Docker configuration, policies and tests |
| SQLite | Authentication identities/sessions, invitation digests/expiry, active configuration snapshot, revision, source commit and last sync attempt |
| Private data volume | Database/WAL, persistent auth secret, initial one-time credential file |
| Future artifact/runner stores | Task artifacts and native client state; not implemented in this slice |

The projection is one versioned JSON snapshot, not independent editable definition tables. Fresh installation initializes once. Reopening with the same revision preserves accounts and invitations. Revisions synced from the central organization repository were approved through pull requests and apply as recorded `repository-sync` changes (from/to revision and commit, previous snapshot). For image-sourced snapshots, unregistered drift fails closed; only the explicitly registered Worker consolidation can advance its exact revision pair, preserving the prior snapshot and historical assignments. General activation/reconciliation and normalized searchable projections remain separate work. Revision labels are not cryptographic authentication of stored JSON; reconciliation assumes a trusted stored projection and validates semantic consistency.

Configuration hashes include declared YAML and canonical instruction/skill contents, never Git HEAD, account IDs, timestamps or secrets. Libraries, public endpoints and code changes do not create reverse database-to-Git synchronization.
