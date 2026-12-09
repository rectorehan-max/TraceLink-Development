# ADR 081 — Workspace Owner delegates operational work

A workspace membership applies only in its own workspace. OWNER manages the workspace, monitors its results and delegates review work. ADMIN supervises and performs operational work. MEMBER follows the workspace's current submission, refresh, review and export settings. Personal scope uses its existing rules.

Apply this policy in scan authorization and use the same checks to report workspace action capabilities. Use the established lifecycle transaction to order role changes, assignments, reviews and job admission. Preserve the outcome of a job admitted before a role change. Ownership transfer moves the former Owner to Member and cancels only open assignments held by the new Owner in the transferred workspace. Existing open Owner assignments are cancelled on upgrade. Keep terminal history and leave any reassignment to a manager. D07 pauses work when review permission is disabled and resumes eligibility when it is restored.

Owner delegation also covers stale marking, retry and revalidation. This was the prior checklist recommendation and is the implementation assumption for rechecks.
