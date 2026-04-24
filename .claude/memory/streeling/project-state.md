## Project Overview
- **Name**: Streeling
- **Code**: str
- **Start Date**: 2026-04-24
- **Current Phase**: Initiation
- **Status**: Active

## Description
Football (soccer) app that enables users to create teams, invite players, challenge rival teams, search for nearby pitches ("parches"), and schedule matches.

## Team
- **CEO**: Franco Barrientos
- **CTO**: TBD
- **CDO**: TBD
- **CFO**: TBD
- **CMO**: TBD
- **CLO**: TBD
- **CSO**: TBD

## Current Milestones
- [x] Project kickoff completed
- [x] Project code assigned (str)
- [x] Local folder created (streeling/)
- [x] Workspace .gitignore updated
- [x] Project memory initialized
- [x] Repositories created and initialized (str-api, str-app)
- [ ] Shared drives set up (streeling-dev, streeling-prd)
- [ ] Initial architecture defined
- [ ] MVP requirements finalized
- [x] Development environment ready (local MongoDB via Docker)
- [ ] First deployment to DEV
- [ ] User testing completed
- [ ] Production deployment

## Active Features
- `str-local-mongo` — MongoDB Docker setup for local development (branch: `feature/str-local-mongo` in `str-api` and `arz-workspace`) — IN PROGRESS

## Pending Tasks
- Create streeling-dev and streeling-prd Google Drive shared drives: CEO - TBD
- Merge feature/str-local-mongo → develop in str-api: CTO - TBD
- Define MVP feature scope: CSO - TBD
- Design system kickoff: CDO - TBD

## Key Decisions
- 2026-04-24: Project code `str` assigned for Streeling
- 2026-04-24: Backend stack selected: Ktor (Kotlin) — delegated by CEO, validated with CTO
- 2026-04-24: Frontend stack selected: Kotlin Multiplatform (KMP) — delegated by CEO, validated with CTO
- 2026-04-24: Repos to create: `str-api` (backend) and `str-app` (KMP frontend)
- 2026-04-24: Database: MongoDB — selected for local-first development via Docker Compose

## Risks & Blockers
- Kotlin Multiplatform is still maturing; iOS support may have library gaps — CTO to validate
- No CFO assigned; budget assumptions are unvalidated — label all financial projections as assumption-based
- No CDO assigned; design system not started — risks MVP visual quality
- Player/team matching algorithm complexity unknown — CSO to assess

## Success Metrics
- MAU (Monthly Active Users): 1,000 in 3 months post-launch (assumption-based)
- Matches created per week: 500 in 3 months post-launch (assumption-based)
- App store rating: ≥ 4.2 stars in first 30 days
- Backend API p95 latency: < 200ms
- App crash-free rate: ≥ 99%

## Next Steps
1. CTO creates str-api (Ktor) and str-app (KMP) repos under Arzov GitHub organization
2. CTO sets up GitFlow, CI/CD, and dev environment for both repos
3. CEO creates streeling-dev and streeling-prd Google Drive shared drives
4. CSO defines MVP roadmap and feature priorities
5. CDO kicks off brand/design system

---
*Last updated: 2026-04-24 by CTO (feature str-local-mongo)*
