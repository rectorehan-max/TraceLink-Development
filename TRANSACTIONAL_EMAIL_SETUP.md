# TraceLink Discrepancy 01

## Local setup

1. Install Node.js 24, PostgreSQL and Redis. Create a disposable PostgreSQL database. Redis is for running the full API and scan queue. The email integration test mounts the account and workspace routers and needs only PostgreSQL.
2. In `tracelink-api`, run `npm ci`, copy `.env.example` to `.env`, and set `DATABASE_URL` and `REDIS_URL` to the local services. Run `npx prisma generate` and `npm run migrate`.
3. Run `npm start` in `tracelink-api`. In `tracelink-web`, run `npm ci` and `npm run dev -- --port 5175 --strictPort`. If the API address changes, set the frontend's `VITE_API_BASE_URL` to the API base including `/api`.
4. Use **Forgot Password** for an active test account. Open the reset link from the local API console, change the password, and confirm the old password and pre-reset session no longer work. Reusing the link should fail.
5. Sign in as a workspace owner and invite a second active test account. Switch to the invited account and open the link or enter the join code. Confirm replay fails and that an unrelated account cannot accept it. With `MAIL_PROVIDER=disabled`, the owner should still receive the manual join code.

Mock mode prints usable links and recipient addresses. Use disposable accounts and keep that console private. Production rejects explicit mock mode and defaults to disabled until configured.

## Resend setup and live verification

- Set `MAIL_PROVIDER=resend` in the backend's ignored `.env`. Enter a **Sending access** key in `RESEND_API_KEY`. Restrict the key to the relevant verified domain when available. Keep the key local. [Resend API key permissions](https://resend.com/docs/api-reference/api-keys/create-api-key)
- For a test without a verified domain, use `MAIL_FROM="TraceLink <onboarding@resend.dev>"` and send both messages to the email address associated with the Resend account. For ordinary recipients, set `MAIL_FROM` to an address on an existing verified sending domain. Disable click tracking for the sending domain so security links remain direct. Use the actual public HTTPS frontend URL as `WEB_APP_URL` in production. [Resend test sender restriction](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain) · [Verified domains](https://resend.com/docs/dashboard/domains/introduction)
- Restart the API after changing its environment. Repeat the two flows above with the permitted mailbox as the reset recipient and invitee. Record Resend status and confirm both subjects appear in the inbox or spam folder. Provider API acceptance, a provider delivery event, and user inbox confirmation are separate evidence. Keep addresses, keys and token URLs out of screenshots and test reports.

## Automated retest

Use a fresh, migrated, disposable local database. From `tracelink-api`, set `DATABASE_URL` in the shell to its connection URL and run:

```powershell
node --test test/transactional-email.test.js
```

The test uses the actual Express routes and PostgreSQL with simulated Resend responses. To submit two real messages via those routes, put the permitted mailbox in `TRACELINK_TEST_RECIPIENT` in local `.env` and run the same command with `TRACELINK_LIVE_TEST=1` set in the shell. Use a fresh database for that run as the recipient account is created by the test. The live test checks API acceptance. Use the running app and inbox for a manual link journey.

## Frontend handoff for Kristoff

- Keep `/#/reset-password?token=…` accessible before sign-in and submit the token with the new password only after explicit user action. Display the same reset request confirmation for all syntactically valid addresses. After a successful reset, clear local authentication state and ask the user to sign in.
- Keep `/#/workspaces?invite=…` available after sign-in with the invited account. Preserve manual code entry. Invitation creation still returns `{ invitation, token, emailed }`. In Resend mode, `emailed: true` means the provider accepted the request. Use the existing manual-code fallback for `false`. Prefer “Email submitted” for the success label and handle the existing JSON error shape for rate-limited requests.
- Keep raw token URLs out of analytics and error reporting. Keep existing fragments intact when sending users through sign-in.

## Operational behavior

Reset links expire after 30 minutes and invitation codes after 24 hours. Only hashes are stored by TraceLink. Reset requests have a database-backed two-minute account cooldown and a per-process IP budget. Confirmation attempts are limited by IP. Invitation creation and acceptance are limited per authenticated account per process. Use a shared gateway rate limiter on multi-instance deployments and configure proxy IP handling for the actual network topology. The code does not trust client-supplied forwarded IP headers by default.

Resend calls time out after five seconds. There is no automatic retry when the provider outcome is uncertain. For a reset, wait two minutes and request a new link. For an invitation, the owner can share the existing manual code or revoke the pending invitation and issue another. The reset route sends its generic response before awaiting the provider. Delivery is best effort and an API process restart can interrupt an in-flight send. Provider failures are recorded as sanitized system events when logging is enabled.
