---
name: stg-tch-deployment
key: arzov/stg-tch-deployment
description: "Streeling release and deployment procedure. Use when creating stg-api or stg-app GitHub releases, dispatching stg-infra, or checking Streeling deployment workflows."
---

# Streeling Deployment

Scope: Streeling only (`stg-api`, `stg-app`, and `stg-infra`); not a company-wide deployment procedure. The repository READMEs remain authoritative for release tags, environments, workflow inputs, destinations, and human-only validation commands.

## Dependency order

For a coordinated DEV deployment:

1. freeze the intended `dev` SHAs and release tags;
2. create the `stg-api` development release and wait for its image workflow because Infra requires the resulting immutable digest;
3. dispatch `stg-infra` from `dev` with that exact digest and wait for its terminal result;
4. create the `stg-app` development release only after the required DEV backend and infrastructure deployment succeeds.

Never infer PRD authorization from a DEV deployment.

## App CD handoff

- Creating the authorized `stg-app` GitHub release is the agent's deployment handoff point.
- After creation, read the release and workflow once to verify the expected tag, target SHA, run ID, workflow, environment, and initial provider status.
- Do **not** run `gh run watch` or repeatedly poll the App CD workflow to completion. Android Play Internal and iOS TestFlight deployment can take substantial time and remain human-monitored.
- Report `queued` or `in_progress` only as **dispatched**, never as successful. Play Store/TestFlight success remains unverified until a human supplies the result or explicitly asks for a later read-only status check.
- An Arzov Control Task that requires successful Android/iOS jobs awaits human acceptance until that result is supplied; follow `skills/arzov/arz-str-work-management/references/task-policy.md`. Record the API and Infra receipts immediately and name App CD as the only pending evidence.

## Evidence language

- Name every release URL and Actions run URL.
- Record the API image digest used by Infra.
- Preserve `V2 unverified` and `V3 unverified` when fresh README validation output is absent; a deployment workflow is not substitute test evidence.
- Never claim store availability from release creation alone.
