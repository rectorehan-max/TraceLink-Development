# D-10 decision register continuation

| ADR | Decision |
| --- | --- |
| 077 | Add a bounded scoped Analytics cohort read alongside the existing endpoints. Use the existing visible-job page to select the exact sample and retain D-08 checked-row semantics. Resolve scope and observations in a repeatable-read transaction. |
| 078 | Group checked observations in PostgreSQL using per-job URL result identity and latest manual review ID. Carry original/effective buckets and explicit partial and unavailable states. Integrate in the frontend after browser acceptance. |
| 079 | Preserve configurable cache freshness pending team reconciliation of the SRS five-minute figure and 168-hour default. Treat retention and deletion separately. |
| 080 | Carry forward lifecycle serialization, queue recovery, DNS binding and egress, worker sizing and persistent cache changes for separately scoped validation. |
