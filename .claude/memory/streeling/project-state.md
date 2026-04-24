# Project State — Streeling (str)

## Project Overview
- **Name**: Streeling
- **Code**: str
- **Start Date**: 2026-04-24
- **Current Phase**: Development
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
- [x] Android emulator validated (Medium_Phone_API_36.1)
- [x] iOS simulator validated (iPhone 17 Pro — UDID 6376E2E1-8F2B-48A1-B27C-70689F12E81D)
- [ ] First deployment to DEV
- [ ] User testing completed
- [ ] Production deployment

## Active Features
- `str-local-mongo` — MongoDB Docker setup for local development (branch: `feature/str-local-mongo` in `str-api` and `arz-workspace`) — VALIDATED — API running at `http://localhost:8080/`, MongoDB connected

## Pending Tasks
- Merge feature/str-local-mongo → develop in str-api: CTO - TBD
- Create streeling-dev and streeling-prd Google Drive shared drives: CEO - TBD
- Define MVP feature scope: CSO - TBD
- Design system kickoff: CDO - TBD

## Key Decisions
- 2026-04-24: Project code `str` assigned for Streeling
- 2026-04-24: Backend stack selected: Ktor (Kotlin)
- 2026-04-24: Frontend stack selected: Kotlin Multiplatform (KMP) with Compose Multiplatform 1.8.0
- 2026-04-24: Repos: `str-api` (backend) and `str-app` (KMP mobile)
- 2026-04-24: Database: MongoDB — selected for local-first development via Docker Compose
- 2026-04-24: iOS integration: `embedAndSignAppleFrameworkForXcode` Gradle task (official KMP approach)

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
1. Merge feature/str-local-mongo → develop in str-api
2. CEO creates streeling-dev and streeling-prd Google Drive shared drives
3. CSO defines MVP roadmap and feature priorities
4. CDO kicks off brand/design system

---
*Last updated: 2026-04-24 by CTO (iOS simulator validated — Streeling running on iPhone 17 Pro simulator)*
