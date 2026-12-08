# D-09 proposed diagram and integration revisions

Preserve the paper and requirements as review references. Apply the following proposals on team review. Use the [traceability matrix](D09_REQUIREMENTS_TRACEABILITY.md) to link each changed decision branch to source and QA evidence.

| Reference | Proposed revision and acceptance instruction |
| --- | --- |
| Table 3 and Fig. 3 | Show ordinary self-service and separate ADMIN archive restoration. Record current-password closure, deidentification, credential revocation and valid hashed reset token. Obtain product/legal acceptance for Terms and retention wording. |
| Table 4 and Fig. 4 | Add saved batch reopening, per-row retained invalid/duplicate evidence, optional keyword, explicit scan start and no-eligible-results branch. Show technical outcome and structural analysis before the gated mock. |
| Table 5 and Fig. 5 | Add job polling loop, terminal stop and last-known-state UI branch. Use total, processed, pending and failed counts from authorized job state. |
| Table 6 and Fig. 6 | Show ADMIN inspection alongside a separate scoped SEO refresh path. Split read-only diagnostics, deferred stale marking and immediate revalidation. Show replacement job lineage and preserved original failure. |
| Table 7 and Fig. 7 | Show effective versus original status, immutable history, manager assignment and review-linked completion, and CSV/XLSX export gates. Separate Analytics and Reports. Label checked coverage and partial cross-job loads. |
| Table 8 and Fig. 8 | Separate platform ADMIN and workspace ADMIN. Add owner-only edits/transfer/revocation and member workflow flags. Draw archive, current-password and exact-timestamp restore, then explicit delete with confirmation and dependency checks. Show both post-commit transfer emails and verify delivery in provider acceptance. |
| Table 9 and Fig. 9 | Separate SUPPORT queue, ADMIN access/integrity, and OPERATOR health. Add receiving-role resolution and preserve evidence after escalation. Document optional logs and provider/usage metrics as planned. |
| Figures 10 and 27 | Retain seven use cases. Show SEO/ordinary account and workspace roles distinctly, tie internal actors to gated actions and add support requester and mail provider roles where relevant. Label Claude planned, annotate current mock within UC-02 and add Analytics, review history, assignment, restore and handoff branches. |
| Figures 11–13 | Use the context/container/component mapping below. Draw external target sites and Resend, and label deployment destinations as intended. Show authorization at the API and URL checks at the worker network boundary. |
| Figure 14 and relationship table | Use the PostgreSQL catalog export and Prisma model. Include account_session, password_reset_token, workspace_invite, all permission flags, review assignment resolver and completion links, retry lineage, scoped cache and support escalation. Annotate delete policies and SQL-only invariants. |
| Figure 15 | Preserve four log collection names. Add optional enablement, application field rules, timestamp TTL/default, collection indexes and logical identifier links. Label mock event coverage and planned provider usage. |
| Paper stories/cases and SRS | Link each updated path to the FR and UC groups in the matrix and preserve IDs when adding acceptance cases. Mark requirements gaps and planned work explicitly. |

## Proposed architecture draft

```mermaid
flowchart LR
  User["SEO and workspace actors"]
  Staff["SUPPORT · ADMIN · OPERATOR"]
  User --> Web["React / Vite web · Vercel intended"]
  Staff --> Web
  Web -->|"HTTPS · bearer session"| API["Express API · Railway intended"]
  API --> Auth["Session, scope and lifecycle"]
  API --> Routes["Batches, scans, cache, workspaces, results, support and operations"]
  Auth --> PG[("PostgreSQL / Prisma")]
  Routes --> PG
  Routes --> Log[("Optional MongoDB logs")]
  Routes -->|"BullMQ url-scan"| Redis[("Redis queue and heartbeat")]
  Redis --> Worker["Scan worker · Railway intended"]
  Worker --> Redis
  Worker --> PG
  Worker --> Log
  Worker -->|"Guarded HTTP(S)"| Target["Target websites"]
  Worker --> Mock["Deterministic evaluator"]
  Worker -. planned .-> Claude["Claude"]
  Routes -->|"Transactional mail"| Resend["Resend · if configured"]
```

## Frontend and QA gates

- Kristoff integrates per-job checked Analytics with filters and explicit sample coverage. Kurt verifies effective versus original classification and that excluded rows do not enter totals.
- Kristoff preserves Fresh Links until Scan Results offers equivalent scoped search, detail, provenance, stale marking and immediate revalidation. Kurt verifies both flows and parity before route retirement.
- Kristoff wires password and expectedArchivedAt on restore, maps stale and unauthorized responses, and verifies archive read-only behavior, membership controls and assignment handling with Kurt.
- Kristoff integrates support handoff controls and correlation IDs, verifies pending/empty/error states, and gates demo actors by development build mode. Kurt checks that demo options and any Vite demo password are absent from production output.
- Amiel and Kurt verify provider, Redis, optional Mongo persistence and deployed network boundaries separately. See the [D-08 checklist](D08_FRONTEND_AND_PAPER_CHECKLIST.md) for inherited specifics. D-10 begins after this checkpoint.
