# D-08 Scope Reconciliation

Baseline | TraceLink-20261209_Amiel_Discrepancy07-WorkspacePermissions.zip

SHA-256 | 89ef141d15b574da3391fdb44074960038b4b443772e50ae53dc213baa4bda36

Amiel owns the backend checkpoint, Kristoff owns frontend integration, and Kurt owns acceptance. The release uses the existing mocks and preserves all 21 migrations. The frontend in this checkpoint is the D-07 frontend.

## Evidence and scope matrix

Sources reviewed include the corrected labeled Final Paper, particularly UCFD Tables 4–9, Figures 4–10 and the Figure 23 Analytics prototype. The SRS v0.3 local extract is `tracelink_work/merge_s.txt`. The corrected high-level UCD and activity diagram sources include `UCD_corrected.dot`, `UC03_corrected.dot`, `UC04_corrected.dot`, `UC06_corrected.dot` and `UC07_corrected.dot`. The referenced Continue Dark Triad PBL chat supplies team decisions and the granular UCD references. Source references below use the identifiers from the paper and SRS. Code paths are relative to the API unless marked Web.

| ID | Function | Requirements and baseline | D-08 disposition |
| --- | --- | --- | --- |
| D-08.01 | Fresh Links | UC-02, 04, 05, FR-6.4–6.7, D-04 and D-07. `routes/cache.js`, `lib/scanCache.js`, Web `FreshLinks.jsx` | Consolidate in Scan Results at frontend parity. Keep search, details, cache provenance, stale actions and current endpoints through parity. |
| D-08.02 | Restore Workspace | UC-06 Table 8 and Figure 8, granular Archive/Delete, FR-2.2–2.7. `routes/workspaces.js` | Approved extension of archive. Require owner, active ordinary actor, current password and matching archive timestamp. Serialize details and invitation revocation with lifecycle writes. Transfer requires active workspace and eligible successor. |
| D-08.03 | SEO Analytics | Figure 23, SRS Reports and Analytics, UC-03/05, FR-7.1–7.3, D-05. Web `Analytics.jsx`, `lib/jobRows.js` | Added scoped per-job checked-result summary. Kristoff owns page integration and cross-job coverage labels. Benchmark alternatives in D-10. |
| D-08.04 | Customer support submission | FR-8.2 and UC-07 support intake. `routes/support.js` | Recheck session and workspace membership during ticket creation. Requester-only personal listing/detail. Preserve optional workspace and field defaults. |
| D-08.05 | Support queue | FR-8.1–8.2, UC-07. `routes/support.js` | Keep SUPPORT-only queue and active SUPPORT assignee. Gate edits with current role and ticket state in the same transaction. |
| D-08.06 | Escalation | FR-8.2, FR-8.8 and UC-07 escalation branch. `routes/support.js` | Serialize escalation and resolution, freeze support assignment/resolution after handoff, enforce receiving role. Log successful escalation and receiving-role resolution after commit. |
| D-08.07 | Target keyword | UC-02 defined criteria and FR-5 evaluation, D-04 cache compatibility. `routes/batches.js`, `lib/evaluatePage.js` | Retain optional trimmed batch keyword up to 250 characters and mock evaluation prerequisites. |
| D-08.08 | Saved batches | UC-02 alternative and FR-3.2, FR-4.1. `routes/batches.js` | Retain authorized `GET /batches/saved` and explicit scan initiation. |
| D-08.09 | Polling | UC-03 and Scan Job Progress SRS requirements. `routes/scan.js` | Retain four-field progress API. Frontend controls backoff and terminal stop. |
| D-08.10 | Heartbeats | FR-8.3, FR-8.7 and UC-07. `worker.js`, `routes/operations.js` | Replaced Redis KEYS with cursor SCAN and worker-ID deduplication for health reads. Retain 10-second heartbeat and 30-second expiry. |
| D-08.11 | Structured errors | SRS Appendix D and UC-02/03/05 exceptions. `src/index.js` | Add codes and body correlation IDs to fallback/parser/upload errors. Keep existing domain messages and HTTP status. |
| D-08.12 | URL security | SRS S10 and FR-4.2–4.6. `lib/urlGuard.js`, `worker.js` | Enforce protocol and credential checks even in local override mode. Honor private URL opt-in only with explicit development/test mode. Document remaining DNS resolution gap. |
| D-08.13 | Demo selectors | Development convenience, outside the functional UCD/SRS. Web `SignIn.jsx`, `lib/demoActors.js` | Frontend gate required. D-07 currently gates on the presence of a Vite password. Kristoff must gate production output before frontend acceptance. |

## Architecture and algorithm decision register

| ADR | Decision | Basis and alternative |
| --- | --- | --- |
| 063 | Keep cache APIs during Fresh Links consolidation | Reuse the tested D-04/D-07 behavior. Retirement depends on parity and consumer review. |
| 064 | Compare archive timestamp and reauthenticate in the lifecycle transaction | Existing workspace data provides an archive precondition. The lifecycle lock coordinates restore, edits, revoke and transfer with account and workspace changes. A dedicated revision column would require a schema change. |
| 065 | Reuse the authorized per-job result snapshot for Analytics | Reuses current latest-review and selection rules in a repeatable-read snapshot. A database aggregate or stored counters would need separate validation and benchmarking. |
| 066 | Serialize ticket transitions with existing lifecycle locking | Coordinates ticket state with account eligibility. Keeps the transactional model used by support assignment and account lifecycle. |
| 067 | Count checked results and expose explicit coverage | Checked results from each selected job contribute once per URL row. Repeated checks across jobs contribute separately. Effective classification and automated failures answer different questions. |
| 068 | Read worker heartbeats incrementally | SCAN avoids a blocking keyspace-wide KEYS operation. Health retains bounded probes and live expiry behavior. |
| 069 | Add compatible error codes at the API boundary | Preserve existing error strings and statuses for D-07 clients. Use the request correlation ID for support and logs. |
| 070 | Restrict the private-target development opt-in and preserve per-hop checks | Explicit development/test opt-in. A transport-level validated DNS lookup or egress control needs architecture and compatibility review. |
| 071 | Derive demo selector availability from the frontend build mode | Require dev-only UI and production bundle inspection. Keep demo actors as local fixtures. |

## Release gates and deferred decisions

Kristoff and Kurt need to verify frontend parity before retiring the Fresh Links route. Analytics currently uses one scoped endpoint call per loaded job. Per-job computation traverses the result snapshot in application memory. D-10 owns aggregation comparisons and cache freshness evaluation (SRS five minutes versus the current configurable 168-hour default). Live AI, operational provider and cost telemetry, production browser acceptance, DNS binding or network egress architecture, and legal or data-retention decisions are outside this checkpoint. See [frontend and documentation checklist](D08_FRONTEND_AND_PAPER_CHECKLIST.md) and [verification](D08_VERIFICATION.md).
