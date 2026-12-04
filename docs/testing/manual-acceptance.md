# Manual acceptance and screenshot plan

Every case below is **Not executed for this package**. The project owner's earlier confirmations remain historical observations in audit/Report-readiness.md. Record operator pseudonym, timestamp, revision, browser/device, test environment, expected and actual outcome, evidence path and pass/fail for each case. Use reserved synthetic records and test accounts created with authorized administrative access. The example references TEST-A and TEST-B are labels, not existing patients.

| ID | Requirement / workflow | Steps | Expected evidence |
|---|---|---|---|
| MA-01 | FR-LAND-01–04 | Open public landing page and login at desktop and mobile widths. Follow navigation and return. | Content renders; intended prototype labelling; no console error or misleading live illustrative data. |
| MA-02 | FR-AUTH-01,03,04 | Sign in with each available test role; try invalid credentials; sign out; reload a protected URL. | Correct role view, generic invalid-login error, token-required access. Capture no passwords or tokens. |
| MA-03 | FR-AUTH-05 / admin | Authorized admin provisions a synthetic doctor/nurse account, tries duplicate email and invalid form input. | Valid account creation and clear validation; non-admin registration blocked. Test account writes need approval. |
| MA-04 | FR-PAT-01–03,08 | Create TEST-A, assign doctor/nurse, search by reference, edit allowed fields, select patient. | Record persists with correct assignments; nurses cannot edit; form errors are visible. |
| MA-05 | FR-WS-03 | With an unassigned test user request TEST-A live, history, session and video endpoints. | 403 or inaccessible record without data disclosure. Do not publish headers. |
| MA-06 | FR-SESS-01,02 | Start one source session, attempt a duplicate start and reuse that source for TEST-B. | One open record per patient/source; conflict response has no extra record. |
| MA-07 | FR-LIVE / FR-ING | Run guarded local camera with valid lease for >60 s. Observe values and preview across renewals. | Real advancing timestamps, continuous telemetry, correct selected session, separate API and data freshness. |
| MA-08 | FR-LIVE-12,13 | Pause bridge, remove face from view, disconnect camera in the authorized test. | Stale/unavailable feedback according to actual signals; no fabricated heartbeat or measurement. Record distinguishable states honestly. |
| MA-09 | FR-SESS-03 | Click End exactly once; wait ≥35 s. Inspect stored endedAt and history with authorized test tooling. Repeat start/end five times. | Single authoritative closure, no duplicate record, inactive dashboard, no restoration by late polls. |
| MA-10 | FR-SESS-03 / errors | Simulate slow response, rapid clicks and failed termination request using browser network controls. | Pending button state; one in-flight action; actual error and retry; no frontend-only success. |
| MA-11 | Session isolation | End TEST-A; begin TEST-B with the same consenting subject. Observe lease and sample identity. | Earlier pending sample cannot attach to TEST-B. Record correct source/session. Use a new guarded process for a different physical subject. |
| MA-12 | FR-HIST | Select completed session, filter date range, load older records/events, inspect summary and download CSV. | Existing sampled observations and supported series render; correct timestamp range and summary. No claim that every index is chart-selectable. |
| MA-13 | Local preservation | Confirm logger continues after web-session closure; use stop-face-eye.ps1; compare pre/post original-log hashes. | Normal finalization; run-specific outputs; verified backups; original files intact; unrelated processes remain active. |
| MA-14 | Role/UI boundary | Check admin versus doctor/nurse navigation, expired JWT, empty roster, empty history and narrow-screen access. | Supported routes and explicit access/error states. A family role in a schema does not imply a delivered family workflow. |

Sources — MANUAL_TESTING.md; web-frontend/src/App.jsx; web-frontend/src/components/{LandingPage,LoginPanel,LiveDashboard,PatientManagementPage,HistoryPage,AdminUsersPage}.jsx; web-backend/src/routes; scripts/start_preserved_pipeline.py; stop-face-eye.ps1. These procedures cover the implemented application. Proposed messaging, medication and alert acknowledgement are excluded from acceptance claims.

## Screenshot capture checklist

Use PNG at a consistent browser viewport, preferably 1440×900 plus a 390×844 responsive example. Record browser, capture time and test case ID in a private manifest. Close password managers, personal browser profiles and desktop notifications. Use a clean demo profile with synthetic account display names and aliases. Crop to application content. Do not capture credential fields, developer headers, request bodies, URLs containing identifiers, student IDs or identifiable camera footage. Prefer an unavailable-video state for the report. A live video screenshot needs separately approved non-identifying footage and must be labelled accurately.

| Shot ID | View and state | Related acceptance case | Caption basis |
|---|---|---|---|
| SS-01 | Landing page hero and overview | MA-01 | Public research prototype overview. |
| SS-02 | Empty login form and validation | MA-02 | Authentication entry, with all credentials blank. |
| SS-03 | Admin account management using aliases | MA-03 | Administrator provisioned accounts. |
| SS-04 | Patient list and synthetic patient editor | MA-04 | Assigned patient management. |
| SS-05 | Idle live dashboard | MA-06 | Infrastructure reachable, no monitoring session. |
| SS-06 | Active metrics with non-identifying preview area | MA-07 | Real telemetry from an approved test session, with capture permission recorded. |
| SS-07 | Stale / unavailable state | MA-08 | Actual loss of recent observations. |
| SS-08 | Ending pending state and successful inactive state | MA-09–10 | Single-click termination and backend-confirmed closure. |
| SS-09 | History chart, events and summary | MA-12 | Stored sampled observations for a synthetic record. |
| SS-10 | Session summary CSV opened with safe aliases | MA-12 | Implemented summary export. |
| SS-11 | Unauthorized / expired-session feedback | MA-05,14 | Access protection and recovery path. |
| SS-12 | Mobile navigation and monitoring layout | MA-14 | Responsive rendering at the recorded viewport. |

No screenshot has been fabricated or captured as part of this package. Add each approved image and its evidence manifest only after carrying out its case.
