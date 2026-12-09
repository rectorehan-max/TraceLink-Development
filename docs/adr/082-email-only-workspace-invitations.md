# ADR 082 — Workspace membership requires invitation acceptance

The legacy POST members endpoint responds with HTTP 410 for the authorized Owner. Creation accepts email addressing and rejects account IDs. Bind every token to the recipient's account and the email stored at issuance. Acceptance requires an active eligible account, matching email, active workspace and an unrevoked, unexpired, unused token. Preserve existing memberships and pending legacy invitations. Since legacy rows stored only an account ID, the migration records that account's current email for those rows.

Keep the existing authenticated Owner delivery fallback and the no-store header. Only the intended recipient can use the code. Never log the email or token. Use a generic unavailable response for unusable acceptance tokens.
