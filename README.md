# TraceLink

TraceLink checks whether the URLs in an SEO team's spreadsheet still work, follows their redirects and flags the ones that need fixing. This README brings every Markdown document from the project into one file, in date order, so the whole history reads top to bottom.

Each entry gives its date, the source file and what changed, then the document in full. Headings inside each document are shifted down two levels so they nest under their entry, and links between documents now jump to the matching entry in this file. The original files are kept beside this README.

## Timeline

| Date | Document | What changed |
| --- | --- | --- |
| 2026-11-11 | [Local setup guide](#2026-11-11--local-setup-guide-readmemd) | How to run TraceLink from a fresh clone of `main` (commit 9480d9b): prerequisites, PostgreSQL, Redis, `.env`, Prisma, the three terminals, smoke test and troubleshooting. |
| 2026-11-22 | [Backend local verification](#2026-11-22--backend-local-verification-backend_local_testmd) | How to try the integrated backend on branch `20261122_Amiel_Backend-LocalVerification` (revision 85cc64f) with PowerShell and fixture data. |
| 2026-11-22 | [MongoDB logging setup](#2026-11-22--mongodb-logging-setup-mongodb_setupmd) | Connecting the API's logs to the team MongoDB cluster with a connection string from Rehan. No Atlas account needed. |
| 2026-11-24 | [Backend roles plan](#2026-11-24--backend-roles-plan-backend_roles_planmd) | Proposal for the internal roles (ADMIN, OPERATOR, SUPPORT). Updated 2026-11-26 when Phase 1 and health access shipped. |
| 2026-12-08 | [D-01 Transactional email](#2026-12-08--d-01-transactional-email-transactional_email_setupmd) | Resend email for password resets and workspace invitations, with mock and disabled modes, a reset cooldown and request limits. |
| 2026-12-08 | [D-02 Account lifecycle](#2026-12-08--d-02-account-lifecycle-account_lifecyclemd) | Archive, admin-assisted restore and de-identified closure. Password confirmation for admin actions. Sessions, reset links and invitations revoked. |
| 2026-12-08 | [D-03 Scan authorization](#2026-12-08--d-03-scan-authorization-scan_authorizationmd) | Scan, result, export, review and cache routes limited to active SEO accounts with personal or workspace access. Scan writes serialized with account and workspace changes. |
| 2026-12-08 | [D-04 Retry and stale-result revalidation](#2026-12-08--d-04-retry-and-stale-result-revalidation-cache_revalidationmd) | Admin-only retry and scoped revalidation with a preview of eligible rows. Cache-first execution and bounded retries. |
| 2026-12-08 | [D-04 verification](#2026-12-08--d-04-verification-d04_verificationmd) | Test record for D-04: 19 migrations on three fresh databases, with the D-04 and D-03 suites passing. |
| 2026-12-08 | [D-05 Manual override propagation](#2026-12-08--d-05-manual-override-propagation-manual_overridemd) | The latest manual review now drives result lists, filters, summaries and CSV/XLSX downloads. Original technical findings are kept. |
| 2026-12-08 | [D-06 Review assignment lifecycle](#2026-12-08--d-06-review-assignment-lifecycle-review_assignmentmd) | Assignment rounds with reassignment, cancellation and completion history. The assignee's review completes the task in the same transaction. |
| 2026-12-08 | [D-06 verification](#2026-12-08--d-06-verification-d06_verificationmd) | Test record for D-06, run from the D-05 checkpoint on disposable PostgreSQL. |
| 2026-12-09 | [D-07 Workspace permission settings](#2026-12-09--d-07-workspace-permission-settings-workspace_permissionsmd) | Owner-edited member settings for submitting scans, refreshing, reviewing and exporting. |
| 2026-12-09 | [D-07 verification](#2026-12-09--d-07-verification-d07_verificationmd) | Test record for D-07, run from the D-06 checkpoint. |
| 2026-12-09 | [D-08 Scope reconciliation](#2026-12-09--d-08-scope-reconciliation-d08_scope_reconciliationmd) | Workspace restore, per-job Analytics, serialized tickets and stable error codes, with backend, frontend and acceptance owners. |
| 2026-12-09 | [D-08 verification](#2026-12-09--d-08-verification-d08_verificationmd) | Test record for D-08 across eight fresh databases with 21 migrations. |
| 2026-12-09 | [D-08 frontend and paper checklist](#2026-12-09--d-08-frontend-and-paper-checklist-d08_frontend_and_paper_checklistmd) | Frontend tasks for D-08, such as moving Fresh Links into Scan Results with the cache APIs, plus paper revisions. |
| 2026-12-09 | [D-09 Architecture and database alignment](#2026-12-09--d-09-architecture-and-database-alignment-d09_architecture_alignmentmd) | Source, PostgreSQL schema and requirements reconciled against the verified D-08 checkpoint. Adds ADR 072 to 076. |
| 2026-12-09 | [D-09 Requirements traceability](#2026-12-09--d-09-requirements-traceability-d09_requirements_traceabilitymd) | Matrix mapping each requirement (UC-01 to UC-07) to its API routes, source files and tests. |
| 2026-12-09 | [D-09 Diagram and integration revisions](#2026-12-09--d-09-diagram-and-integration-revisions-d09_frontend_and_paper_checklistmd) | Proposed diagram and paper revisions, each tied to the traceability matrix. |
| 2026-12-09 | [D-09 verification](#2026-12-09--d-09-verification-d09_verificationmd) | Independent rerun: 37 Node results, 21 migrations on eight databases and no schema diff. Runtime code unchanged. |
| 2026-12-09 | [D-10 Algorithm and code optimization](#2026-12-09--d-10-algorithm-and-code-optimization-d10_optimizationmd) | A bounded cross-job Analytics endpoint and the cohort and aggregation algorithm behind it. |
| 2026-12-09 | [D-10 Decision register](#2026-12-09--d-10-decision-register-d10_decision_registermd) | ADR 077 onward for the D-10 Analytics work. |
| 2026-12-09 | [D-10 Risk register](#2026-12-09--d-10-risk-register-d10_risk_registermd) | Remaining optimization candidates and risks, such as lifecycle lock contention and the upload transaction. |
| 2026-12-09 | [D-10 Frontend API and paper handoff](#2026-12-09--d-10-frontend-api-and-paper-handoff-d10_frontend_and_paper_checklistmd) | How the frontend calls the new Analytics API, plus the paper handoff. |
| 2026-12-09 | [D-10 verification](#2026-12-09--d-10-verification-d10_verificationmd) | Test and schema checks for D-10, run from the D-09 archive. |
| 2026-12-09 | [Post-D10 Test #5 correction report](#2026-12-09--post-d10-test-5-correction-report-post_d10_correction_reportmd) | Test #5 corrections: workspace Owner delegation, email-only invitations and the Operator handoff. |
| 2026-12-09 | [ADR 081 Workspace Owner delegation](#2026-12-09--adr-081-workspace-owner-delegation-081-workspace-owner-delegationmd) | The workspace Owner delegates operational work to Admins and Members. |
| 2026-12-09 | [ADR 082 Email-only invitations](#2026-12-09--adr-082-email-only-invitations-082-email-only-workspace-invitationsmd) | Membership only through accepted email invitations. The legacy members endpoint returns HTTP 410. |
| 2026-12-09 | [ADR 083 Operator to System Admin handoff](#2026-12-09--adr-083-operator-to-system-admin-handoff-083-operator-to-admin-ticket-handoffmd) | Operators hand technical incidents to System Admin. Superseded by ADR 084 on 2026-12-10. |
| 2026-12-09 | [Post-D10 verification](#2026-12-09--post-d10-verification-post_d10_verificationmd) | Regression results for the Test #5 corrections across every discrepancy suite. |
| 2026-12-10 | [Operator escalation alignment report](#2026-12-10--operator-escalation-alignment-report-operator_alignment_correction_reportmd) | Final Operator escalation alignment, built from the Test #5 archive. |
| 2026-12-10 | [ADR 084 System Administrator owns escalations](#2026-12-10--adr-084-system-administrator-owns-escalations-084-operator-escalation-alignmentmd) | Only System Administrators receive and resolve escalations. Supersedes ADR 083. |
| 2026-12-10 | [Operator escalation team handoff](#2026-12-10--operator-escalation-team-handoff-operator_alignment_team_handoffmd) | Who can do what across System Administrator, IT Support and Platform Operator. |
| 2026-12-10 | [Operator escalation verification](#2026-12-10--operator-escalation-verification-operator_alignment_verificationmd) | Nine clean databases with 24 migrations, plus a populated Test #5 fixture database. |
| 2026-12-10 | [Post-D10 frontend and paper contract](#2026-12-10--post-d10-frontend-and-paper-contract-post_d10_frontend_and_paper_checklistmd) | Frontend and paper contract with the workspace role table and the final Operator decision. |
| 2026-12-10 | [Kurt's Test #6 cases](#2026-12-10--kurts-test-6-cases-post_d10_test6_checklistmd) | Acceptance cases for Test #6. |
| 2026-12-10 | [Frontend integration notes](#2026-12-10--frontend-integration-notes-frontend_d10_integrationmd) | Kristoff's frontend integration with the D-10 backend. Started 9 Dec; the newest section (10 Dec) covers the Operator alignment. |

Appendix: [Cumulative changelog](#cumulative-changelog-changelogmd), [Web app template README](#2026-11-11--local-setup-guide-readmemd)


---

## 2026-11-11 · Local setup guide (README.md)

**Date** 2026-11-11 · **Source** `README.md`

**What changed** How to run TraceLink from a fresh clone of `main` (commit 9480d9b): prerequisites, PostgreSQL, Redis, `.env`, Prisma, the three terminals, smoke test and troubleshooting.

### Working Development of TraceLink

### Running TraceLink Locally (from a fresh `git clone` of `main`)

Repository: https://github.com/rectorehan-max/TraceLink-Development

This guide was written against the `main` branch at commit `9480d9b` ("added filter search and export reports", 2026-11-11). The repo's own `README.md` still describes an older version of the prototype (CSV only, older page names), so follow this guide instead.

Commands are written for **Windows (PowerShell or Command Prompt)** first. Differences for macOS/Linux are in [Section 12](#12-macoslinux-differences).

---

#### 0. What you are about to run

TraceLink has **five moving parts**. Four must be running at the same time for a scan to work.

| # | Part | What it is | Where it runs | Port |
|---|------|------------|---------------|------|
| 1 | PostgreSQL | Stores batches, URLs, scan jobs, scan results | Your machine (or Docker) | 5432 |
| 2 | Redis | The job queue (BullMQ) | Your machine (Docker/WSL) or Upstash cloud | 6379 |
| 3 | API | Express server: upload, start scan, results, export | `tracelink-api` | 3000 |
| 4 | Worker | Background process that actually checks each URL | `tracelink-api` | none |
| 5 | Web app | React/Vite front end | `tracelink-web` | 5173 |

You will use **three terminal windows** for the API, the Worker and the Web app, plus PostgreSQL and Redis running in the background.

```
Browser (5173) -> API (3000) -> PostgreSQL
                      |
                      +-> Redis queue -> Worker -> websites being checked
                                           |
                                           +-> PostgreSQL (saves results)
```

---

#### 1. Prerequisites

Install these first. After installing, **close and reopen your terminal** so the new commands are found.

| Software | Version needed | Check with | Notes |
|----------|----------------|------------|-------|
| Git | any recent | `git --version` | https://git-scm.com/downloads |
| Node.js | **22.13 or newer** (22 LTS recommended). 20.19+ also works for the app, but use 22 if you can. | `node --version` | https://nodejs.org. Older versions fail: the front end (Vite 8) needs 20.19+/22.12+ and the Redis client (ioredis 6) needs 20+. |
| npm | comes with Node | `npm --version` | |
| PostgreSQL | 14 or newer (16 is fine) | `psql --version` | Or use Docker, see Section 4 |
| Redis | 6.2 or newer | | Upstash (cloud), Docker, or WSL, see Section 5 |

Optional but recommended: **Docker Desktop** (https://www.docker.com/products/docker-desktop). It gives you PostgreSQL and Redis with one command each and nothing to configure. If you do not want Docker, install PostgreSQL normally and use Upstash for Redis.

> **Tip (Windows):** do not clone into a OneDrive-synced folder such as `Documents`. OneDrive can corrupt `node_modules` while npm is writing files, which causes strange errors like `Cannot find module '../helpers/isPropertyKey'`. A plain folder like `C:\dev` is safer.

---

#### 2. Clone the repository (main branch)

```bash
cd C:\dev
git clone https://github.com/rectorehan-max/TraceLink-Development.git
cd TraceLink-Development
git branch --show-current
```

The last command should print `main`. If it prints something else:

```bash
git checkout main
```

The folder contains two separate Node projects:

```
TraceLink-Development/
├── tracelink-api/     <- backend (API + Worker + Prisma)
└── tracelink-web/     <- frontend (React + Vite)
```

**Each project has its own `package.json`, its own `npm install`, and its own terminal.** Almost every setup error comes from running a command in the wrong folder. Always check that your prompt ends in `tracelink-api` or `tracelink-web`.

---

#### 3. Install dependencies

Install both projects. This downloads `node_modules` (it is not stored in git).

```bash
cd tracelink-api
npm install
cd ..\tracelink-web
npm install
cd ..
```

`npm install` may print "deprecated" warnings and a vulnerability count. These come from `exceljs`'s older sub-dependencies and are harmless for local use. **Do not run `npm audit fix --force`**, because it can break packages.

---

#### 4. PostgreSQL

You need an **empty database** named `tracelink_sprint` (the name the team uses; you can pick another, just keep the same name in `.env` later).

##### Option A: PostgreSQL installed on Windows

1. Install PostgreSQL from https://www.postgresql.org/download/windows/ . Remember the password you set for the `postgres` user. Keep the default port `5432`.
2. Create the database. Either:
   - **pgAdmin:** open pgAdmin, right-click **Databases**, choose **Create > Database**, name it `tracelink_sprint`, save. Or
   - **psql** (if `psql` is on your PATH): `psql -U postgres -c "CREATE DATABASE tracelink_sprint;"`

##### Option B: PostgreSQL in Docker (no install, easy to delete)

```bash
docker run -d --name tracelink-postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=tracelink_sprint -p 5432:5432 -v tracelink-pgdata:/var/lib/postgresql/data --restart unless-stopped postgres:16
```

This creates the database for you. With this option your connection string is:

```
postgresql://postgres:postgres@localhost:5432/tracelink_sprint?schema=public
```

Check it is running with `docker ps`. You should see `tracelink-postgres`.

---

#### 5. Redis

Redis is the job queue. Without it, the API cannot start scans and the Worker cannot receive them. Pick **one** option.

##### Option A: Docker (recommended, no expiry)

```bash
docker run -d --name tracelink-redis -p 6379:6379 --restart unless-stopped redis:7
docker exec -it tracelink-redis redis-cli ping
```

The second command should reply `PONG`. Your Redis URL is:

```
redis://localhost:6379
```

(Note `redis://` with one `s`, because there is no TLS locally.)

##### Option B: Upstash (free cloud Redis)

1. Create an account at https://console.upstash.com and create a **Redis** database. Pick a nearby region (Singapore is closest to the Philippines).
2. Open the database and copy the **TCP / ioredis** connection string. It looks like:
   `rediss://default:<password>@<name>.upstash.io:6379`
   (Note `rediss://` with two `s`, because Upstash requires TLS.)
3. Do **not** use the REST URL or REST token. They will not work with BullMQ.

> **Warning:** free Upstash databases can be archived or deleted after a period of inactivity. When that happens you will see `getaddrinfo ENOTFOUND <name>.upstash.io` errors in the API and Worker. The fix is to restore or create a new database and put the new URL in `.env` (see Troubleshooting).

##### Option C: Redis inside WSL

In PowerShell run `wsl --install` and restart. In the Ubuntu terminal run `sudo apt update && sudo apt install redis-server -y` then `sudo service redis-server start`. Your Redis URL is `redis://localhost:6379`. You must run the `service ... start` command again after each reboot.

---

#### 6. Create the `.env` file for the API

The repo does **not** contain a `.env` file (it is git-ignored on purpose because it holds passwords). You must create it yourself.

It goes in **`tracelink-api`**, and the file name is exactly `.env` (a dot at the start, no `.txt` at the end).

From the `TraceLink-Development` folder:

```bash
cd tracelink-api
notepad .env
```

Click **Yes** when Notepad offers to create the file. Paste this, then change the values for your setup:

```env
DATABASE_URL="postgresql://postgres:YOUR_POSTGRES_PASSWORD@localhost:5432/tracelink_sprint?schema=public"
REDIS_URL="redis://localhost:6379"
```

Fill it in like this:

| Variable | Docker setup | Native PostgreSQL / Upstash setup |
|----------|--------------|-----------------------------------|
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/tracelink_sprint?schema=public` | Use your own `postgres` password and database name |
| `REDIS_URL` | `redis://localhost:6379` | The Upstash `rediss://...` string (Option B above) |

Optional extra variable: `PORT=3000` (the API already defaults to 3000).

Rules for this file:

- Keep the double quotes around values.
- If your password contains special characters such as `@ : / # ? %`, URL-encode them (for example `@` becomes `%40`), otherwise the connection string breaks.
- **Never commit `.env` or share it.** It contains secrets. It is already listed in `.gitignore`.
- **Notepad gotcha:** if Windows saved it as `.env.txt`, the app will not see it. In File Explorer, enable *View > File name extensions* and rename it to `.env`. You can also create it from PowerShell: `New-Item .env -ItemType File`.

Both the API and the Worker read this same file, so they will always point to the same database and queue. (If they ever point to different Redis instances, scans will start but never finish.)

---

#### 7. Set up the database tables (Prisma)

Still inside **`tracelink-api`**:

```bash
npx prisma generate
npx prisma migrate deploy
```

- `generate` creates the Prisma client code from `prisma/schema.prisma`.
- `migrate deploy` applies the migration that is committed in the repo (`prisma/migrations/20261111025434_init`) and creates all the tables: `user`, `url_batch`, `url`, `scan_job`, `scan_result`.

Expected result of the second command: `1 migration found in prisma/migrations` followed by `All migrations have been successfully applied.`

Use `migrate deploy` for a fresh clone. (`migrate dev` is only for when you are changing the schema and need to create a new migration.)

Optional: look at the (empty) tables in a browser with `npx prisma studio`.

> Always run `npx prisma ...` from inside `tracelink-api` **after** `npm install`. If you run it elsewhere, `npx` may download a different, much newer Prisma and fail with `CLI.COMMAND_MOVED`. This project uses Prisma **5.22**; `npx prisma --version` should show `prisma : 5.22.x`.

---

#### 8. Start everything (three terminals)

Open **three** terminal windows. Keep them open while you use the app.

##### Terminal 1: the API

```bash
cd C:\dev\TraceLink-Development\tracelink-api
node src/index.js
```

Expected output:

```
◇ injected env (2) from .env
TraceLink API listening on port 3000
```

(`npm start` also works and runs `prisma migrate deploy` before starting the API.)

Quick check: open http://localhost:3000/health in a browser. You should see `{"status":"ok"}`.

##### Terminal 2: the Worker

```bash
cd C:\dev\TraceLink-Development\tracelink-api
npm run worker
```

Expected output:

```
◇ injected env (2) from .env
Worker Service listening for jobs...
```

If either terminal fills with `getaddrinfo ENOTFOUND` or `ECONNREFUSED` lines, Redis is not reachable. See Troubleshooting.

##### Terminal 3: the Web app

```bash
cd C:\dev\TraceLink-Development\tracelink-web
npm run dev
```

Expected output includes `Local: http://localhost:5173/`. Open that address in your browser.

The web app talks to `http://localhost:3000/api` by default. Only if your API runs somewhere else, create `tracelink-web/.env` containing `VITE_API_BASE_URL=http://<host>:<port>/api` and restart `npm run dev`.

---

#### 9. Smoke test (confirm it all works)

1. Create a file called `tracelink-test.csv` anywhere (for example on your Desktop) with this content:

   ```
   URL
   https://example.com
   https://www.wikipedia.org
   example.org/
   https://EXAMPLE.com/
   not a url
   ftp://files.example.com/x
   https://httpbin.org/status/404
   https://httpbin.org/redirect/2
   ```

   (You can also open it in Excel and save as `.xlsx`; both formats work.)

2. In the web app, open **New Scan**, choose the file, and start the scan. You are taken to **Scan Results**.
3. Watch the Worker terminal. You should see lines like `Checking: https://example.com` and `Job 1 done`.
4. Expected results on the page:

   | Item | Expected |
   |------|----------|
   | Total URLs (rows in file) | 8 |
   | Scanned | 5 / 5 |
   | Not scanned | 2 invalid, 1 duplicate |
   | Row 5 (`https://EXAMPLE.com/`) | DUPLICATE, "Duplicate of row 2" |
   | Rows 6 and 7 | INVALID with a reason |
   | `httpbin.org/status/404` | BROKEN (HTTP 404) |
   | `httpbin.org/redirect/2` | OPERATIONAL, 2 redirects |

   Row numbers count the header as row 1. `httpbin.org` is a public test site that is sometimes slow or down; if those two rows show `TIMEOUT` or `NETWORK_ERROR` it is the website, not TraceLink.

5. Try the **search box** and the **status dropdown**, then **Export CSV** and **Export XLSX**. The file downloads with all rows (or only the filtered rows if a filter is active). The XLSX has a `Summary` sheet and a `Results` sheet.

If all of that works, your setup is correct.

---

#### 10. What the prototype does right now

Working:

- Upload a **CSV or XLSX** file of URLs (first column; optional header row such as `URL`, `Link`, `Website`)
- URL cleanup: bare domains get `https://`, invalid and duplicate rows are stored and labeled
- Start a scan; the Worker checks each URL (HTTP status, redirects, final URL, timeouts, network errors)
- View results, search by URL, filter by status
- Export results to CSV or XLSX (including invalid and duplicate rows, clearly labeled)

Not built yet (these pages are visual mock-ups): Overview, Reports, Analytics, Workspace, Manual Review, Support Queue. There is also **no login**: every batch is attributed to an auto-created development user (`dev@tracelink.local`). AI evaluation, page analysis, caching, workspaces and manual review are not implemented.

Limits: `.xls` (old Excel) files are rejected, uploads are capped at 10 MB, and each URL check times out after 10 seconds.

---

#### 11. Day-to-day use

##### Starting again later

1. Make sure PostgreSQL and Redis are running (Docker Desktop open, or Upstash database active).
2. Start the API, Worker and Web app in three terminals (Section 8).

##### After the API or Worker code changes

The API and Worker do not auto-reload. Stop (`Ctrl+C`) and start again. For auto-restart while developing you can run `node --watch src/index.js` and `node --watch src/worker.js`.

##### Getting updates from GitHub

```bash
cd C:\dev\TraceLink-Development
git pull
cd tracelink-api
npm install
npx prisma generate
npx prisma migrate deploy
cd ..\tracelink-web
npm install
```

Then restart the API, Worker and Web app. (If `npx prisma generate` fails with `EPERM`, stop the API and Worker first, because Windows locks the engine file while they run.)

##### Stopping

Press `Ctrl+C` in each of the three terminals. To stop the Docker containers: `docker stop tracelink-postgres tracelink-redis`. Start them again with `docker start tracelink-postgres tracelink-redis`.

##### Wiping data (start from a clean slate)

- **Database (all batches, URLs, scans):** from `tracelink-api`, run `npx prisma migrate reset` and answer `y`. This drops and recreates all tables.
- **Queue (stuck or leftover jobs):** stop the Worker first, then clear Redis: `docker exec -it tracelink-redis redis-cli FLUSHDB` (Docker), or run `FLUSHDB` in the Upstash console's CLI tab.

---

#### 12. macOS/Linux differences

- Use a normal terminal. Create `.env` with `nano .env` instead of `notepad .env`.
- Use `curl http://localhost:3000/health` to test the API (on Windows PowerShell use `curl.exe`, because `curl` is an alias for something else).
- Install PostgreSQL and Redis with Homebrew (`brew install postgresql@16 redis`, then `brew services start postgresql@16 redis`) or use the Docker commands above unchanged.
- Create the database with `createdb tracelink_sprint`. On many Mac/Linux setups the PostgreSQL user is your own username, with no password: `postgresql://YOUR_USERNAME@localhost:5432/tracelink_sprint?schema=public`.
- Replace `C:\dev\...` paths with your own, and `cd ..\tracelink-web` with `cd ../tracelink-web`.

---

#### 13. Troubleshooting

| What you see | Cause | Fix |
|--------------|-------|-----|
| `getaddrinfo ENOTFOUND xxx.upstash.io` (repeated forever) | The Upstash database was archived or deleted, or the URL in `.env` is old | Restore or create a database in the Upstash console, copy the new `rediss://` TCP URL into `REDIS_URL`, restart the API and Worker. Or switch to Docker Redis (Section 5A). |
| `connect ECONNREFUSED 127.0.0.1:6379` | Local Redis is not running | Start Docker Desktop, then `docker start tracelink-redis`. Confirm with `docker exec -it tracelink-redis redis-cli ping`. |
| `Environment variable not found: DATABASE_URL` | `.env` is missing, in the wrong folder, or named `.env.txt` | It must be `tracelink-api\.env`. See Section 6. |
| `P1000: Authentication failed` | Wrong PostgreSQL username or password in `DATABASE_URL` | Fix the credentials. Encode special characters in the password. |
| `P1001: Can't reach database server at localhost:5432` | PostgreSQL is not running or uses another port | Start the PostgreSQL service (Windows *Services* app) or `docker start tracelink-postgres`. |
| `P1003: Database ... does not exist` | You did not create `tracelink_sprint` | Create it (Section 4), or fix the name in `DATABASE_URL`. |
| `P3005: The database schema is not empty` | The database already has tables from an older version of the prototype | Use a new empty database, or run `npx prisma migrate reset` (this deletes the data). |
| `P2021: The table ... does not exist` (when uploading) | Migration was not applied | Run `npx prisma migrate deploy` in `tracelink-api`. |
| `Need to install the following packages: prisma@8...` then `CLI.COMMAND_MOVED` | `npx prisma` was run outside `tracelink-api`, or before `npm install` | `cd tracelink-api`, run `npm install`, then check `npx prisma --version` shows 5.22.x. |
| `npm error ENOENT ... package.json` | You are in the wrong folder (for example the repo root) | `cd tracelink-api` or `cd tracelink-web` first. |
| `Cannot find module '../helpers/isPropertyKey'` (or any `MODULE_NOT_FOUND` inside `node_modules`) | Corrupted `node_modules`, often from OneDrive/antivirus | Delete `node_modules` (`rmdir /s /q node_modules`), run `npm install` again. Move the project out of OneDrive. |
| `EPERM: operation not permitted, rename ... query_engine-windows.dll.node` during `prisma generate` | The API or Worker is still running and locking the file | Stop all Node processes, then run it again. |
| `EADDRINUSE: address already in use :::3000` | Another API instance (or program) is already on port 3000 | Close the other terminal, or find it with `netstat -ano \| findstr :3000` and end that process. |
| Scan starts but stays on **PROCESSING** forever | The Worker is not running, or it uses a different `REDIS_URL` | Start `npm run worker` and confirm it prints "Worker Service listening for jobs...". Both use the same `.env`. |
| Web page says **Failed to fetch** | The API is not running, or the front end points to the wrong address | Start the API, open `http://localhost:3000/health`. Check `VITE_API_BASE_URL` if you set it. |
| Vite error like "requires Node.js 20.19+ or 22.12+" | Node is too old | Install Node 22 LTS and reopen your terminal. |
| Upload says "Unsupported file type" | The file is `.xls` or another format | Save it as `.xlsx` or `.csv`. |
| Upload says "No URLs found" / "Could not read the uploaded file" | The first column is empty, or the file is corrupted | Put URLs in the first column. Re-save the file and try again. |
| Many rows `TIMEOUT` / `NETWORK_ERROR` | Your internet is blocked or slow, or the target sites are down | Check your connection and try other URLs. Timeouts are 10 s per URL. |
| API and Worker print a **huge wall of repeated errors** | One of the services (usually Redis) is unreachable and the Redis client keeps retrying | Fix Redis, then restart both processes. |

If you are stuck, copy the **first** error in the terminal (not the repeated ones) along with the command you ran and which folder you were in.

---

#### 14. Quick reference (cheat sheet)

```bash
# one-time setup
git clone https://github.com/rectorehan-max/TraceLink-Development.git
cd TraceLink-Development\tracelink-api
npm install
#   create .env with DATABASE_URL and REDIS_URL (Section 6)
npx prisma generate
npx prisma migrate deploy
cd ..\tracelink-web
npm install

# every time (3 terminals)
cd tracelink-api && node src/index.js      # Terminal 1: API on :3000
cd tracelink-api && npm run worker         # Terminal 2: Worker
cd tracelink-web && npm run dev            # Terminal 3: Web on :5173
```

See [Account lifecycle](#2026-12-08--d-02-account-lifecycle-account_lifecyclemd) for the D-02 API, data handling and isolated test instructions.


---

## 2026-11-22 · Backend local verification (BACKEND_LOCAL_TEST.md)

**Date** 2026-11-22 · **Source** `BACKEND_LOCAL_TEST.md`

**What changed** How to try the integrated backend on branch `20261122_Amiel_Backend-LocalVerification` (revision 85cc64f) with PowerShell and fixture data.

### TraceLink local backend verification

Use the 20261122_Amiel_Backend-LocalVerification branch to try the integrated backend. Its code matches revision 85cc64f. The examples use PowerShell 7 and fixture data.

#### Start the backend

1. Use a fresh PostgreSQL development database and a dedicated Redis instance or database for your test. The worker and API must share the same PostgreSQL and Redis configuration. Two teammates using different PostgreSQL databases should use separate Redis instances for TraceLink so their workers do not receive each other's jobs.
2. Set DATABASE_URL and REDIS_URL in the git-ignored tracelink-api/.env file. Use a PostgreSQL connection URL for the fresh database and a Redis TCP URL. Upstash uses the rediss:// connection URL.
3. From tracelink-api, run the setup below. In two terminals in that directory, run the API and the worker. The examples assume port 3000.

~~~powershell
npm.cmd ci
npx.cmd prisma generate
npx.cmd prisma migrate deploy
# First terminal
node src/index.js
# Second terminal
npm.cmd run worker
~~~

#### Run a signed-in scan

In a third terminal, create a local HTML fixture with enough text for Page Analysis. Leave it running while testing.

~~~powershell
node -e 'require("node:http").createServer((q,s)=>{s.setHeader("Content-Type","text/html");s.end("<title>TraceLink Test Page</title><h1>TraceLink</h1><p>"+"TraceLink is a local scan verification fixture. ".repeat(6)+"</p>");}).listen(8099,"127.0.0.1")'
~~~

Use a fourth terminal for requests. On a fresh database this registers an account, signs in, uploads a CSV with a second-column URL, and starts a scan.

~~~powershell
$base = 'http://127.0.0.1:3000'
Invoke-RestMethod "$base/health"

$account = @{
  fullName = 'Backend Tester'
  email = 'backend-test@example.test'
  password = 'fixture-password-22'
}
$login = @{ email = $account.email; password = $account.password }
$created = Invoke-RestMethod "$base/api/auth/register" -Method Post -ContentType 'application/json' -Body ($account | ConvertTo-Json)
$session = Invoke-RestMethod "$base/api/auth/login" -Method Post -ContentType 'application/json' -Body ($login | ConvertTo-Json)
$headers = @{ Authorization = "Bearer $($session.token)" }
Invoke-RestMethod "$base/api/auth/me" -Headers $headers

$sample = Join-Path $env:TEMP 'tracelink-local-qa.csv'
"Name,Page_URL`nFixture,http://127.0.0.1:8099/" | Set-Content -LiteralPath $sample
$batch = Invoke-RestMethod "$base/api/batches" -Method Post -Headers $headers -Form @{
  file = Get-Item -LiteralPath $sample
  targetKeyword = 'TraceLink'
}
$job = Invoke-RestMethod "$base/api/batches/$($batch.batchId)/scan" -Method Post -Headers $headers
Invoke-RestMethod "$base/api/jobs/$($job.jobId)" -Headers $headers
~~~

Repeat the final status request until the scan is COMPLETED. Then check history, diagnostics, details, and exports.

~~~powershell
$jobUrl = "$base/api/jobs/$($job.jobId)"
Invoke-RestMethod "$base/api/jobs?page=1&pageSize=20&status=COMPLETED" -Headers $headers
Invoke-RestMethod "$jobUrl/diagnostics" -Headers $headers
$results = Invoke-RestMethod "$jobUrl/results" -Headers $headers
Invoke-WebRequest "$jobUrl/export?format=csv" -Headers $headers -OutFile (Join-Path $env:TEMP 'tracelink-local-qa-export.csv')
Invoke-WebRequest "$jobUrl/export?format=xlsx" -Headers $headers -OutFile (Join-Path $env:TEMP 'tracelink-local-qa-export.xlsx')
~~~

To get the result ID in this fixture database, run the following query with your job ID in pgAdmin or psql.

~~~sql
SELECT scan_result_id, technical_status, cache_hit
FROM scan_result WHERE scan_job_id = 1;
~~~

Set resultId from the query output. The response should have an HTML analysis, a COMPLETED evaluation from provider mock, and the original technical status. Save a manual review and retrieve the details again. The effective status should be RESTRICTED and the original status should still be OPERATIONAL.

~~~powershell
$resultId = 1 # Replace with the scan_result_id above.
$resultUrl = "$base/api/results/$resultId"
Invoke-RestMethod $resultUrl -Headers $headers
$review = @{ decision = 'OVERRIDDEN'; overrideStatus = 'RESTRICTED'; reason = 'Local fixture verification' }
Invoke-RestMethod "$resultUrl/reviews" -Method Post -Headers $headers -ContentType 'application/json' -Body ($review | ConvertTo-Json)
Invoke-RestMethod $resultUrl -Headers $headers
~~~

#### Verify account, workspace and support boundaries

Use separate bearer tokens for the owner, a second account, and a support fixture. For JSON requests, use Invoke-RestMethod with the method, token header, application/json content type, and a body converted with ConvertTo-Json. The API paths below are relative to /api.

| Use case | Local checks |
| --- | --- |
| UC-01 Account | PATCH /auth/me with fullName. PATCH /auth/me/password with currentPassword and newPassword. Old sessions should get 401, and the new password should sign in. POST /auth/logout should revoke the current session. |
| UC-02 Batch URLs | Upload a matching XLSX and a CSV with a URL column after a metadata column. Check valid, duplicate, and invalid counts. An eligible HTML result with a target keyword should record a mock evaluation. |
| UC-03 Monitor Scan Jobs | GET /jobs with page and pageSize lists accessible jobs newest first. GET /jobs/{jobId} shows live completion counts. |
| UC-04 Inspect Scan Jobs | GET /jobs/{jobId}/diagnostics reports counts by failure type. POST /jobs/{jobId}/retry accepts a failed job. Repeated requests return the same successor. Rerun a successful batch within five minutes to see cache_hit become true. |
| UC-05 Review Results and Reports | GET /results/{resultId} shows findings and review history. POST /results/{resultId}/reviews saves a decision separately. Verify both export formats. |
| UC-06 Manage Workspace | POST /workspaces with name. Add a member using POST /workspaces/{workspaceId}/members with userId, or create an invitation at POST /workspaces/{workspaceId}/invitations with inviteeId and accept it using POST /workspace-invitations/accept with token and the invitee's session. Upload with workspaceId and verify member access. PUT /workspaces/{workspaceId}/results/{resultId}/assignment with assigneeId assigns a completed shared result. GET /review-assignments shows the assignee's work. Removing the membership should revoke access to the shared scan. |
| UC-07 System Operations | POST /support/tickets with subject and description. A fixture account with the internal SUPPORT role can GET /support/queue, PATCH /support/queue/{ticketId}/assignment with assigneeId, PATCH /support/queue/{ticketId}/resolution with resolution, and GET /operations/health. A regular account should receive 403 on the internal endpoints. |

To grant SUPPORT to a fixture account, first confirm you are connected to your disposable database. Replace the email below with the test support account.

~~~sql
SELECT current_database();
UPDATE "user" SET internal_role = 'SUPPORT' WHERE email = 'support-fixture@example.test';
~~~

#### Remaining work

Live AI evaluation and model selection, browser sign-in and workspace screens, email-based recovery and invitation delivery, and structured MongoDB logging remain open. The operations API gives aggregate database and queue counts. Worker heartbeat and independently reproduced live operations diagnostics remain open. Teammate verification and peer review are the next steps before merging.


---

## 2026-11-22 · MongoDB logging setup (MONGODB_SETUP.md)

**Date** 2026-11-22 · **Source** `MONGODB_SETUP.md`

**What changed** Connecting the API's logs to the team MongoDB cluster with a connection string from Rehan. No Atlas account needed.

### MongoDB Logging Setup (for teammates)

TraceLink writes its logs to MongoDB. You do **not** need a MongoDB or Atlas account. Rehan owns the cluster and gives you a connection string. This takes about 5 minutes.

#### Before you start

- Node.js **20.19 or newer** (check with `node -v`).
- You have already pulled the latest branch and run `npm install` inside `tracelink-api` (this installs the MongoDB driver).
- You received a line starting with `MONGODB_URI=` from Rehan in a **direct message**.

#### Steps

**1. Open `tracelink-api/.env`** (the file you already use for `DATABASE_URL` and `REDIS_URL`).

**2. Add these two lines at the bottom:**

```
MONGODB_URI=<paste the line Rehan sent you>
MONGODB_DB_NAME=tracelink_logs_yourname
```

- Paste the whole `MONGODB_URI=...` line exactly as Rehan sent it. Do not add spaces or quotes.
- Replace `yourname` with your own name, for example `tracelink_logs_amiel`. Every teammate uses the same cluster, so your own database name keeps your logs separate from everyone else's. (Your scan job numbers come from your own PostgreSQL, so they would overlap with other people's if you all shared one database name.)
- Save the file.

**3. Test the connection (optional but recommended):**

```bash
cd tracelink-api
node scripts/check-mongo.js
```

You should see:

```
Connected. Inserted test document ...
Test collection removed. MongoDB is ready.
```

**4. Restart the API and the worker** (stop both with Ctrl+C, then start them again):

```bash
node src/index.js
node src/worker.js
```

Restart is required. They only read `.env` when they start.

**5. Check that it works.** Sign in to the web app and run a scan. Logs are written to MongoDB automatically. If you want to look at the raw data before the log screen is built, ask Rehan, or install MongoDB Compass (free) and connect with your own `MONGODB_URI`.

#### If it does not work

| What you see | What to do |
|---|---|
| Console says `MongoDB logging is off` | `MONGODB_URI` is missing, empty, or has a typo in its name. Check step 2, then restart. |
| `Authentication failed` | The line was copied wrongly, often with a missing character or an extra space. Paste it again from the message. |
| `Server selection timed out` or `ECONNREFUSED` | Your network may be blocking the connection. Try another network, or tell Rehan. |
| `querySrv ECONNREFUSED` or `ENOTFOUND` | Your DNS cannot resolve the address. Try another network, or switch your DNS to 8.8.8.8. |
| `Cannot find module 'mongodb'` | Run `npm install` inside `tracelink-api`. |

#### Rules

- **Never commit or share your `MONGODB_URI`.** `.env` is already git-ignored. Do not paste the string into the group chat, screenshots, or the repo.
- If you do not need logs, you can leave `MONGODB_URI` out of `.env`. TraceLink still runs. It just does not record logs.
- If the string leaks or you lose it, tell Rehan. He will change the password and send a new one.


---

## 2026-11-24 · Backend roles plan (BACKEND_ROLES_PLAN.md)

**Date** 2026-11-24 · **Source** `BACKEND_ROLES_PLAN.md`

**What changed** Proposal for the internal roles (ADMIN, OPERATOR, SUPPORT). Updated 2026-11-26 when Phase 1 and health access shipped.

### TraceLink backend roles plan

Status: proposal for team review. Prepared 2026-11-24 against branch `20261122_Amiel_Backend-LocalVerification`.

Update 2026-11-26: Phase 1 items 1-2 and the health permission row are done in branches `20261124_Amiel_InternalRoles-Authorization` and `20261124_Amiel_InternalRoles-HealthAccess` (`InternalRole` enum with `ADMIN` and `OPERATOR`, `requireInternalRole`, `/operations/health` open to SUPPORT, ADMIN and OPERATOR). The frontend sidebar and demo accounts follow these roles. Phases 2-5 are not started.

#### Why this is needed

The paper defines five human actors and gives each its own use cases. The backend currently has one internal role, so three of those actors cannot be told apart or given separate permissions.

Sources used:

- Final Paper 3 (`TraceLink Final Paper 3 (1).docx`): fully dressed use cases UC-01 to UC-07 and the backlog role table.
- The seven activity diagrams shared on 2026-11-24.
- `TraceLink_User_Stories_Final.xlsx`, "All User Stories" sheet.

Two source caveats:

- The spreadsheet uses different story IDs from the paper (US-8.x, US-8A.x, US-11.x, US-12.x versus US-ADM, US-SUP, US-OPS). The team should align them.
- In the spreadsheet, most internal-actor stories are marked "New - proposed" with priority "TBD". Only US-6.3 and US-8.1 to US-8.3 are "Retained", and US-8.1 is the only "Must Have". This plan treats the stories quoted in the paper as the priority.

#### Actors and their use cases (from the paper)

| Actor | Use cases | Backend today |
| --- | --- | --- |
| SEO Specialist | UC-01, UC-02, UC-03, UC-05 | Regular account (`internalRole = USER`) |
| Workspace Owner / Team Administrator | UC-01, UC-03, UC-05, UC-06 | Regular account; ownership is a workspace role (`OWNER`) |
| System Administrator | UC-01, UC-04, UC-07 | No role. Nearest is `SUPPORT` |
| Operations / Support Staff | UC-01, UC-07 | `SUPPORT` |
| Project Team / Platform Operator | UC-01, UC-07 | No role. Nearest is `SUPPORT` |

UC-07 states that "internal roles are separated so support, administration, and platform operations are performed only by authorized personnel", and its activity diagram checks "Is the task permitted for the assigned role?" for each task.

SEO Specialist and Workspace Owner do not need new platform roles: the paper describes the Owner through workspace management, and the backend already models ownership per workspace.

#### What exists today

- `User.internalRole` enum: `USER`, `SUPPORT`.
- `requireSupport` (in `src/lib/accountSession.js`) guards four routes: `GET /support/queue`, `PATCH /support/queue/:id/assignment`, `PATCH /support/queue/:id/resolution`, `GET /operations/health`.
- `/auth/me` returns `internalRole` (added in this branch's frontend work).
- No activity or audit log table. No worker heartbeat. Job inspection, retry and diagnostics are limited to the caller's own and shared-workspace jobs.

#### Proposed changes

##### Phase 1: role model and authorization (foundation)

1. Extend the enum: `InternalRole { USER, SUPPORT, ADMIN, OPERATOR }`.
   - `SUPPORT` keeps its meaning (Operations / Support Staff), so existing data and routes keep working.
   - `ADMIN` = System Administrator, `OPERATOR` = Project Team / Platform Operator.
   - Migration only adds enum values; no data rewrite.
2. Replace `requireSupport` with `requireInternalRole(...roles)` and record denials (see Phase 2). Keep `requireSupport` as an alias of `requireInternalRole("SUPPORT")` during transition.
3. Return `internalRole` from `/auth/me`, register, login and profile responses (already done in this branch).
4. Provisioning stays outside the public API at first (the current guide sets roles with SQL). US-8.1 (manage user accounts and roles) moves it into the admin API in Phase 3.

Proposed route permissions for existing internal routes. The paper does not give a full matrix, so each row needs team confirmation:

| Route | SUPPORT | ADMIN | OPERATOR | Evidence |
| --- | --- | --- | --- | --- |
| Support queue: list, assign, resolve | Yes | Escalations only | No | UC-07 step 4 (escalation goes to the receiving role); US-SUP-08, US-SUP-10 |
| `GET /operations/health` | Yes | Yes | Yes | US-SUP-07 (service status), US-8.3 / US-8A.08 (admin monitoring), US-OPS-01, US-OPS-02 |

##### Phase 2: activity log (needed by almost every flow)

Every internal activity diagram ends with a recording step: UC-04 "Records the inspection action for traceability", UC-07 "Records the action or event for traceability", and denials "records the attempt". UC-02's report export also "records the export action". None of this can be built without a log.

Proposed table `activity_log`:

- `id`, `created_at`
- `actor_user_id` (nullable for failed sign-ins), `actor_internal_role`
- `action` (for example `auth.login_failed`, `access.denied`, `job.inspected`, `job.retried`, `ticket.escalated`, `report.exported`)
- `target_type`, `target_id`
- `outcome` (`allowed`, `denied`, `failed`)
- `details` (JSON, no secrets or page content)

Write points: failed and successful sign-ins, `requireInternalRole` denials, every Phase 3 to 5 action, and report export (closes the UC-02 gap).

##### Phase 3: System Administrator (UC-04 and UC-07 admin tasks)

UC-04 Inspect Scan Jobs, from its fully dressed table and activity diagram:

| Endpoint (ADMIN) | Purpose | Evidence |
| --- | --- | --- |
| `GET /admin/jobs?status=&search=&page=` | Search and select any scan job, platform-wide | UC-04 step 2; US-8A.06 |
| `GET /admin/jobs/:id` | Job status, failed URLs by type, cache state per result (fresh, stale, failed, unsuitable), queue and worker health | UC-04 steps 2-3; activity diagram "Displays the job status, failed URLs, worker and queue health, and cache state" |
| `POST /admin/jobs/:id/retry` | Retry an eligible failed job (reuses existing retry logic without the ownership filter) | UC-04 step 4; US-8A.07 |
| `POST /admin/results/:id/refresh` | Revalidate a stale or failed result, bypassing the cache; previous failure kept as history | UC-04 step 4 "Refresh Stale Results". New worker path needed |

UC-07 admin tasks:

| Endpoint (ADMIN) | Purpose | Evidence |
| --- | --- | --- |
| `GET /admin/users`, `PATCH /admin/users/:id` (status, internal role) | View and manage platform accounts and roles | US-ADM-01; US-8.1 (Must Have) |
| `GET /admin/activity-logs?type=&actor=&from=&to=&q=` | Searchable system and activity logs | US-ADM-05; US-8.2; UC-07 diagram "filters logs by keyword" |
| `GET /admin/security-events` (log filtered to auth events) | Repeated access failures | US-ADM-11; US-8A.01 |
| `DELETE /admin/users/:id/sessions` | Revoke compromised sessions (`AccountSession` already supports this) | US-8A.02; UC-07 diagram "revokes a session" |
| `POST /admin/integrity-checks`, `GET /admin/integrity-checks/:id` | Run and review stored-data integrity checks | US-ADM-09; US-6.3; US-8A.11 |

Integrity checks need definitions from the team. Candidates the schema allows: results without a URL or job, jobs stuck in PROCESSING past a threshold, completed jobs whose stored counts differ from their results, analyses without a result.

##### Phase 4: Operations / Support Staff

| Change (SUPPORT) | Purpose | Evidence |
| --- | --- | --- |
| Ticket escalation: `escalated_to_role`, `escalation_note`, `escalated_at`; `PATCH /support/queue/:id/escalation` | Escalate a verified incident to an admin or operator; escalation grants no extra permission to the sender | US-SUP-08; US-11.07; UC-07 step 4 |
| Keep resolve and assign as today | Close resolved cases | US-SUP-10; US-11.08 |
| Health read access (already allowed) | Check service status before treating an issue as individual | US-SUP-07 |

Other US-11.x stories (categories, notes, reopen, incidents) are "New - proposed / TBD" in the spreadsheet and are not in the paper. Leave them out until prioritized.

##### Phase 5: Project Team / Platform Operator

| Change (OPERATOR) | Purpose | Evidence |
| --- | --- | --- |
| Queue depth: already in `/operations/health` (`waiting`, `active`, `delayed`, `failed`) | Identify backlogs | US-OPS-01 |
| Worker heartbeat: worker writes a timestamp to Redis every N seconds; health reports workers seen recently | Detect unavailable workers | US-OPS-02. Also listed as open in the 2026-11-22 backend handoff |
| AI service availability: count evaluation `COMPLETED` and `FAILED` over a window, report last failure | Tell provider outages from TraceLink failures | US-OPS-05. Meaningful once a live evaluator replaces the mock |

US-12.x metrics stories (throughput, error-rate trends, cache hit rate, AI cost) are "New - proposed / TBD" and not in the paper. They would also be the evidence-based home for the "Analytics" screen, if the team wants it, as an operator view.

##### Phase 6: frontend follow-up (after Phases 1-2)

- Sidebar per actor, from the use case table above. Internal actors see UC-01 plus their UC-04 and UC-07 screens, not the SEO workflow.
- Admin screens for Phase 3, escalation in the support queue, operator health additions.
- Demo sign-in accounts updated to `ADMIN` and `OPERATOR` (`tracelink-api/scripts/seed-demo-actors.js`).

#### Testing

For each new or changed route: the allowed role succeeds; each other internal role and a regular user get 403; an unauthenticated request gets 401; and every allowed or denied action writes the expected `activity_log` row. Extend the existing local suites described in `BACKEND_LOCAL_TEST.md`.

#### Decisions needed from the team

1. Confirm the permission matrix in Phase 1, especially whether ADMIN can act on the support queue or only on escalations.
2. Can a person hold more than one internal role? The paper lists roles separately; one enum value per user is simpler.
3. Should Workspace Owners be blocked from uploading scans? UC-02 lists only the SEO Specialist, but the backend allows any account today.
4. Define the integrity checks for US-ADM-09.
5. Retention period for `activity_log`.
6. Which spreadsheet "New - proposed" stories, if any, enter scope, and the final story ID scheme.

#### Suggested order

Phase 1 and Phase 2 first, since every later phase depends on roles and logging. Then Phase 3 (UC-04 is a full use case with an activity diagram and no implementation), then Phases 4 and 5, then Phase 6.


---

## 2026-12-08 · D-01 Transactional email (TRANSACTIONAL_EMAIL_SETUP.md)

**Date** 2026-12-08 · **Source** `TRANSACTIONAL_EMAIL_SETUP.md`

**What changed** Resend email for password resets and workspace invitations, with mock and disabled modes, a reset cooldown and request limits.

### TraceLink Discrepancy 01

#### Local setup

1. Install Node.js 24, PostgreSQL and Redis. Create a disposable PostgreSQL database. Redis is for running the full API and scan queue. The email integration test mounts the account and workspace routers and needs only PostgreSQL.
2. In `tracelink-api`, run `npm ci`, copy `.env.example` to `.env`, and set `DATABASE_URL` and `REDIS_URL` to the local services. Run `npx prisma generate` and `npm run migrate`.
3. Run `npm start` in `tracelink-api`. In `tracelink-web`, run `npm ci` and `npm run dev -- --port 5175 --strictPort`. If the API address changes, set the frontend's `VITE_API_BASE_URL` to the API base including `/api`.
4. Use **Forgot Password** for an active test account. Open the reset link from the local API console, change the password, and confirm the old password and pre-reset session no longer work. Reusing the link should fail.
5. Sign in as a workspace owner and invite a second active test account. Switch to the invited account and open the link or enter the join code. Confirm replay fails and that an unrelated account cannot accept it. With `MAIL_PROVIDER=disabled`, the owner should still receive the manual join code.

Mock mode prints usable links and recipient addresses. Use disposable accounts and keep that console private. Production rejects explicit mock mode and defaults to disabled until configured.

#### Resend setup and live verification

- Set `MAIL_PROVIDER=resend` in the backend's ignored `.env`. Enter a **Sending access** key in `RESEND_API_KEY`. Restrict the key to the relevant verified domain when available. Keep the key local. [Resend API key permissions](https://resend.com/docs/api-reference/api-keys/create-api-key)
- For a test without a verified domain, use `MAIL_FROM="TraceLink <onboarding@resend.dev>"` and send both messages to the email address associated with the Resend account. For ordinary recipients, set `MAIL_FROM` to an address on an existing verified sending domain. Disable click tracking for the sending domain so security links remain direct. Use the actual public HTTPS frontend URL as `WEB_APP_URL` in production. [Resend test sender restriction](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain) · [Verified domains](https://resend.com/docs/dashboard/domains/introduction)
- Restart the API after changing its environment. Repeat the two flows above with the permitted mailbox as the reset recipient and invitee. Record Resend status and confirm both subjects appear in the inbox or spam folder. Provider API acceptance, a provider delivery event, and user inbox confirmation are separate evidence. Keep addresses, keys and token URLs out of screenshots and test reports.

#### Automated retest

Use a fresh, migrated, disposable local database. From `tracelink-api`, set `DATABASE_URL` in the shell to its connection URL and run:

```powershell
node --test test/transactional-email.test.js
```

The test uses the actual Express routes and PostgreSQL with simulated Resend responses. To submit two real messages via those routes, put the permitted mailbox in `TRACELINK_TEST_RECIPIENT` in local `.env` and run the same command with `TRACELINK_LIVE_TEST=1` set in the shell. Use a fresh database for that run as the recipient account is created by the test. The live test checks API acceptance. Use the running app and inbox for a manual link journey.

#### Frontend handoff for Kristoff

- Keep `/#/reset-password?token=…` accessible before sign-in and submit the token with the new password only after explicit user action. Display the same reset request confirmation for all syntactically valid addresses. After a successful reset, clear local authentication state and ask the user to sign in.
- Keep `/#/workspaces?invite=…` available after sign-in with the invited account. Preserve manual code entry. Invitation creation still returns `{ invitation, token, emailed }`. In Resend mode, `emailed: true` means the provider accepted the request. Use the existing manual-code fallback for `false`. Prefer “Email submitted” for the success label and handle the existing JSON error shape for rate-limited requests.
- Keep raw token URLs out of analytics and error reporting. Keep existing fragments intact when sending users through sign-in.

#### Operational behavior

Reset links expire after 30 minutes and invitation codes after 24 hours. Only hashes are stored by TraceLink. Reset requests have a database-backed two-minute account cooldown and a per-process IP budget. Confirmation attempts are limited by IP. Invitation creation and acceptance are limited per authenticated account per process. Use a shared gateway rate limiter on multi-instance deployments and configure proxy IP handling for the actual network topology. The code does not trust client-supplied forwarded IP headers by default.

Resend calls time out after five seconds. There is no automatic retry when the provider outcome is uncertain. For a reset, wait two minutes and request a new link. For an invitation, the owner can share the existing manual code or revoke the pending invitation and issue another. The reset route sends its generic response before awaiting the provider. Delivery is best effort and an API process restart can interrupt an in-flight send. Provider failures are recorded as sanitized system events when logging is enabled.


---

## 2026-12-08 · D-02 Account lifecycle (ACCOUNT_LIFECYCLE.md)

**Date** 2026-12-08 · **Source** `ACCOUNT_LIFECYCLE.md`

**What changed** Archive, admin-assisted restore and de-identified closure. Password confirmation for admin actions. Sessions, reset links and invitations revoked.

### Discrepancy 02 — Account Lifecycle

#### API handoff for Kristoff

Paths below are relative to `/api`. Send the current session as a bearer token and use JSON request bodies. Treat passwords as ephemeral input.

| Endpoint | Request | Success |
| --- | --- | --- |
| `POST /auth/me/archive` | `{ "password": "…" }` | 204. Clear local authentication. An administrator can restore the account. |
| `DELETE /auth/me` | `{ "confirm": "DELETE", "password": "…" }` | 204. Clear local authentication. The account is permanently ineligible for restoration. |
| `PATCH /admin/users/:userId` | `{ "accountStatus": "ACTIVE", "password": "…" }` to restore. Role and other status edits also require the administrator's password. | 200 with `{ user }`. Target status or role changes invalidate its existing credentials. |
| `POST /workspaces/:workspaceId/transfer` | `{ "userId": 42, "password": "…" }` | 200 with `{ workspaceId, ownerId, formerOwnerRole: "MEMBER" }`. The target must be an active member. Transfer can also resolve ownership of an archived workspace. |

Display the backend's error message and handle `409` codes `TRANSFER_OWNERSHIP_REQUIRED`, `LAST_ACTIVE_ADMIN`, `ACTIVE_SCAN`, `ACTIVE_SUPPORT_ASSIGNMENT`, and `ACCOUNT_DELETED`. The transfer response for the blocker includes up to 25 workspace IDs and names. After transfer, retry the requested lifecycle action. Preserve the form on an incorrect-password response (401), and clear stale authentication when the response requests a new sign-in. The confirmation limit is 10 attempts per account per minute per API process (429 with `Retry-After`). Admin-only requests also enforce the active platform administrator role. Use `GET /admin/users?status=ARCHIVED` for discovery. Deleted accounts may be listed for history.

#### State and data

- Archiving preserves the profile, password and workspace memberships. Restore enables a fresh login with the existing credentials. It does not re-enable old sessions, reset links, pending invitations, or released review assignments.
- Closing replaces the name and email, disables the password and email verification, and clears the internal role. The stable account ID remains for historical references. New registration reserves the tombstone domain. A fresh registration using the former email creates a distinct account.
- Shared workspace ownership must be transferred before deactivation. Closure removes ordinary memberships and archives any remaining solo workspaces in place, keeping the owner reference. Personal batches, historical scan results, reviews, tickets and other retained records remain available for policy review as applicable. The account state and status timestamp record when closure occurred. Free-text records, provider logs, old backups and copies elsewhere can still contain personal information.
- Active scan jobs initiated by the account block deactivation. Closing also checks active jobs in its remaining owned workspaces. Current review assignments are released for reassignment. Open support assignments must be resolved or reassigned. Historical review decisions retain attribution.
- D-02 adds no retention duration, scheduled purge, or permanent record-disposal workflow. Policy, terms, backup disposition and eventual permanent disposal require professional review. The existing application-wide MongoDB log settings are separate from account disposal.

#### Transaction and query design

The protected API writes share a PostgreSQL transaction advisory lock across API instances. They recheck the acting session and applicable authorization inside the transaction. Closure locks the account row in the same order as the existing login and reset flows, and verifies the password hash still matches the one used for confirmation. Admin role/status changes, transfer, membership and invitation creation or acceptance, scan start/retry, and assignment creation participate in the lock. Database clients that bypass these routes must coordinate writes before managing production accounts.

Active-admin, active-job, and active-support checks select a single ID. Ownership lists are capped and use existence predicates against membership indexes. Revocation and reassignment cleanup are set-based updates. The migration adds indexes for active administrators, initiator/status lookup, and invitee revocation. Sequential plans may be cheaper on small tables. The global lock favors simple cross-entity correctness and serializes unrelated protected writes. More granular locking or serializable retries would require benchmarking and a verified lock order. No production throughput claim is made.

Existing MongoDB security logging records transition, denial and ownership events when enabled. Resend lifecycle and transfer messages are best effort after commit. Provider acceptance indicates submission. An email failure cannot roll back a committed state change. No password or token goes into a lifecycle email.

#### Run the isolated tests

From `tracelink-api`, install with `npm ci`, create a fresh disposable local PostgreSQL database named `tracelink_d02_test`, and set `DATABASE_URL` to it. Keep the test database separate from all actual data. Redis and MongoDB are unnecessary for these tests.

```powershell
$env:DATABASE_URL = "postgresql://USER:PASSWORD@127.0.0.1:5432/tracelink_d02_test"
$env:TRACELINK_LIVE_TEST = "0"
npx prisma generate
npm run migrate
node --test test/transactional-email.test.js test/account-lifecycle.test.js
```

Use a fresh database on repeat runs. Tests create fixture accounts and assert that concurrent administrator archives leave one active administrator. The stub emulates Resend responses and never calls the real provider. See `TRANSACTIONAL_EMAIL_SETUP.md` for D-01 live provider and manual browser acceptance steps.

#### Verification on 2026-12-08

- Prisma Client 5.22 generated successfully. All 18 migrations applied to fresh PostgreSQL 16.16.
- Both Node test suites passed. The lifecycle suite covered incorrect credentials, blocked and successful workspace transfer, active scans and support assignments, released review assignments, invalidated sessions and reset links, authorized restoration and rejected deleted-account restoration, preserved records, concurrent closure, competing administrator archives, scan submission racing archive, and ownership transfer racing the recipient's archive.
- The D-01 suite passed simulated Resend reset and invitation delivery, concurrent reset-token consumption, session revocation, invitation authorization and replay rejection, throttling, provider rejection and timeout. The unknown-message check now uses an unrecognized kind because ownership notices are enabled in D-02.
- With 10,000 synthetic accounts and scan jobs added inside a rolled-back PostgreSQL test transaction, both existence probes used their new indexes. The active-administrator probe executed in 0.038 ms with three shared buffer hits. The active-scan-by-initiator probe for an absent initiator executed in 0.036 ms with two hits. These are single cached SQL executions on local fixtures. End-to-end throughput, invitation cleanup and competing lock designs were unmeasured.
- Resend and the queue were simulated. Browser acceptance, live email delivery, MongoDB persistence, worker execution and production load were outside this verification.


---

## 2026-12-08 · D-03 Scan authorization (SCAN_AUTHORIZATION.md)

**Date** 2026-12-08 · **Source** `SCAN_AUTHORIZATION.md`

**What changed** Scan, result, export, review and cache routes limited to active SEO accounts with personal or workspace access. Scan writes serialized with account and workspace changes.

### TraceLink D-03 · Scan Authorization

Decision and evidence record, revision 1.0 · 2026-12-08 · Amiel, backend. Kristoff owns the UI handoff below.

#### Baseline and scope

The isolated checkout was extracted from the workspace copy of `TraceLink-20261208_Amiel_Discrepancy02-AccountLifecycle.zip`. The copy has 343,473 bytes, 125 ZIP entries, a clean ZIP CRC check, and SHA-256 `5721932e9ddb8d159e7c7c3ff1cc22c56973b6f8c4a7384b926591466fd5cf4d`. All 125 files matched the prior local D-02 checkout byte for byte. The prior chat recorded the same filename, entry count and rounded size for the uploaded checkpoint. The remote attachment was unavailable for an independent hash comparison. This record builds on [D-01 transactional email](#2026-12-08--d-01-transactional-email-transactional_email_setupmd), [D-02 account lifecycle](#2026-12-08--d-02-account-lifecycle-account_lifecyclemd), and the [cumulative changelog](#cumulative-changelog-changelogmd). Those records describe their own acceptance evidence.

D-03 applies hybrid role, attribute and relationship authorization. The platform role controls access to SEO routes. Workspace roles and ownership relationships control which records and actions are available. Account and workspace lifecycle state further constrain writes. Platform and workspace `ADMIN` are distinct roles.

#### Effective role and action matrix

Every column assumes a valid session for an active account. Personal actions require the caller's personal ownership. Workspace actions require current membership for the specified resource's workspace. Workspace OWNER, ADMIN and MEMBER columns assume platform `USER`.

| Action | Personal USER | OWNER | Workspace ADMIN | MEMBER | Platform ADMIN | OPERATOR | SUPPORT |
|---|---|---|---|---|---|---|---|
| Upload, start, retry | Own | Yes | Yes | Yes | 403 | 403 | 403 |
| Saved batches, job history, progress, SEO diagnostics | Own | Yes | Yes | Yes | 403 | 403 | 403 |
| Result list/detail, CSV/XLSX export, review history | Own | Yes | Yes | Yes | 403 | 403 | 403 |
| Submit a manual review | Own | Yes | Yes | Yes | 403 | 403 | 403 |
| List cache or mark scoped entries stale | Own | Yes | Yes | Yes | 403 | 403 | 403 |
| Read own review assignments in current workspaces | N/A | Yes | Yes | Yes | 403 | 403 | 403 |
| Create, replace or remove a workspace review assignment | N/A | Yes | Yes | 403 | 403 | 403 | 403 |
| Create a workspace | Yes | Yes | Yes | Yes | 403 | 403 | 403 |
| Internal job listing and job diagnostics | 403 | 403 | 403 | 403 | Yes | 403 | 403 |

Assignment targets must belong to that workspace and have completed URL processing. Assignees must be active SEO members. Personal job scope preserves the D-02 condition that the account uploaded the personal batch and initiated the job. Ordinary SEO history, cache, review history and exports stay visible in authorized archived workspaces. Archived writes return 409 for a caller with the required role and scope. Workspaces with a queued or processing scan must drain before archive succeeds.

Existing internal account management and integrity endpoints retain the platform ADMIN guard. Existing operations health, log visibility, support queues and escalations keep their existing role-specific guards. Existing workspace administration routes retain their owner/member checks, so a role change does not strand a legacy owner who must transfer ownership. Scan permissions remain governed by the table above even if an internal account retains a legacy membership.

#### Implementation paths and before/after flow

Paths below are relative to `tracelink-api`. D-02 line numbers refer to the input archive. D-03 line numbers refer to this checkpoint.

| Area | D-02 flow | D-03 flow |
|---|---|---|
| Authentication and policy | `src/lib/accountSession.js:14` resolved an active bearer account. Scan routes usually stopped at authentication plus resource lookup. | `src/lib/scanAuthorization.js:12–76` adds a deny-by-default SEO gate, scoped Prisma predicates and workspace action checks. The D-02 session middleware still runs first. |
| Upload and saved batches | `src/routes/batches.js:18,92,177` parsed uploads, looked up membership and archive status in the upload transaction, and built a separate saved-batch scope filter. | `src/routes/batches.js:20,92,169` gates before multipart parsing, then checks account, session, role, membership and archive state in the D-02 transaction before inserting. Saved batches use `batchScope`. Existing file formats, normalization, row classification and duplicate links carry forward. |
| Scan start and retry | `src/routes/scan.js:171,198` used the D-02 lock for job insertion. Retry checked failure state and archive status before the write transaction and also rechecked scope in the transaction. | `src/routes/scan.js:160,184` rechecks role, session and scope under the same lock as membership removal, role changes and archive. Retry locks the batch row and checks the current source state and existing retry inside the transaction. |
| History, user diagnostics, results and exports | `src/routes/scan.js:239,299,370,431,455,578` applied personal/workspace job filters with no platform SEO guard. | `src/routes/scan.js:214,274,345,406,430,567` gates all ordinary paths and uses a shared job predicate. CSV and XLSX keep their filters, MIME types and attachment names. Internal routes at lines 359 and 398 keep the explicit ADMIN guard and aggregate diagnostics. |
| Reviews | `src/routes/scan.js:519–573` scoped the result in middleware and created a review later, with no archived-workspace check. | `src/routes/scan.js:494–560` uses the shared job scope on both paths and checks scope, archive state and the result's processing state in the write transaction. Reviews still append a separate record. |
| Cache | `src/routes/cache.js:25,61,150` resolved read scope, then selected and updated fresh rows in separate calls. Archive state did not constrain invalidation. | `src/routes/cache.js:27,54,148` uses shared scope checks, scopes pagination cursors, selects authorized fresh rows and checks archive state before updating in one transaction. `src/lib/scanCache.js:165` skips automatic cache refresh for legacy in-flight outcomes in an archived workspace. |
| Workspace state and members | `src/routes/workspaces.js:192,203,246` changed member roles or removed members outside the lifecycle lock. Archive could succeed during a scan. | `src/routes/workspaces.js:191–222,260–299` serializes membership changes with scan writes and rechecks active ownership. Archive refuses queued or processing scans using the same lock. Creation at line 45 is restricted to SEO users. |
| Assignments | `src/routes/workspaces.js:371–436` checked assignments in middleware, rechecked assignment creation in a transaction and deleted assignments separately. | `src/routes/workspaces.js:398–475` checks the manager, workspace, result and assignee as applicable in the same write transaction. The assignment list includes only the caller's assignments in current memberships. |

##### Write ordering and side effects

1. Authenticate the bearer session and apply the platform gate before ordinary resource lookup. Validate input outside the transaction where practical.
2. Acquire the existing PostgreSQL transaction advisory lock `(1845087321, 2)` in `src/lib/accountLifecycle.js:10`. Lock the actor row and re-read active account, unexpired session and current platform role. Account archival, platform role updates, workspace archive, transfer, invite acceptance and membership mutations use the same advisory lock. The upload retains its 30-second transaction timeout.
3. Resolve scope using the database. Workspace ID lookups use a composite membership key. Job and result scopes follow the batch relationship. Apply the workspace action and status rules only after a matching scope is established. Retry takes the existing batch-row lock after the lifecycle and actor locks.
4. Write and commit while holding the locks. A removal committed first makes the scan return 404 with no new job or queue task. If a scan commits first, the submission remains valid. A subsequently removed member loses API access to the workspace history, and existing authorized members can still see the job.
5. After commit, `submitScan` reuses eligible cached outcomes for a normal start and enqueues remaining URLs. Retry checks URLs again. An enqueue error marks the job failed and returns 503 with its ID. Repeated authorized retries return the same retry job when already created. The D-02 worker serializes completion on the batch row, and the archive check sees the committed QUEUED/PROCESSING job until completion. A legacy job already active in an archived workspace can finish recording results while the cache remains unchanged.

The advisory lock is global. Database write contention can affect unrelated workspaces, especially during large uploads. Scanning and export generation run outside that lock. The database transaction and Redis enqueue are separate effects and preserve the existing crash window after commit. The API makes its read authorization decision from current request/session and scope queries. A response already authorized and in progress can complete while access is revoked.

##### Data structures, cost and alternatives

- Platform role equality and checks over at most three workspace roles have fixed cost. The Prisma predicate objects express scope in SQL instead of loading membership lists into application memory. Indexed point lookups normally traverse a B-tree in logarithmic time plus matching-row work. Join plans, history counts, sorting and filtered exports depend on cardinalities and selectivity. The measured lookup below covers one authorization lookup.
- Cache invalidation deduplicates at most 200 submitted IDs with a JavaScript `Set`. Local processing has expected O(k) time and O(k) space for k submitted IDs. Upload row normalization and duplicate tracking continue to use the existing maps and scale with the number of parsed rows and total URL text length. Archive and job locking use existing primary, foreign-key lookup and scan-status indexes. D-03 adds no schema changes, migrations, dependencies or permission cache.
- Platform RBAC alone would give a role the same rights across resources. Relationship checks alone would let internal staff with old memberships use SEO routes. Attributes alone would distribute action and role policy across route handlers. The approved hybrid applies each where useful and retains separate platform and workspace role fields.
- A Redis permission cache or token-embedded authorization would require revocation and invalidation rules. Database-backed checks reuse D-02’s revocation mechanism. A policy engine and per-workspace lock design were considered conceptually. The existing lock was adopted because transfers, account lifecycle and workspace transitions already coordinate through it. These alternatives were discussed and were never benchmarked.

#### API contract and examples

All paths below are relative to `/api` and take `Authorization: Bearer <session>`. Success payloads keep the existing field names. Invalid IDs or bodies generally produce 400. Missing, revoked and inactive sessions produce 401. Platform role denials return `403 {"error":"SEO user access required"}` before scoped lookup. Scoped missing and out-of-scope IDs share 404. Assignments by regular workspace members get 403 at the workspace role check. A valid write to an accessible archived workspace returns 409 with a read-only error. For invalid review or assignment bodies, validation can produce 400 before the scoped write check.

| Request | Success | Notes |
|---|---|---|
| `POST /batches` with multipart `file`, optional `workspaceId` and `targetKeyword` | 201, `batchId`, workspace and URL counts | Omit `workspaceId` for Personal. |
| `GET /batches/saved` | 200, `{batches}` | Scoped, unscanned and with eligible rows. |
| `POST /batches/42/scan` | 202, `{jobId,batchId,totalUrls,status}` | 400 when no eligible URLs. Queue failure returns 503 with `jobId`. |
| `POST /jobs/51/retry` | 202 or 200, same submission fields plus `retryOfJobId` | 200 returns an existing retry. Source must be failed. |
| `GET /jobs`, `GET /jobs/51`, `GET /jobs/51/diagnostics` | 200 | List pagination, progress and aggregate diagnostics respectively. |
| `GET /jobs/51/results`, `GET /jobs/51/export?format=xlsx` | 200, results JSON or downloadable report | Existing filters and CSV/XLSX choices. |
| `GET /results/18`, `GET /results/18/reviews` | 200 | Result detail and review history. A pending result’s review history responds 409. |
| `POST /results/18/reviews` with `{"decision":"CONFIRMED","reason":"Checked manually"}` | 201, manual review record | Overrides use `decision: OVERRIDDEN` and an allowed `overrideStatus`. |
| `GET /cache?workspaceId=7&state=all` | 200, records, counts and cursor | Omit `workspaceId` for Personal. Foreign or nonexistent cursor returns 404. |
| `POST /cache/stale` with `{"recordIds":[9,11]}` | 200, `{updated}` | Ignores out-of-scope and already-stale IDs. If no fresh records match, returns 404. If any matching fresh entry is archived, returns 409 and changes none in the request. |
| `PUT /workspaces/7/results/18/assignment` with `{"assigneeId":31}` | 200, `{assignment}` | Result belongs to workspace 7 and assignee is an active SEO member. |
| `DELETE /workspaces/7/results/18/assignment` | 204 | 404 if no assignment exists. |
| `GET /review-assignments` | 200, `{assignments}` | Scoped to caller and current member workspaces. |
| `GET /admin/jobs`, `GET /admin/jobs/51/diagnostics` | 200 for platform ADMIN | Existing aggregate inspection. |
| `POST /workspaces/7/archive` | 200, workspace | 409 while queued or processing scan work exists. |

Example scoped upload and submission in PowerShell. Substitute the batch ID from the upload response.

```powershell
curl.exe -H "Authorization: Bearer $env:TRACE_TOKEN" -F "file=@batch.csv" -F "workspaceId=7" http://127.0.0.1:3000/api/batches
curl.exe -X POST -H "Authorization: Bearer $env:TRACE_TOKEN" http://127.0.0.1:3000/api/batches/42/scan
curl.exe -H "Authorization: Bearer $env:TRACE_TOKEN" "http://127.0.0.1:3000/api/jobs/51/export?format=csv" -o report.csv
```

#### Requirements, UCFD, UCD and paper revisions

Cross-reference the paper's fully dressed use cases and Appendix E granular use cases. The SRS identifiers below are those cited in the D-02 implementation comments. Where the paper describes additional internal capabilities, retain them as staged requirements.

| Reference | D-03 evidence and document revision |
|---|---|
| UC-02 Manage Batch URLs · US-SEO-05/08 · SRS FR-4.1 | Upload, save and scan use the platform `USER` gate and personal/workspace scope. In the UCFD actors and preconditions, include SEO users holding an owner, administrator or member role. Show the 401/403/404/409 branches before batch persistence and queueing. |
| UC-03 Monitor Scan Jobs · US-SEO-12 | Job history, progress and ordinary diagnostics use the same personal/workspace relationships as scan submission. In the UCFD add scoped historical read access after archive and loss of access after membership removal. |
| UC-04 Inspect Scan Jobs | Retain platform ADMIN as the internal inspection actor. Show implemented read-only job listing and diagnostics in the UCFD. Place administrator revalidation and wider per-URL cache inspection in the D-04 remaining work. |
| UC-05 Review Scan Results and Reports · US-SEO-14/15 | Ordinary results, detailed reads and exports are available to authorized SEO users. The fully dressed table lists System Administrator among UC-05 actors. Revise that entry to show the explicit UC-04 inspection path. Add manual review and export checks, archived history visibility and the 409 for review mutations. |
| UC-06 Manage Workspace · SRS FR-2.3/2.4/2.6 | Document roles per workspace, the member-default rule for SEO actions, current-membership revocation, owner/admin assignment rules and the scan-drain prerequisite for archive. The granular use-case material lists internal actors for workspace management. Describe product workspace creation as an SEO capability and document any legacy memberships separately. D-07 owns configurable permissions. |
| Granular UCD, architecture and SRS matrix | Model SEO Specialist as the platform actor and workspace Owner/Admin/Member as context on shared resources. Isolate Administrator diagnostics and existing support/operations actions. Add the platform-role × workspace-role × resource-state matrix to the SRS. Show Express routes calling the policy module and Prisma/PostgreSQL, with Redis enqueue after commit. ERD relationships and schema carry forward. Add the direct API and concurrency cases to the verification appendix. |

#### Local verification evidence

Windows, Node 24.20.0, Prisma 5.22.0 and PostgreSQL 16.16. Each suite used a fresh loopback database, with all 18 migrations applied. Mail was simulated for D-01 and D-02. D-03 used a queue double and synthetic outcomes. No worker contacted a website or AI provider.

| Suite | Observed result | Coverage |
|---|---|---|
| `test/scan-authorization.test.js` | 8 passed, 0 failed, including the parent test and 7 named subtests. Node reported 7,382.4 ms for the final run. | Internal role denial across 18 ordinary method/path pairs per role, ADMIN-only diagnostics, support guard, personal and workspace isolation, every workspace role starting scans, saved batches, CSV/XLSX, reviews and assignments, queue rejection and concurrent retry deduplication, archive/restore and mixed cache atomicity, cross-scope cursors, archived account denial, legacy in-flight completion and both orderings of removal vs submission. |
| `test/account-lifecycle.test.js` | 1 passed, 0 failed. Node reported 6,400.1 ms. | Unmodified D-02 regression exercises lifecycle, account/session and assignment behavior, ownership protections and concurrency. |
| `test/transactional-email.test.js` | 1 passed, 0 failed. Node reported 8,547.1 ms. | Unmodified D-01 regression exercises simulated Resend delivery, reset and invitation flow, and provider failure handling. |

In the removal-first test, a PostgreSQL row lock makes the removal request hold the lifecycle advisory lock before the scan request is launched. The result is a successful removal, scan 404, zero jobs for the batch and no new queue tasks. In the submit-first test, the queue callback pauses the scan request after commit. Removal completes while submission is still returning. The scan responds 202 with one task, while the removed member's subsequent history request returns 404. The baseline gaps and alternative designs above are source inspections and design analysis.

##### Reproduction

From `tracelink-api`, install the dependencies from the lockfile and use freshly created disposable PostgreSQL databases on loopback. Replace the example connection username/port with the local test instance. Never use shared or production data for these tests.

```powershell
npm ci
$env:TRACELINK_LIVE_TEST = '0'
$env:DATABASE_URL = 'postgresql://postgres@127.0.0.1:55484/tracelink_d03_test'
npx prisma generate
npx prisma migrate deploy
node --test test/scan-authorization.test.js

$env:DATABASE_URL = 'postgresql://postgres@127.0.0.1:55484/tracelink_d02_test_d03'
npx prisma migrate deploy
node --test test/account-lifecycle.test.js

$env:DATABASE_URL = 'postgresql://postgres@127.0.0.1:55484/tracelink_d01_test_d03'
npx prisma migrate deploy
node --test test/transactional-email.test.js
```

For the lookup plan, point `DATABASE_URL` at the disposable D-03 database after the suite and run `psql -X -v ON_ERROR_STOP=1 -d "$env:DATABASE_URL" -f test/scan-authorization-plan.sql`. The script adds 20,000 synthetic membership rows in a rolled-back transaction. At 20,005 total rows, a representative workspace/user lookup joined to workspace status used `workspace_member_user_id_idx` with a workspace-ID filter, and `workspace_pkey` for the workspace lookup. It returned one row, with five shared buffer hits, 0.325 ms planning and 0.053 ms execution. The measurements are for one local SQL plan. Full API latency, end-to-end scanning, production plans, sustained contention and live Redis delivery remain unmeasured.

#### Kristoff’s UI handoff

- Use the authenticated platform role in routing, including deep links into New Scan, Scan History, Scan Results, Reports, Manual Review and Fresh Links. Keep the internal admin job views on the `/admin/jobs` API calls in `tracelink-web/src/services/api.js`. Allow active SEO members to upload and start in current active workspaces even when they lack management privileges.
- Use workspace status to disable upload, scan, retry, review submission, mark-stale and assignment controls for archived workspaces. Keep historical result, review, cache and export views reachable. Display the server's 409 when archiving a workspace with a running scan. Reload the workspace options on a scoped 404 after membership changes.
- Only show assignment controls to workspace OWNER/ADMIN. An assignee can become ineligible before submission. Handle the response with a refreshed member list. Show the archived state on retained assignments.
- Preserve the D-02 password-confirmation and account-closure copy follow-ups documented in [ACCOUNT_LIFECYCLE.md](#2026-12-08--d-02-account-lifecycle-account_lifecyclemd). Browser acceptance and patching these screens belong to the UI handoff.

#### Remaining work and revision history

D-04 owns internal revalidation. D-07 owns configurable workspace member permissions. Legacy assignment rows can remain after a workspace membership removal and are filtered from the former member's list while membership is absent. Membership administration and invitation UI remain D-02/D-07 integration points. Future capacity evaluation should measure lifecycle lock contention and the database-to-queue crash window if production reliability requirements warrant an outbox.

| Revision | Change |
|---|---|
| 1.0 · 2026-12-08 | Recorded baseline, implemented policy and transaction flow, paper traceability, API and UI handoff, final direct API tests, regression results and synthetic query plan. |


---

## 2026-12-08 · D-04 Retry and stale-result revalidation (CACHE_REVALIDATION.md)

**Date** 2026-12-08 · **Source** `CACHE_REVALIDATION.md`

**What changed** Admin-only retry and scoped revalidation with a preview of eligible rows. Cache-first execution and bounded retries.

### TraceLink D-04 · Administrator retry and stale-result revalidation

December 8, 2026 · Backend implementation and fixture verification by Amiel. Kristoff owns frontend integration.

#### Baseline and requirements

Implementation starts from the exact D-03 ZIP, SHA-256 `d9d186200cdcd1324277b638a4040ad1c0f43f3c200627843b7334cf56b8bd80`. The ZIP was extracted into an isolated local copy. The earlier changelog entries, migrations, lockfiles and D-01/D-02/D-03 milestone records remain in this checkpoint. Account retention and privacy policy remain pending professional consultation. The application has no new automatic purge.

Reviewed the labeled paper and team-review extracts (UC-02, UC-04, UC-05 and the respective activity and fully dressed use cases), the corrected UC-04 activity diagram and use-case diagram, SRS v0.2 text in `merge_s.txt`, the implementation handover, and D-03 repository records. The sources describe batch preparation, cache freshness, explicit internal inspection and retry, and preservation of automated and manual findings. The SRS's five-minute cache description differs from D-03 code, which defaults to 168 hours. This change keeps the observed code's configurable default.

| Area | Observed in the D-03 baseline | D-04 implementation |
| --- | --- | --- |
| UC-02 batch processing | Upload normalized URLs and flagged invalid and duplicate rows. API called `findReusable` before enqueue. Worker independently checked the cache for ordinary tasks and could reuse analysis while evaluating a different keyword. | Retains both lookup points. New uploads distinguish trailing slashes in non-root paths. Reuse checks the stored normalized URL, current criteria version and evaluator provenance. |
| UC-04 job inspection | ADMIN listed jobs and opened diagnostics. SEO could retry a failed job. Retry queued every processable URL and bypassed worker cache. | ADMIN can inspect eligibility, retry failed jobs, and refresh terminal jobs in the explicit internal API. SEO has scoped eligibility and refresh endpoints and keeps the failed-job retry endpoint. |
| UC-05 results and reports | Individual reviews were linked to automated results. The cache page could mark entries stale for a later scan. | Authorized users can schedule stale revalidation directly. Source results, reviews, assignments and exports stay attached to the source job. Follow-up results and exports identify processable rows excluded from the follow-up as `NOT_SELECTED`. |
| Freshness and identity | One cache record per `scopeKey + sha256(normalizedUrl)`. Operational status, freshness state and expiry filtered reuse. Evaluation matched provider, model and case-folded keyword, with no explicit rubric version. | Keeps the indexed identity and uses exact trimmed keyword plus provider and model identity that includes the rubric revision. A valid technical and structural snapshot can still supply inputs for evaluation when only the evaluation identity differs. |

#### Eligibility, HTTP contract and history

All paths are under `/api`. Use existing session authentication.

| Operation | SEO with current scope access | Platform ADMIN |
| --- | --- | --- |
| Preview eligibility | `GET /jobs/:jobId/revalidation` | `GET /admin/jobs/:jobId/revalidation` |
| Retry a FAILED job | `POST /jobs/:jobId/retry` | `POST /admin/jobs/:jobId/retry` |
| Refresh a terminal job or one eligible row | `POST /jobs/:jobId/revalidate` | `POST /admin/jobs/:jobId/revalidate` |

Refresh accepts an optional JSON body with `urlId` (the URL row ID returned in job results). Preview accepts `?urlId=<id>` and reports eligible and reusable URL IDs, excluded row count, active job/overlap indicators, archive and personal-owner state, existing follow-up and retry-limit status. The POST recalculates eligibility under lock. Preview can be used on archived workspaces by authorized readers. Access to workspace results and exports follows current D-03 membership. Internal ADMIN can operate only through internal endpoints and cannot run ordinary SEO routes. Internal revalidation of personal jobs requires an active personal owner. The original owner can see the ADMIN-created follow-up in the same personal scope. Other personal scopes and workspaces retain their original cache keys.

1. Verify account, session, role and resource scope within the lifecycle transaction. Check workspace write state and lock the batch before determining write eligibility.
2. Consider processable rows from the source snapshot or the selected URL in that snapshot. A failed submission can also have missing outcomes. If the source is a D-04 follow-up, consider only its persisted selection. Invalid, duplicate and out-of-snapshot rows do not enter the queue.
3. Skip complete usable fresh hits. A prior operational row can be refreshed when its cache is absent, marked stale, expired or unsuitable for the current evaluation. Worker task failures, timeouts, network failures, and HTTP 429, 502, 503 and 504 can be retried. Other recorded technical failures, including HTTP 403, HTTP 404 and blocked addresses, do not qualify for automatic reprocessing. An unsuitable evaluation with a fresh usable page can be recomputed from that page. Prior failures stay available for diagnosis.
4. Check for active work. A selective follow-up conflicts with any active job in the same batch and with overlapping normalized URLs in other batches in the same cache scope. Ordinary scans also check overlap with active selective jobs. Transaction serialization, the existing unique retry link, and deterministic BullMQ task IDs provide deduplication at the relevant boundaries. Ordinary scans retain their existing behavior when they overlap only with other ordinary scans. Equal URLs in different scopes may run independently.
5. Create a linked follow-up job and submit only selected rows. Return `202` with `jobId`, `batchId`, `totalUrls`, `status`, `retryOfJobId`, and `selectedUrlCount`. A repeat request for the same follow-up returns `200` with its job ID. A request for a different individual row after a follow-up exists returns `409`. Use the job-wide refresh initially to schedule all eligible rows in one follow-up. A later ordinary scan can start a new snapshot. A source with no eligible rows, incompatible job status, active conflict, archived workspace or exhausted lineage returns `409`. Invalid IDs return `400`, missing or out-of-scope resources `404`, and session/role failures `401`/`403`.
6. Selective lineage allows up to three D-04 follow-ups. Queue retry allows up to three attempts per row with 500 ms and 1,000 ms delays for the worker's transient HTTP/network category. Permanent outcomes are persisted immediately. A stopped-worker heartbeat or Redis submission failure produces `503` and the failed child job ID. Once service returns, retry from that failed child within the limit. Heartbeats expire and are an availability hint. A worker can stop after submission. Redis and PostgreSQL do not share an atomic commit. Stable IDs and the worker's DB preflight reduce duplicate and late work. An API hard stop after DB commit or an accepted job whose workers stop indefinitely still requires operational diagnosis.
7. Persist child outcomes and cache updates using the existing batch lock. Worker redeliveries skip saved rows and closed jobs. Source rows, their reviews and assignments keep their IDs. PostgreSQL stores the relationship, selected rows, actor and timestamps. The existing optional MongoDB logger records `SCAN_REVALIDATION_REQUESTED` with actor, correlation and source/child IDs and records queue, worker and completion events. Operational logging requires existing MongoDB configuration and is best effort.

#### Code map

Paths in this section are relative to `tracelink-api`.

| File | Relevant functions and behavior |
| --- | --- |
| `src/routes/scan.js` | `selectiveScan` handles preview, eligibility, transactional ADMIN/SEO writes and status responses. `overlappingJob` compares active same-scope selections. `createProcessingJob`, `reuseFreshResults`, and `submitScan` populate selection, copy full hits for ordinary scans, and enqueue remaining tasks. |
| `src/lib/scanAuthorization.js`, `src/lib/accountLifecycle.js` | `accessibleJobWhere` gives the original personal owner access to an internally initiated D-04 follow-up. `scanWrite`, `currentActor`, `lifecycleTransaction` and `deactivationBlock` keep role, membership, session, archive and account-deactivation constraints in force. |
| `prisma/schema.prisma`, `prisma/migrations/20261208030000_selective_revalidation/migration.sql` | Two additive job fields, `selectedUrlIds` and `revalidationDepth`. Empty selection on legacy jobs keeps the legacy full-batch representation. Existing results and cache rows need no rewrite. |
| `src/lib/normalizeUrl.js`, `src/lib/scanCache.js` | `normalizeUrl` keeps significant path slashes and removes fragments. `scopeOf`, `findFreshRecords`, `findReusable` and `loadCachedOutcome` implement cache lookup. `buildCachedOutcome` and `canReuseEvaluation` check suitability. `refreshCacheRecord` updates after real checks and can invalidate a record after a later check fails. |
| `src/lib/evaluatePage.js` | `EVALUATOR` identifies the deterministic mock and rubric. Bump the rubric version when criteria or interpretation changes. A future live evaluator must use its own provider/model/version identity. Legacy mock results remain historical and cannot satisfy a live identity. |
| `src/worker.js`, `src/lib/scanRetryPolicy.js` | `processScanTask` loads cache before `fetchScanOutcome`, runs evaluation only when necessary, and persists the result through the original outcome writer. `isRetryableOutcome` and `needsRevalidation` share transient criteria. The URL guard, manual redirect checks, timeout and body limit remain in the fetch path. No access-control bypass or authenticated crawling was added. |
| `src/queue/queue.js`, `src/lib/scanOutcomes.js`, `src/lib/jobRows.js` | `hasScanWorker` uses existing expiring worker keys. The API Redis producer bounds individual command waits. `recordScanOutcome` checks selection under the batch lock. `getJobRows` exposes skipped eligible rows as `NOT_SELECTED` in child results and exports. |

#### Alternatives and complexity

- **Keep cache-aside and the indexed one-slot record.** A batch lookup probes the scope/URL index and maps returned records by fingerprint. For `n` candidate rows and `c` cache rows, application planning is approximately O(n) time and O(n) memory with bounded-size URLs. Individual B-tree probes are roughly O(log c), subject to selectivity and the planner. Consult the measured plan for the cache lookup. The overlapping-job query also scales with active jobs and their selected IDs in a scope. Completion and result writes continue to share the batch row lock.
- **Reuse stage inputs within one record.** Current reuse already distinguishes technical/structure reuse from evaluation reuse. A provider/model/criteria/keyword mismatch or failed evaluation can require only evaluation when the prior page is still fresh. One slot per URL/scope avoids migrations for independent caches or a new retention policy. Repeating mismatched keywords can repeat mock evaluation until a new physical observation creates a suitable cache record.
- **Considered independent technical, structure and evaluation caches.** They could retain multiple keyword/model outputs against a shared content snapshot. That adds storage cardinality, invalidation rules and lineage links. D-04 uses the existing page and evaluation relations.
- **Considered content fingerprints and conditional HTTP.** The analyzer already stores a visible-text fingerprint. Using it to suppress new evaluation across visits requires complete criteria/input versioning and safe handling of cases where headings or other inputs change while text stays the same. ETag/Last-Modified conditional requests could reduce downloads but still make a network call and depend on server behavior, redirect chains and request variants. Neither optimization was implemented. Content changes inside TTL can be handled by authorized stale marking or after expiry.
- **Use existing BullMQ backoff plus scoped submission deduplication.** This covers the specified repeat submissions without introducing a distributed lock service or a transactional outbox. Outbox reconciliation, durable worker leases for orphan jobs and adaptive Retry-After/jitter coordination remain design options. No new external dependencies or infrastructure were introduced.
- **Legacy URL normalization.** Historical rows previously stored without a significant trailing slash keep their original stored scan target and history. A fresh upload preserves the slash and uses the correct distinct key. Re-upload the input if the original scan target was normalized by the old rule.

#### Requirements and architecture revisions for the defense

| Record | Suggested revision to reflect this checkpoint |
| --- | --- |
| UCD and UC-02 UCFD/activity | Keep SEO as batch actor. Add cache-aside lookup before guarded HTTP, with full hit, evaluation-only and full processing branches. Maintain invalid/duplicate exclusions and the user/workspace boundary. |
| UCD and UC-04 UCFD/activity | Link internal ADMIN to preview, retry and refresh under Inspect Scan Jobs. Show the eligibility, active conflict, worker heartbeat/queue failure, linked child and audit branches. Separate the internal API from ordinary SEO endpoints. |
| UCD and UC-05 UCFD/activity | Add a scoped stale-refresh action from results. Leave the source automation/review and report attached to the source ID. Follow-up is scoped to selected rows and can be opened separately. |
| SRS FR-6.4–6.7 | Replace five minutes with configurable 168 hours from the original physical check. Specify cache compatibility, manual stale marking, selection, replay bounds, permanent and transient classes, and clear failure responses. Keep job lookup by ID/status and add eligibility preview. |
| SRS FR-7.1–7.5 and FR-8.1/8.7 | Add child status/export semantics and the action's role/scope controls. Reference worker heartbeats for preflight. Keep automated and manual outcomes distinct. Record browser workflows and operational monitoring as separate acceptance checks. |
| ERD/deployment | Show `scan_job.retry_of_job_id` and the two D-04 job fields. Keep existing PostgreSQL cache/result relations and separate Redis queue, worker, optional MongoDB log storage, and mock evaluation. Annotate that exact scope and evaluator compatibility are tested in the API and worker. |

The following diagram shows the revised backend activity for UC-02, UC-04 and UC-05.

```mermaid
flowchart TD
    SEO[SEO batch start] --> Check[Check account and scope]
    Admin[ADMIN inspection or SEO results refresh] --> Role[Check role and resource]
    Role --> Plan[Read source and current eligibility]
    Plan -->|Eligible and writable| Child[Create linked job with selected rows]
    Plan -->|Conflict or no eligible rows| Reply[Return status and explanation]
    Check --> Cache[Find compatible fresh cache]
    Cache -->|Full hit| Copy[Save copied outcome]
    Cache -->|Needs work| Queue[Enqueue pending rows]
    Child --> Queue
    Queue -->|Unavailable| Failed[Record failed child or scan]
    Queue --> Worker[Check active task and current cache]
    Worker -->|Fresh page, evaluation mismatch| Mock[Run mock evaluation]
    Worker -->|Miss or stale| Fetch[Guarded HTTP and extraction]
    Worker -->|Full hit| Save[Save job outcome]
    Fetch --> Mock
    Mock --> Save
    Save -->|Real observation| Update[Update scoped cache]
    Save --> History[Read results and exports by job ID]
    Copy --> History
```

#### Acceptance and reproduction

Use Node and the API's existing lockfile. Run `npm ci` in `tracelink-api` when dependencies are needed. Set `DATABASE_URL` to a fresh local PostgreSQL database named `tracelink_d04_test` or with an allowed test suffix. Run `npx prisma migrate deploy`, `npx prisma generate`, then:

```text
node --test test/cache-revalidation.test.js
psql <local-D04-database-url> -X -f test/cache-revalidation-plan.sql
```

Use separate disposable `tracelink_d03_test` and `tracelink_d02_test` databases with the same migrations for `node --test test/scan-authorization.test.js` and `node --test test/account-lifecycle.test.js`. Run `node --test test/transactional-email.test.js` against a disposable local database with `TRACELINK_LIVE_TEST=0`. The D-04 harness drives actual HTTP routes and the worker task function using a stand-in queue and controlled in-memory page responses. It wraps the real extraction and mock evaluator functions, counts actual invocations, and performs real PostgreSQL reads and writes.

#### Kristoff frontend handoff

- In Admin Jobs, add eligibility preview, failed-job Retry, and Revalidate using the internal routes. In authorized results/history screens, add preview and Revalidate using the SEO routes. Send `urlId` for a row action and omit it for all eligible rows. Keep the existing SEO failed-job retry button on its current endpoint.
- Show the eligible count, skip fresh hits, disable actions when the source or overlapping work is active, and respect archive and retry-limit fields. Explain 409 and 503 messages from the server. Link the response to the child job and retain the source link. Treat a 200 repeat as navigation to the existing child.
- Label `NOT_SELECTED` as “Not selected for this scan” in the child table, filters and badges. Render existing source rows and historical reviews as recorded. Use existing status polling. Keep internal roles on the internal screens.
- The frontend and its lockfile are preserved in the ZIP. Browser integration and browser QA remain pending. Amiel can reproduce and verify the backend without Rehan or a live AI key.

#### Verification evidence and remaining gaps

See `D04_VERIFICATION.md` for the measured runs, indexed query plan, and regression counts. Live Redis/BullMQ delivery, worker heartbeat behavior in deployment, MongoDB event delivery, frontend/browser behavior, provider calls and actual token or monetary savings were outside the fixture run. The checkpoint is local. No GitHub or production state was changed.


---

## 2026-12-08 · D-04 verification (D04_VERIFICATION.md)

**Date** 2026-12-08 · **Source** `D04_VERIFICATION.md`

**What changed** Test record for D-04: 19 migrations on three fresh databases, with the D-04 and D-03 suites passing.

### D-04 verification record

December 8, 2026. Windows, Node 24.20.0, Prisma 5.22.0 and disposable PostgreSQL 16.16 on loopback. All 19 migrations applied to each of three fresh databases. Prisma Client generated successfully. The disposable server was stopped after verification.

| Test suite | Passed | Failed |
| --- | ---: | ---: |
| D-04 Cache Revalidation | 6 | 0 |
| D-03 Scan Authorization | 8 | 0 |
| D-02 Account Lifecycle | 1 | 0 |
| D-01 Transactional Email (simulated Resend) | 1 | 0 |

The D-04 test count includes the parent suite and five subtests. D-03 used its existing assertions with a worker-heartbeat stand-in added to its queue test double. The D-02 harness emitted a warning because its older queue mock lacks the heartbeat export, which the suite does not call. An intermediate rerun that reused the D-02 database had leftover administrator fixtures and failed the last-admin assertion. The final fresh-database run passed that assertion and the full suite.

#### Controlled performance runs

Each repeat began with a distinct set of 20 URLs in one personal scope and the same accessible HTML fixture, target keyword and evaluator identity. The cold scan started with no records. An immediate rescan measured the warm path. The test then expired the same four positions (zero-based 3, 7, 11 and 15) and submitted a refresh from the completed cold job. Timings span API admission, sequential execution of any queued tasks through the real worker task function, and PostgreSQL persistence. A queue double and in-memory HTTP responses remove Redis delivery and external site latency. These timings describe the local setup.

| Workload | Full outcome cache reuse | HTTP calls | Extractions | Mock evaluations |
| --- | ---: | ---: | ---: | ---: |
| Cold processing | 0/20 | 20 | 20 | 20 |
| Warm rescan | 20/20 | 0 | 0 | 0 |
| Selective refresh | 16/20 candidates skipped as fresh | 4 | 4 | 4 |

Selective refresh avoided 16 calls per stage (80%) relative to processing all 20 cold. The targeted cache test also observed one mock evaluation and zero HTTP/extraction calls when only the keyword or criteria identity changed. The suite separately verified that expiry was preserved on cache hits. The fixture numbers measure stage invocations. Live model tokens, monetary costs and internet latency were outside the run.

| Repeat | Cold (ms) | Warm (ms) | Selective (ms) |
| --- | ---: | ---: | ---: |
| 1 | 637.7 | 296.5 | 160.5 |
| 2 | 802.4 | 360.3 | 240.5 |
| 3 | 767.6 | 382.7 | 209.6 |
| 4 | 911.1 | 512.1 | 178.6 |
| Median | 785.0 | 371.5 | 194.1 |

#### PostgreSQL lookup plan

The included SQL represents the cache predicate joined to the referenced operational result, with one fixture key and one absent key. This plan used the existing composite index on its scope prefix and filtered the two fingerprints and freshness conditions. PostgreSQL also chose a sequential scan on the small result table. The execution time is a single fixture observation.

```text
Nested Loop  (cost=0.15..21.44 rows=1 width=4) (actual time=0.229..0.236 rows=1 loops=1)
   Join Filter: (c.scan_result_id = r.scan_result_id)
   Rows Removed by Join Filter: 168
   Buffers: shared hit=50 read=8 dirtied=1
   ->  Index Scan using cache_record_scope_key_url_fingerprint_key on cache_record c  (cost=0.15..8.18 rows=1 width=4) (actual time=0.108..0.114 rows=1 loops=1)
         Index Cond: ((scope_key)::text = 'u:1'::text)
         Filter: (((url_fingerprint)::text = ANY ('{e04fe925f6b0dd2c82d3e03ce5558fd4ebb061382f37d43ff3ebcc06c3a98644,0000000000000000000000000000000000000000000000000000000000000000}'::text[])) AND (cache_status = 'FRESH'::"CacheStatus") AND (expires_at > now()))
         Rows Removed by Filter: 85
         Buffers: shared hit=50 read=4 dirtied=1
   ->  Seq Scan on scan_result r  (cost=0.00..13.25 rows=1 width=4) (actual time=0.049..0.107 rows=169 loops=1)
         Filter: ((technical_status)::text = 'OPERATIONAL'::text)
         Rows Removed by Filter: 3
         Buffers: shared read=4
 Planning:
   Buffers: shared hit=129 read=33
 Planning Time: 11.863 ms
 Execution Time: 0.282 ms
```


---

## 2026-12-08 · D-05 Manual override propagation (MANUAL_OVERRIDE.md)

**Date** 2026-12-08 · **Source** `MANUAL_OVERRIDE.md`

**What changed** The latest manual review now drives result lists, filters, summaries and CSV/XLSX downloads. Original technical findings are kept.

### D-05 Manual Override Propagation

Backend checkpoint for DarkTriad, December 8, 2026. Amiel owns backend integration and Kristoff owns the frontend handoff. This milestone has no Rehan dependency.

#### Baseline and requirements

The Windows workspace copy of `TraceLink-20261208_Amiel_Discrepancy04-CacheRevalidation.zip` matched SHA-256 `194bd30572ee3400aff4877b0d207a148c834048001c9b8fd80066634f35efc4`. Development used an isolated extraction and disposable PostgreSQL. Prior implementation records and 19 migrations are included in the cumulative package.

The sources were Figure 7 and Table 7 of `TraceLink_Final_Paper_Corrected_Labeled_Use_Cases.docx`, the earlier Review Scan Results and Reports activity flow (labeled UC-02 in `UC-02_Review_Scan_Results_and_Reports.png`), and F7, UC-05 and Appendix D of `TraceLink_SRS_Draft_v0.3.docx`. Appendix D proposes effective status for counts and filters and displaying both original and effective status. Record team sign-off in the SRS before marking that open decision closed.

| Source | D-05 behavior and verification |
| --- | --- |
| UC-05 and FR-7.1 | Authorized readers get effective and original status, with automated HTTP, redirect, page and AI evidence still attached. D-05 checks an effective BROKEN result with original OPERATIONAL and HTTP 200. |
| FR-7.2 | Status filters match the effective row status. Search, structural findings and AI labels continue to use their existing source fields. Tests compare filtered rows to whole-job summaries. |
| FR-7.3 and S6 | Reviews remain separate and keyed to the exact result. Reviewer, reason and creation time stay in history. Tests cover multiple decisions, concurrent inserts and equal timestamps. |
| FR-7.4 and US-WS-12 | Existing assignment linkage stays at `scan_result_id`. D-03 regression covers assignment access. Completion and reassignment policies belong to D-06. |
| FR-7.5 | CSV and XLSX use the same filtered rows and include both statuses and latest review provenance. Successful generation submits an export event to the existing logger. Existing generation errors follow the same error path. Live log persistence remains pending. Tests read both downloaded formats. |

#### Before and after

Previously the write route appended a review and the detail/history routes resolved the latest decision. The list and export routes used the original technical status through `getJobRows`. Dashboard and analytics components using that summary therefore showed the automated breakdown even when the detail displayed an override.

The existing job authorization middleware runs before either list or export. `getJobRows` then reads job rows and latest reviews in one repeatable-read transaction. It projects both row statuses, computes whole-job breakdowns, and applies filters to the same projected rows. The export builders use that projection directly. Result detail and review history use the same decision rule.

An active authorized SEO user adds a review through the existing transactional write path. A successful override applies to the selected result. A confirmation makes its automated status effective again. Rows excluded at upload, pending rows and rows omitted from a selective job retain their existing workflow statuses. A review affects subsequent read requests on the source job. Export endpoints generate a fresh download for each request. The D-04 schema and export route show no saved report artifact or retrieval path. A file already downloaded remains the copy generated at the time of that request.

#### Data integrity and algorithm

- `tracelink-api/prisma/schema.prisma` defines `ManualReview` with the result and reviewer foreign keys, decision, reason, optional override status, creation timestamp and composite `(scanResultId, id)` index. No D-05 migration or backfill was needed. Existing reviews participate immediately.
- `tracelink-api/src/lib/resultReview.js` resolves history in descending review ID order, preserving the detail endpoint's established ordering. The highest persisted ID wins among the reviews visible to the request. The timestamp is displayed as provenance. IDs resolve timestamp ties and define a deterministic outcome even if transaction start times or commit order differ. A confirmation uses the technical status, as does a missing override on a legacy entry.
- The same module uses a parameterized PostgreSQL lateral lookup limited to checked results in the selected job. The existing index supports a backward scan with a one-row limit per result. The API issues one additional lookup query per list or export, independent of row count. PostgreSQL may perform one indexed probe per result within that statement.
- `tracelink-api/src/lib/jobRows.js` merges reviews by result ID and classifies rows in upload order. The JavaScript pass uses O(U + R) time and memory for U upload rows and R returned latest reviews, excluding existing findings, text and format generation costs. Whole-job counts precede request filters. The repeatable-read snapshot prevents the job and review queries from observing different database snapshots in one response.
- A complete SQL projection could also group and filter effective statuses. It would duplicate the current upload-row selection rules, findings, AI token handling and search across ORM and SQL unless those were moved together. Fetching review histories and choosing the latest in JavaScript would transfer older rows on every poll. A stored effective-status column would add a concurrent write invariant and a migration. The implemented query fetches current review metadata and reuses the same JavaScript classification in list and export.
- `tracelink-api/src/routes/scan.js` keeps `scanWrite` in `tracelink-api/src/lib/scanAuthorization.js` for transactional authorization and the archived workspace guard. A historical review remains applicable when the author later loses access. The author had to be authorized at submission. Assignment records in `tracelink-api/src/routes/workspaces.js` neither grant a write nor change the review ordering.
- `tracelink-api/src/lib/scanOutcomes.js`, `scanCache.js`, `scanRetryPolicy.js`, `src/worker.js`, the diagnostics in `src/routes/scan.js` and the failure aggregates in `src/routes/operations.js` continue to consume automated outcomes and lifecycle state. A cached or revalidated child result has its own ID and begins with no review. The original result and its history remain queryable.

#### API contract

| Route | Contract |
| --- | --- |
| `GET /api/jobs/:jobId/results` | Each row exposes `status` and its alias `effectiveStatus`, the pre-review classification as `originalStatus`, the nullable raw technical value as `automatedStatus`, and nullable `latestReview` with `id`, `reviewerId`, `decision`, `overrideStatus` and `createdAt`. `summary.byStatus` is effective and `summary.byOriginalStatus` is the original whole-job breakdown. `status` filters match effective values. |
| `GET /api/results/:resultId` | `technicalResult.technicalStatus` and the top-level `automatedStatus` expose the original technical value. `effectiveStatus` resolves the current decision. `manualReviews` includes reason and full provenance in descending ID order. |
| `GET /api/results/:resultId/reviews` | Returns `scanResultId`, `automatedStatus`, `effectiveStatus` and ordered `reviews`. |
| `POST /api/results/:resultId/reviews` | Accepts `decision` (CONFIRMED or OVERRIDDEN), a nonblank `reason` of up to 1,000 trimmed characters and a supported `overrideStatus` on overrides. Returns 201 with the appended review. Repeated valid submissions each create history. |
| `GET /api/jobs/:jobId/export?format=csv\|xlsx` | Uses the list filters. The former Status header is now Effective Status. Original Status, Review ID, Review Decision, Reviewer ID and Reviewed At (UTC) are appended. Unreviewed rows have empty review cells. XLSX Summary shows both whole-job breakdowns separately. Notes remain in authorized detail/history and the export carries numeric reviewer IDs. |

The existing scope policy admits active SEO users in personal scope or a workspace they can currently access. Missing authentication returns 401, internal roles on ordinary SEO routes receive 403 and missing or out-of-scope resources return 404. Invalid review input or export format returns 400. Unchecked results or archived workspaces reject review writes with 409. Authorized archived reads and downloads remain available. The internal administrator job inspection and retry interfaces retain their explicit scope.

#### Verification

Fresh disposable PostgreSQL 16.16 databases on loopback applied all 19 migrations. Prisma Client generated from the packaged schema. HTTP and evaluator fixtures were local and controlled. The worker task function and route handlers ran against PostgreSQL, with simulated queue delivery, inert page responses and simulated Resend.

| Suite | Passed | Failed |
| --- | ---: | ---: |
| D-01 Transactional Email | 1 | 0 |
| D-02 Account Lifecycle | 1 | 0 |
| D-03 Scan Authorization | 8 | 0 |
| D-04 Cache Revalidation | 6 | 0 |
| D-05 Manual Override | 4 | 0 |

Counts include parent tests where Node reports them. D-02 emitted the existing missing-worker-heartbeat warning from its queue double. `tracelink-api/test/manual-override.test.js` exercises role and scope rejection, original/effective status across surfaces, filter counts, actual CSV and XLSX cells, append-only concurrency, tied timestamps, confirmation, archived writes and reads, unchanged scan and cache rows, warm cache reuse, and historical source versus selective child behavior. A review over an originally operational result leaves the original row eligible for cache reuse and later stale revalidation. D-04 independently covers bounded retry, transient and permanent failure handling.

##### PostgreSQL query comparison

`tracelink-api/test/manual-override-plan.sql` uses `EXPLAIN (ANALYZE, BUFFERS)` on the disposable D-05 database after the API suite. It adds 1,000 synthetic results to a two-result job, 250 of which have 20 reviews each. Both query shapes return 250 latest reviews. The benchmark rolls back these fixtures.

| Query | PostgreSQL execution times (ms) | Median (ms) |
| --- | --- | ---: |
| Indexed lateral lookup | 4.927, 4.823, 3.016 | 4.823 |
| Join and DISTINCT ON | 8.627, 9.317, 15.284 | 9.317 |

The lateral plan used a backward scan of `manual_review_scan_result_id_manual_review_id_idx` with 1,002 probes. Its first measured plan reported 2,266 shared buffer hits and two reads. The first DISTINCT ON plan reported 63 shared hits and sorted joined rows before deduplication. The smaller runtime for the lateral query is specific to this local workload and review density. Three observations per query measure database execution only. They exclude HTTP, application mapping, workbook generation, production concurrency and other data distributions.

#### Kristoff frontend handoff

- In `tracelink-web/src/pages/ScanResults.jsx`, display the effective row badge and show original status on reviewed rows. Distinguish the human decision from technical, structure and AI evidence in the detail drawer. Refetch the result, job summary and currently filtered list after review submission so a row can move out of the active filter.
- `tracelink-web/src/pages/Reports.jsx` already consumes the scoped results summary and export route. Label status filters and preview counts as effective and surface the scope and format of the generated download.
- `tracelink-web/src/pages/Analytics.jsx` and `tracelink-web/src/components/LinkHealth.jsx` aggregate per-job `summary.byStatus`. Call those labels effective outcomes and preserve the existing job population and time window. Use `byOriginalStatus` when a view is meant to describe automated link health. Operational failure rates and job progress continue to use processing evidence.
- `tracelink-web/src/pages/ManualReview.jsx` already shows effective status and uses an assignment-completion heuristic. D-06 owns any lifecycle change there. Browser acceptance should cover the detail drawer, updates to filter and report previews, and downloading both formats after an override.

#### Paper and SRS revisions

1. In Figure 7 and Table 7, show derivation of the current status after loading technical findings and review history. Show the allowed write as a separate review, followed by rereading the list, filter counts and report data. Keep refresh on the linked-job flow from D-04.
2. In F7, clarify effective counts and status filters, the two export columns, reviewer provenance, and the definition of a confirmation. In Appendix D, record the team's decision and update the UC-05 implementation assessment. Reconcile the actor table with D-03's separation of SEO review and internal administrative inspection.
3. Keep the ERD's result-to-review one-to-many link and identify the existing composite index. Document the effective status as a read-time derivation. Update the test appendix with the measured suite results and pending browser and live service checks.
4. Document reports as generated downloads in the reporting component. Stored report versions and retention periods require a separate team decision. Privacy and retention remain pending professional consultation. This checkpoint adds no automatic purge.


---

## 2026-12-08 · D-06 Review assignment lifecycle (REVIEW_ASSIGNMENT.md)

**Date** 2026-12-08 · **Source** `REVIEW_ASSIGNMENT.md`

**What changed** Assignment rounds with reassignment, cancellation and completion history. The assignee's review completes the task in the same transaction.

### TraceLink D-06 — Review Assignment Lifecycle

**Handoff** · Amiel Chavez owns the backend milestone. Kristoff owns frontend integration. The cumulative starting checkpoint is D-05, SHA-256 `941bf2640c843410c499bbb207579b42f6cdc2150a2877f338ea989ae5b72dea`.

An assignment belongs to one stored scan result. An active SEO account with current workspace access may submit a manual review under D-03. When that reviewer is the assignee of the open task, the valid confirmation or override and its assignment completion commit together. Other authorized reviews still participate in D-05 status resolution. Assignments grant zero extra permissions.

#### State transitions

| Trigger | Prior state | Outcome |
| --- | --- | --- |
| Manager assigns an eligible reviewer | No assignment, or latest cancelled | New `OPEN` row |
| Manager assigns the same reviewer again | `OPEN` | Returns the same row and timestamps |
| Manager replaces the reviewer | `OPEN` | Old row becomes `CANCELLED / REASSIGNED` and a new row becomes `OPEN` in one transaction |
| Current assignee submits valid confirmation or override | `OPEN` | `COMPLETED` with the exact review ID, reviewer and review timestamp |
| Another authorized reviewer submits or anyone submits another valid review after resolution | Any | A new D-05 review is appended and the assignment stays in its current state |
| Manager cancels | `OPEN` | `CANCELLED / CANCELLED_BY_MANAGER` |
| Manager repeats cancel | Latest `CANCELLED` | HTTP 204, original cancellation stays recorded |
| Manager assigns after completion | Latest `COMPLETED` | A different assignee opens a new round. Same assignee returns the completed row unless `restart: true` is supplied |
| Member is removed | `OPEN` in that workspace | `CANCELLED / MEMBER_REMOVED` |
| Assignee loses active SEO eligibility | `OPEN` across workspaces | `CANCELLED / ASSIGNEE_INELIGIBLE` in the same account transaction |
| Workspace archive or restore | Any | Open work pauses while archived and becomes actionable on restore if still open |
| Workspace role change among owner, admin and member | Any | Review eligibility continues. Management permissions follow the new role |

A new row always represents a new round. Terminal history survives subsequent routing, role changes, removal and de-identified account closure. Re-adding a member or restoring an account leaves terminal assignments resolved. Workspace archive blocks assignment and review mutations by workspace users. System cleanup may cancel newly ineligible assignees in archived workspaces so restoration cannot reactivate those tasks. The existing explicitly confirmed workspace deletion route retains its inherited data cascade. D-02 account closure preserves results and assignment/review history under the de-identified account. Automatic purge and retention periods remain pending policy review.

#### API contract

All paths below are relative to `/api`. Assignment mutations retain the existing endpoint URLs and response envelopes.

| Method and path | Contract |
| --- | --- |
| PUT `/workspaces/:workspaceId/results/:resultId/assignment` | Active workspace owner/admin sends numeric `assigneeId` and optional boolean `restart`. Returns 200 with `{ assignment }`. A chosen assignee must be an active current workspace member with platform role `USER`. |
| DELETE same path | Cancels the latest open task and returns 204. Repeated cancellation also returns 204 while that row remains latest. A latest completed row returns 409 and missing history returns 404. |
| GET same path | Returns `{ assignments }` newest first. Workspace owners/admins see that result's assignment history. Ordinary current members see only their own rows. Archived workspace history uses the same read scope. |
| GET `/review-assignments` | Returns the caller's scoped assignments with `scanJobId`, `workspaceId`, `workspaceStatus`, and `originalUrl`. Defaults to open and completed to fit the existing task view. Optional `status=OPEN\|COMPLETED\|CANCELLED\|ALL` selects other views. |
| POST `/results/:resultId/reviews` | D-05 request and 201 review response shape. A qualifying submission resolves the applicable assignment in the same transaction. Refresh assignment data after success. |

Assignment rows contain `id`, `scanResultId`, `assigneeId`, `assignedById`, `assignedAt`, `status`, `resolvedAt`, `resolvedById`, `cancellationReason`, and `completedReviewId`. Resolution fields are nullable. Validation returns 400, missing session 401, insufficient role 403, inaccessible scope or unavailable assignee 404, and archived or unprocessed result conflicts 409.

PUT and DELETE address the current assignment for a result. A request ordered after a reassignment acts on the current state at that time. Retries are state-based. An intentional restart should be submitted once and followed by a refresh. Repeated review POSTs append authorized decisions per D-05. Only the first qualifying review for an open round can resolve it.

#### Before and after code paths

| Area | D-05 baseline | D-06 |
| --- | --- | --- |
| Workspace assignment writes | `routes/workspaces.js` upserted the single result row or deleted it | Same endpoints use the result-local latest row, append a new round, and resolve prior rows without deletion |
| Review | `routes/scan.js` inserted a review inside `scanWrite` | Same validation and append-only insert, with a conditional assignment update through `lib/reviewAssignment.js` in that transaction |
| Account and membership changes | `lib/accountLifecycle.js` deleted assignments on deactivation. Member removal hid them through scope | Shared cancellation update records disposition. `routes/workspaces.js` scopes member removal to that workspace and `routes/admin.js` also handles loss of SEO role |
| Scans and reports | D-04 follow-up result IDs and D-05 latest-review resolution | New result IDs have independent histories. Existing status projections continue to derive from manual reviews |

The D-03 PostgreSQL transaction advisory lock serializes the participating API writes and rechecks current account, scope, workspace and role inside the transaction. If review wins a race, completion survives a later cancellation, removal, archive or closure. If a membership removal or archive wins, subsequent review authorization fails. If reassignment or cancellation wins and the old reviewer retains normal permission, that review can still affect the D-05 effective status without resolving the former assignment. There are no additional external calls in assignment transactions.

#### Database integrity and alternatives

Migration `20261208060000_review_assignment_lifecycle` changes the relationship from one assignment per result to one-to-many history. A partial unique index permits one open row per result. A check constraint enforces terminal fields. A composite foreign key matches the completion review ID, result ID and reviewer ID to the assignment, and a unique index prevents reuse of that review as completion evidence. The SQL migration owns the partial index and check constraint because Prisma 5.22 cannot express those rules. Keep them in subsequent migration reviews.

The migration leaves eligible D-05 routing rows open, including those in archived workspaces, and cancels legacy rows without a current eligible assignee as `LEGACY_INELIGIBLE`. No prior review is attributed as completion. D-05 overwrites and hard-deletions could already have erased routing history. Surviving review timestamps cannot reconstruct assignment boundaries. Migration should run during a backend cutover with old D-05 writers stopped. Restoring a backup is the rollback path if the schema upgrade must be reverted. The old one-row constraint cannot safely express D-06 history once multiple rounds exist.

Alternatives considered conceptually:

- Timestamp inference would continue to misclassify legacy reviews and could link the wrong evidence after reassignment.
- A mutable assignment plus a separate audit/event table would add a second representation and require reconstructing or synchronizing it. A row per routing round carries both current state and history.
- Per-result row locking could reduce unrelated write contention. Eligibility changes span membership, accounts and potentially many results. Reusing the D-03 lock keeps a single ordering across those writes. Its global contention remains a scale consideration.
- Each review performs one conditional update for a workspace result and skips that update for personal results. Manager writes use one latest-row lookup backed by the result/history index. The personal queue reads by assignee and projects URL/job/workspace fields together. The per-result history endpoint loads only that result's scoped assignment rows. No per-row review lookup is required. History and inbox are unpaginated, as the original inbox was. D-06 makes no new throughput or query latency claim.

#### Requirements and design revision notes

- **UCD / UC-05 UCFD** — Add Assign/Reassign/Cancel Review and View Assigned Reviews under result review. Associate assignment management with workspace owner/admin only. Add the valid review and atomic completion postcondition and the alternate path for other reviewers. Keep the original evidence and report/export flow.
- **UC-06 UCFD** — Clarify workspace admins' assignment-management permission separately from owner-only membership management. Record cancellation on departure or loss of SEO access and pause on archive. Include archived read behavior and retained history in the postconditions.
- **SRS FR-7.4 and US-WS-12** — Add current eligible assignee, one open task per result, assignee-only completion with exact review linkage, reassignment and cancellation history, and historical access checks. The backlog targets flagged results. The existing API also accepts any checked result because FR-7.4 describes a result and specifies no flag predicate.
- **SRS Appendix D** — Record the chosen completion and reassignment rules and the direct API evidence in D06_VERIFICATION.md. Replace the legacy completion open item. Keep browser integration, access review and retention decisions visible.
- **ERD** — Show SCAN_RESULT 1:N REVIEW_ASSIGNMENT, an optional one-to-one completion reference to MANUAL_REVIEW, user links for assigner, assignee and resolver, and status and resolution fields. Map existing physical columns `assignee_user_id` and `assigned_by_user_id` and replace the draft's completed-at-only field with `resolved_at` and explicit state.

#### Kristoff frontend handoff

Replace the `myReviewSince` timestamp heuristic and per-row detail requests in `tracelink-web/src/pages/ManualReview.jsx` with `status`, `resolvedAt`, `completedReviewId`, and the list's URL and context fields. Treat open work in archived workspaces as read-only and refresh both task data and result state after review. Display cancelled history via the explicit filter. Use result assignment history in `ResultDrawer.jsx` to show the active owner/admin controls, current assignee and prior rounds. Offer a clearly labeled new round for the same reviewer after completion using `restart: true`. Refresh after a stale conflict. Preserve D-05 effective/automated status handling. Test the picker and task flow for owner, admin, assignee, other member, outsider, archived workspace and account/member removal. No frontend source changed in this backend milestone.

Resend assignment notices, deadlines and priorities remain outside this milestone. No new service or dependency was added. See [D06_VERIFICATION.md](#2026-12-08--d-06-verification-d06_verificationmd) for reproducible local evidence and remaining acceptance.


---

## 2026-12-08 · D-06 verification (D06_VERIFICATION.md)

**Date** 2026-12-08 · **Source** `D06_VERIFICATION.md`

**What changed** Test record for D-06, run from the D-05 checkpoint on disposable PostgreSQL.

### TraceLink D-06 verification

Verification took place on 2026-12-08 (Asia/Manila) using Node.js 24.20.0, Prisma 5.22.0 and PostgreSQL 16.16. The API harnesses bound to localhost and used separately named disposable databases. The queue, page/AI fixtures, logging and mail behavior followed the local test harnesses. No production data or live AI was used. No GitHub changes were made.

#### Starting checkpoint and requirements

The local `TraceLink-20261208_Amiel_Discrepancy05-ManualOverride.zip` matched SHA-256 `941bf2640c843410c499bbb207579b42f6cdc2150a2877f338ea989ae5b72dea`. ZIP integrity passed before delivery preparation. Review of the local requirement extracts covered UC-05, UC-06 and US-WS-12 in the paper (`paper_dump.txt`, entries 381 and 384 and the backlog table), and FR-7.4, both UCFD tables, the ERD data model and Appendix D in the SRS v0.3 extract (`tracelink_work/merge_s.txt`, entries 178, 206, 209, 267 and 285–304). See [REVIEW_ASSIGNMENT.md](#2026-12-08--d-06-review-assignment-lifecycle-review_assignmentmd) for the resulting design and revision notes.

#### Direct API and migration evidence

| Suite | Passed / reported | Evidence |
| --- | ---: | --- |
| D-01 transactional email | 1 / 1 | Simulated Resend through auth and workspace routes |
| D-02 account lifecycle | 1 / 1 | Archive, restoration and closure, historical data, active-work protections and existing lifecycle races |
| D-03 scan authorization | 8 / 8 | Scope, role, export/cache access, archive and membership sequencing |
| D-04 cache revalidation | 6 / 6 | Scope, follow-up selection, retry, cache compatibility and controlled workload |
| D-05 manual override | 4 / 4 | Projection, counts, filtering, export, review ordering, confirmation and follow-up isolation |
| D-06 review assignment | 6 / 6 | Five scenario groups plus their parent test |
| **Total** | **26 / 26** | Node test runner totals include parent tests, with zero failures or skips in the final runs |

The D-02 assertion now expects cancellation history on archive. The D-03 test now expects 204 on repeated cancellation. The D-02 run emitted a circular-dependency warning for the queue mock and completed successfully. The D-06 API run initially rejected an unsupported fixture override value. After the fixture switched to the existing `BROKEN` value, all D-06 cases passed. The upgrade fixture initially exposed a timezone conversion in raw timestamp seeding. The final fixture uses a typed SQL timestamp to verify the stored value consistently.

All six fresh databases applied 20 migrations. The upgrade verification separately applied D-01–05's 19 migrations, seeded two old assignment rows and two reviews, then applied D-06. It checked that eligible archived routing remained open, departed assignee routing became cancelled, the earlier reviews and eligible assignment timestamp were preserved, and the database rejected a duplicate open row and a mismatched completion review. The upgrade script is separate from the 26 Node test counts.

| D-06 observation | Exercised behavior |
| --- | --- |
| Assignment and review | Manager scope, active eligible reviewer, prior review and nonassignee override leave a task open, exact assignee review completes it |
| Repeat and reassignment | Duplicate assignment reuses an open row, repeated cancellation stays resolved, old row is visible to the current assignee under scope, explicit same-assignee restart creates a new row |
| Concurrent actions | Concurrent authorized assignee reviews append separately and exactly one completes the round. API races cover review versus reassignment, cancellation, archive, removal and account closure and check the terminal invariant for the observed order |
| Access changes | Workspace role transitions preserve review access, internal role change cancels work, removal hides history from the departed account, and account archive or closure preserves records |
| Isolation | Pre-assignment reviews and new linked scan results leave old assignment history intact. D-05 status and reporting regressions pass independently |

Race checks exercise real database transactions via concurrent HTTP requests. Each race asserts the valid outcome for its observed ordering. The run did not force both lock orderings for every pair or measure lock saturation.

#### Measurement limits

The D-04 controlled benchmark was rerun as part of regression. Each of four 20-URL runs recorded 20/20/20 fetch/extract/evaluate calls on the cold path, 0/0/0 on the warm path, and 4/4/4 on the selective path. Local elapsed ranges were 578.9–712.8 ms cold, 291.4–376.8 ms warm, and 145.7–193.3 ms selective. These are small fixture measurements and support the D-04 call count observation. D-06 assignment alternatives were compared by integrity and access patterns. No assignment latency or production throughput benchmark was conducted.

#### Reproduction

1. Extract the checkpoint and open `tracelink-api`. Install the existing lockfile dependencies with `npm ci` and run `npx prisma generate`.
2. Start a disposable local PostgreSQL instance. Create a clean database per test in the table below. Set `DATABASE_URL` to its loopback address, then run `npx prisma migrate deploy`. Set `TRACELINK_LIVE_TEST=0` for the transactional email harness. Run `node --test test/<file>` for each selected database.
3. On another clean database named `tracelink_d06_test_legacy`, deploy the verified D-05 checkpoint migrations using `npx prisma migrate deploy --schema <D05 schema.prisma>`. With D-06's generated client and the same URL, run `node test/review-assignment-legacy.js seed` from the D-06 API folder, run `npx prisma migrate deploy` from that folder, then run `node test/review-assignment-legacy.js verify`.
4. Inspect `verification/d06/` for test runner and migration outputs. Stop the disposable local server when finished.

| Test file | Disposable database name |
| --- | --- |
| `transactional-email.test.js` | `tracelink_d01_test` |
| `account-lifecycle.test.js` | `tracelink_d02_test` |
| `scan-authorization.test.js` | `tracelink_d03_test` |
| `cache-revalidation.test.js` | `tracelink_d04_test` |
| `manual-override.test.js` | `tracelink_d05_test` |
| `review-assignment.test.js` | `tracelink_d06_test` |

#### Remaining acceptance

Kristoff's frontend integration and browser acceptance remain pending. The existing UI retains its old completion heuristic until the frontend handoff is applied. Live Redis/worker, Resend and MongoDB behavior and production-like load remain unverified in D-06. Deadlines, priorities, assignment notices and retention/disposition policy remain outside this checkpoint.


---

## 2026-12-09 · D-07 Workspace permission settings (WORKSPACE_PERMISSIONS.md)

**Date** 2026-12-09 · **Source** `WORKSPACE_PERMISSIONS.md`

**What changed** Owner-edited member settings for submitting scans, refreshing, reviewing and exporting.

### Workspace permission settings

D-07 adds a policy to each shared workspace. An active owner who is a platform SEO user can edit it. Workspace admins retain ordinary SEO access and D-06 assignment management. Members retain scoped read access and receive the action permissions below. Workspace membership, account/session eligibility and platform role checks still apply.

| Member setting | Actions | Default |
| --- | --- | --- |
| `memberCanSubmitScans` | Upload a workspace batch and start its initial scan | true |
| `memberCanRefreshScans` | Retry, request revalidation, and mark scoped cache records stale | true |
| `memberCanReview` | Confirm or override a result and qualify for new assignments | true |
| `memberCanExport` | Generate CSV/XLSX reports | true |

Upload and initial scan start share a setting because they are two steps of the same batch workflow. Retry, refresh and cache invalidation share a separate setting because they request or prepare repeat processing. Preview, job/results/history reads and cache listing keep their scoped read behavior. An archived workspace blocks writes. Export is an on-demand read and remains subject to its own setting even when archived. Personal SEO paths retain their original owner scope. Existing D-04 platform administrator diagnostic/revalidation paths retain their distinct role checks and archive restrictions. The export setting controls the report endpoint. Members who can read results can still view the underlying data.

| Active workspace action | SEO owner | SEO workspace admin | SEO member | SEO outsider | Platform internal role |
| --- | --- | --- | --- | --- | --- |
| Read workspace scan data | Yes | Yes | Yes | 404 | 403 on ordinary SEO endpoints |
| Upload/start, retry/refresh/cache write, manual review | Yes | Yes | Per setting | 404 | 403 on ordinary SEO endpoints |
| Export CSV/XLSX | Yes | Yes | Per export setting | 404 | 403 |
| Assign/reassign/cancel | Yes | Yes | 403 | 404 | 403 |
| Edit permissions | Yes | 403 | 403 | 404 | 403 |

#### API and Kristoff handoff

- `PATCH /api/workspaces/:workspaceId/permissions` accepts a JSON object containing at least one supported setting. Values must be literal booleans. Unknown keys, empty objects, arrays, null and non-Boolean values return 400 without a partial update. The response is `200 { workspace }`. Omitted settings retain their current values.
- `GET /api/workspaces` and responses that return a workspace record provide `memberPermissions` with the stored booleans and `capabilities` with effective `submitScans`, `refreshScans`, `review`, `export` and `editPermissions` booleans for the caller. Capabilities reflect the workspace policy and archive state. Individual actions can still fail on job, cache or result state.
- An unavailable scoped resource returns 404. A caller who lacks the necessary role receives 403. A disabled member action returns 403 with `code: "WORKSPACE_PERMISSION_DISABLED"`, the disabled field in `permission` and an `error` message. Archived writes return 409. Render the server message and reload the workspace list after a settings update or stale capability denial.
- `GET /api/jobs/:jobId/revalidation` adds `permissionDisabled` to the existing preview. Preview is read-only. Keep the submit action disabled when the flag is true or the workspace is archived.
- `GET /api/review-assignments` adds `reviewPaused` for open assignments that the caller cannot complete because of archive or member review policy. Display the task as read-only, with its stored status still OPEN. On re-enable, the same open round becomes actionable and records the exact qualifying review. New assignment to a restricted member returns 403 and leaves the existing assignment intact. Workspace admin/owner can still reassign or cancel on an active workspace. Existing D-06 cancellations on loss of membership or account eligibility still apply.
- Amiel owns the backend and Kristoff owns frontend integration. The current UI is preserved. No Rehan dependency.

#### Storage and transaction behavior

The migration adds non-null PostgreSQL Boolean columns with true defaults on the existing workspace row. Typed columns fit a finite permission set, provide database defaults and reject nulls. JSON would require an additional shape/version convention and validation. A bitmask would hide policy from ordinary SQL and require stable bit assignments. A permission table would add a join and missing-row/default rules for each workspace. The checks use the existing workspace PK and workspace member composite PK. The caller's membership is selected with the workspace in resource and bulk cache queries, and policy evaluation adds no per-result or per-cache-row database request. Workspace listing retains the member user ID index. Existing cache scope/state indexes and D-06 review assignment indexes remain applicable. No policy index is justified because rows are already resolved by scope and identity.

Permission updates acquire the D-03 lifecycle transaction lock through `scanWrite`, recheck the active SEO session, workspace ownership and active state, then update only supplied fields. Upload, scan admission, cache writes, review and assignment changes use the same lock and read the policy before mutation. Already admitted jobs may finish. Export checks policy at request admission and generates the requested format on demand. Successful settings changes emit an existing structured system event carrying changed keys and before/after values when logging is enabled.

#### Requirements and source map

| Reference | D-06 source | D-07 change |
| --- | --- | --- |
| UC-06 UCFD and SRS FR-2.4, FR-2.6, FR-2.7 | `src/routes/workspaces.js`, `src/lib/scanAuthorization.js` | Owner-only edit, validation, scoped effective capabilities, archive gating |
| UC-02/04 and FR-3.1–3.2, FR-4.1, FR-6.5, FR-6.7 | `src/routes/batches.js`, `src/routes/scan.js`, `src/routes/cache.js` | Separate initial and repeat scan capability checks |
| UC-05 and FR-7.3–7.5 | `src/routes/scan.js`, `src/routes/workspaces.js`, `src/lib/reviewAssignment.js` | Gate review and new assignment eligibility, derive pause from current state, gate on-demand export |
| ERD and migration | `prisma/schema.prisma` and 20 baseline migrations | Four workspace attributes, forward migration 21, existing membership and review relations |

Paths are relative to `tracelink-api`. The SRS v0.3 extract at `tracelink_work/merge_s.txt` entries 143, 179, 206 and 209 distinguishes owner-edited scan/review settings from the CSV/XLSX requirement. The member export setting is an approved extension. For the next documentation revision, add Edit Workspace Permissions under Manage Workspace in the UCD, add policy edit, deny and notification/refresh paths to UC-06, and describe review pause and separately scoped export in UC-05. Expand FR-2.4 with the four settings and default-on values, update FR-7.4 for eligibility and pause/resume, and add export authorization to FR-7.5. Add the four Boolean attributes to Workspace in the ERD. The original requirements artifacts remain the reference baseline.

Privacy, Terms, retention and disposal are pending professional consultation. D-07 adds no automatic purge.


---

## 2026-12-09 · D-07 verification (D07_VERIFICATION.md)

**Date** 2026-12-09 · **Source** `D07_VERIFICATION.md`

**What changed** Test record for D-07, run from the D-06 checkpoint.

### TraceLink D-07 verification

Verification took place on 2026-12-09 (Asia/Manila) with Node.js 24.20.0, Prisma 5.22.0 and PostgreSQL 16.16. Input was the local `TraceLink-20261208_Amiel_Discrepancy06-ReviewAssignment.zip` with SHA-256 `ac31c5d799c806ee2118c153abd40931d0f8b731013a1694ca00060256fc881a`. Its CRC integrity check passed and it contained 154 files. Work used a separate extracted copy and a new loopback-only disposable PostgreSQL cluster. No production data, GitHub changes or live AI were used.

#### Requirements and scope

Reviewed the corrected labeled paper's UC-06 UCFD, its corrected activity diagram, the SRS v0.3 extract (FR-2.4, FR-2.6, FR-2.7, FR-6.7, FR-7.3–7.5 and the UC-05/UC-06 tables), and D-03 and D-06 authorization and assignment records, then checked the corresponding archive routes, schema and indexes. The approved member export setting extends FR-7.5. See [WORKSPACE_PERMISSIONS.md](#2026-12-09--d-07-workspace-permission-settings-workspace_permissionsmd) for the role matrix, before/after source map, storage alternatives, requirements revision notes and Kristoff handoff.

#### Direct API and fresh migration results

| Suite | Passed / reported | Evidence |
| --- | ---: | --- |
| D-01 transactional email | 1 / 1 | Simulated provider through auth and workspace routes |
| D-02 account lifecycle | 1 / 1 | Lifecycle and authorization integration |
| D-03 scan authorization | 8 / 8 | Ordinary/internal roles, scope and archived behavior |
| D-04 cache/revalidation | 6 / 6 | Selective processing, retries, cache isolation and controlled workload |
| D-05 manual override | 4 / 4 | Review, effective statuses, filters and export |
| D-06 assignment lifecycle | 6 / 6 | Lifecycle, cancellation on eligibility loss, concurrency |
| D-07 workspace policy | 6 / 6 | Five groups and their parent |
| **Total** | **32 / 32** | Node runner includes parent tests. Zero failed or skipped. |

Each of the seven databases applied 21 migrations. Evidence is in [verification/d07](verification/d07/), with a migration log and test log for each suite. D-02 emitted its queue-mock circular-dependency warning and passed. Offline npm install lacked a cached tarball, so verification copied existing local dependencies from the D-06 working copy whose backend lockfile matched exactly and regenerated Prisma Client from the D-07 schema. No dependency metadata changed.

D-07 exercises literal/default settings, rejected invalid input, role and tenant isolation, personal and second-workspace upload/start, first-workspace denial, cache listing and stale marking, retry/revalidation denial and preview, CSV/XLSX permissions, archived policies, assignment eligibility and pause/re-enable, and concurrent policy changes versus review, assignment and scan admission. Concurrency cases allow either valid serialization and verify the recorded outcome for the ordering observed. Regression suites exercise allowed retry/revalidation, cache reuse and lifecycle operations.

The upgrade log shows 20 D-06 migrations followed by one D-07 migration. The SQL assertions verified both pre-existing workspaces received all four true defaults, both owners remained members, and the archived fixture retained its archived state and timestamp. The first upgrade attempt applied the migration but psql ignored its fixture arguments. The final runs used explicit connection flags and a fresh database, and verified both fixture rows. The disposable PostgreSQL instance was stopped after verification.

#### Reproduction

Use a disposable loopback PostgreSQL instance and a separate database for each suite. Read the test file's DATABASE_URL guard for the database name. Run `npx prisma generate`, `npx prisma migrate deploy`, and `node --test test/<suite>.test.js` from `tracelink-api`. Set `TRACELINK_LIVE_TEST=0`. D-07 requires `tracelink_d07_test` or a name matching its test guard.

For a legacy upgrade, deploy the verified D-06 schema and 20 migrations into a fresh disposable database. Execute `test/workspace-permissions-legacy-seed.sql` with psql and error stopping enabled. Deploy D-07 into that same database, then execute `test/workspace-permissions-legacy-verify.sql`. See the `legacy-*.log` evidence for observed results.

#### Performance and acceptance limits

The D-04 controlled fixture benchmark reran four times on the D-07 schema, with 20 URLs each. Median elapsed times were 705.1 ms cold, 345.9 ms warm and 217.4 ms selective. Each round recorded 20, 0 and 4 fetch/extract/evaluate calls respectively. These measure the existing mocked cache workload. No policy storage microbenchmark or production throughput test was performed. Code and schema inspection found no per-row database lookup added to list or bulk cache paths. No production/browser, live provider, or MongoDB log-persistence acceptance was performed. Frontend integration and professional consultation on Privacy, Terms, retention and disposal remain pending.


---

## 2026-12-09 · D-08 Scope reconciliation (D08_SCOPE_RECONCILIATION.md)

**Date** 2026-12-09 · **Source** `D08_SCOPE_RECONCILIATION.md`

**What changed** Workspace restore, per-job Analytics, serialized tickets and stable error codes, with backend, frontend and acceptance owners.

### D-08 Scope Reconciliation

Baseline | TraceLink-20261209_Amiel_Discrepancy07-WorkspacePermissions.zip

SHA-256 | 89ef141d15b574da3391fdb44074960038b4b443772e50ae53dc213baa4bda36

Amiel owns the backend checkpoint, Kristoff owns frontend integration, and Kurt owns acceptance. The release uses the existing mocks and preserves all 21 migrations. The frontend in this checkpoint is the D-07 frontend.

#### Evidence and scope matrix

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

#### Architecture and algorithm decision register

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

#### Release gates and deferred decisions

Kristoff and Kurt need to verify frontend parity before retiring the Fresh Links route. Analytics currently uses one scoped endpoint call per loaded job. Per-job computation traverses the result snapshot in application memory. D-10 owns aggregation comparisons and cache freshness evaluation (SRS five minutes versus the current configurable 168-hour default). Live AI, operational provider and cost telemetry, production browser acceptance, DNS binding or network egress architecture, and legal or data-retention decisions are outside this checkpoint. See [frontend and documentation checklist](#2026-12-09--d-08-frontend-and-paper-checklist-d08_frontend_and_paper_checklistmd) and [verification](#2026-12-09--d-08-verification-d08_verificationmd).


---

## 2026-12-09 · D-08 verification (D08_VERIFICATION.md)

**Date** 2026-12-09 · **Source** `D08_VERIFICATION.md`

**What changed** Test record for D-08 across eight fresh databases with 21 migrations.

### D-08 verification

Verified December 9, 2026 (Asia/Manila) using Node.js 24.20.0, Prisma 5.22.0 and PostgreSQL 16.16. The D-07 ZIP matched SHA-256 `89ef141d15b574da3391fdb44074960038b4b443772e50ae53dc213baa4bda36` and passed ZIP CRC validation. Eight fresh databases ran on a disposable loopback PostgreSQL cluster. Each applied 21 migrations. Dependencies came from the local D-06 working copy with the same backend lockfile. Prisma Client was regenerated.

| Suite | Passed / reported | Evidence under verification/d08 |
| --- | ---: | --- |
| D-01 transactional email | 1 / 1 | transactional-email.log |
| D-02 account lifecycle | 1 / 1 | account-lifecycle.log |
| D-03 scan authorization | 8 / 8 | scan-authorization.log |
| D-04 cache and revalidation | 6 / 6 | cache-revalidation.log |
| D-05 manual override | 4 / 4 | manual-override.log |
| D-06 review assignment | 6 / 6 | review-assignment.log |
| D-07 workspace permissions | 6 / 6 | workspace-permissions.log |
| D-08 scope reconciliation | 5 / 5 | scope-reconciliation.log |
| **Total** | **37 / 37** | Zero failed, skipped or cancelled |

Counts include Node test runner parent entries. D-03, D-06 and D-07 restore calls use the confirmed restore request contract. D-08 covered role denial, missing and stale timestamps, incorrect password, concurrent restore, archived edit/revoke/transfer denial, scoped Analytics with original technical failure after override, scoped ticket submission, assignment, concurrent escalation and receiving-role resolution. URL guard assertions used inert local inputs. D-04 reran its controlled benchmark with 20 fetch/extract/evaluate operations per cold round, zero per warm round and four per selective round. This is cache regression evidence. Analytics benchmarking is deferred to D-10.

The restricted shell denied local database connections on the first attempt. The seven original D-01–07 migration logs retain that evidence. The approved local run used the seven `_final-migrate.log` files and the D-08 migration log. Some fixtures emitted queue mock circular-dependency warnings. The suites passed.

#### Reproduction

Create one disposable loopback PostgreSQL database per suite named `tracelink_dNN_test`, where NN is 01–08. Use each database in DATABASE_URL for its suite. From tracelink-api, run `npx prisma generate`, `npx prisma migrate deploy` and `node --test test/<suite>.test.js` with TRACELINK_LIVE_TEST=0. Suite names correspond to the test log names above.

#### Acceptance limits

The API suites use controlled fixtures and mock provider, queue or evaluation components as applicable. Redis heartbeat discovery and API boundary errors were syntax-checked and reviewed. Live Redis acceptance for heartbeat changes and end-to-end browser checks are pending. MongoDB persistence, live AI and production data were outside verification. Transport DNS binding remains open architecture work. Kristoff owns frontend integration, including Fresh Links parity and production demo selector exclusion. Kurt owns acceptance. D-09 and D-10 have not begun.


---

## 2026-12-09 · D-08 frontend and paper checklist (D08_FRONTEND_AND_PAPER_CHECKLIST.md)

**Date** 2026-12-09 · **Source** `D08_FRONTEND_AND_PAPER_CHECKLIST.md`

**What changed** Frontend tasks for D-08, such as moving Fresh Links into Scan Results with the cache APIs, plus paper revisions.

### D-08 frontend and paper revision checklist

#### Kristoff frontend integration

- [ ] In Scan Results, show scoped fresh/stale/expired state, prior findings and source-job navigation. Keep link search, grouping, pagination and equivalent approved stale actions available before removing the Fresh Links menu/route. `GET /api/cache?workspaceId=&state=fresh|stale|all&q=&limit=&cursor=` lists records for the current scope. A missing workspace ID selects personal data. `POST /api/cache/stale` accepts `{ recordIds: [...] }` and marks eligible records for a later scan. Use the D-07 APIs while any consumer needs them.
- [ ] Keep stale marking distinct from an immediate revalidation request. Use `GET /api/jobs/:jobId/revalidation` for eligibility (optional ?urlId) and `POST /api/jobs/:jobId/revalidate` for a linked follow-up (optional { urlId }). Verify D-07 `refreshScans` and role gating, stale/fresh conditions, original/effective result status, last physical check and cached-result provenance. Keep original scan data available.
- [ ] Use `workspace.capabilities.restore` to display Restore. Confirm with the current password and send `POST /api/workspaces/:workspaceId/restore` with `{ password, expectedArchivedAt }`. Send the exact archivedAt ISO value including milliseconds and trailing Z. Success is `200 { workspace }` with `status: "ACTIVE"`, `archivedAt: null`. Handle 400 for missing or malformed fields, 401 for confirmation/session failure, 403 for role denial, 404 for out-of-scope workspace, 409 `WORKSPACE_STATE_CHANGED` by reloading workspace state, and 429 with Retry-After. Keep archived edit, revoke and transfer controls disabled. Transfers target an active member with ordinary SEO access. Restore preserves the D-07 policy, membership and historical results. Revoked links remain revoked.
- [ ] Keep SEO Analytics separate from Overview and Reports and route internal personnel to role-specific workflows. `GET /api/jobs/:jobId/analytics` returns `{ jobId, status, coverage, originalStatuses, effectiveStatuses, findings, evaluations, originalFailureTypes }`. Use accessible job IDs. A caller without a session receives 401, a non-SEO actor 403, and an inaccessible job 404.
- [ ] Label `coverage.uploadedRows`, `eligibleRows`, `selectedRows`, `checkedRows`, `analyzedRows` and `evaluationCompletedRows`. A checked row has a timestamp, valid input and is within the job selection. Cache-reused results with a timestamp count in checked coverage. Analysis coverage includes recorded failed or insufficient analysis. Use checked rows as the denominator for the effective and original operational rates, and show unavailable percentages on zero checked rows. Technical failures use `originalFailureTypes` even after override. Findings and evaluation labels can overlap within a row, and `EVALUATION:NONE` is the number with no evaluation record. Show attempted/loaded/failed jobs and the sample/time bounds. Show partial or failed data explicitly and count repeated checked results across jobs as separate observations. Keep export gated by D-07 rules. Evaluation labels reflect the mock evaluator.
- [ ] Submit support via `POST /api/support/tickets` with subject (150), description (4000), optional numeric workspaceId, issueType (defaults to OTHER) and severity (defaults to MEDIUM). Issue types are SCAN_PROBLEM, RESULTS_REPORTS, ACCOUNT_ACCESS, WORKSPACE, DATA_PRIVACY and OTHER. Severities are LOW, MEDIUM, HIGH and CRITICAL. Personal history and details use `GET /api/support/tickets` and `GET /api/support/tickets/:ticketId`. List APIs support `beforeId` and limit 1–100, and return `{ tickets, nextBeforeId }`.
- [ ] SUPPORT uses `GET /api/support/queue`, then PATCH the ticket's `/assignment` with `{ assigneeId }`, `/resolution` with `{ resolution }`, or `/escalation` with `{ toRole, note }`. Assignment requires an active SUPPORT account. Escalation accepts ADMIN or OPERATOR and evidence up to 2000 characters. Resolution text is capped at 4000. Receiving roles use `GET /api/support/escalations` and `PATCH /api/support/escalations/:ticketId/resolution`. For 409 `TICKET_ESCALATED` or `TICKET_RESOLVED`, refresh ticket and controls. The original ticket status field still uses its existing values. Read `escalatedToRole` to display a handoff.
- [ ] Keep optional trimmed `targetKeyword` in multipart upload and display the stored value with saved batches. Use `GET /api/batches/saved` and `POST /api/batches/:batchId/scan`. Distinguish saved and queued.
- [ ] Poll `GET /api/jobs/:jobId` for `{ jobId, status, totalUrls, completedUrls }`. Stop on COMPLETED or FAILED, cancel on navigation and handle transient errors with backoff. Refresh results at completion.
- [ ] Read `GET /api/operations/health` for SUPPORT, ADMIN and OPERATOR. Parse the structured 503 degraded payload, show per-source unavailable status, and distinguish stale or missing heartbeats from a healthy worker. AI provider availability and cost remain deferred.
- [ ] Preserve readable `error` messages. Use optional `code` and `correlationId` for handling and support. Read `X-Request-Id` when available and the correlation ID from the boundary error body. Boundary codes include ROUTE_NOT_FOUND, INVALID_JSON, BODY_TOO_LARGE, FILE_TOO_LARGE, INVALID_UPLOAD and REQUEST_FAILED.
- [ ] Restrict demo imports, rendering and login autofill to Vite development builds using `import.meta.env.DEV`. Verify a production build configured with a sentinel demo value has neither the selector nor that value. Use local disposable fixture accounts in development.
- [ ] Kurt checks frontend workflows for owner, workspace admin/member, outsider and each internal role. Include archived reads, stale inputs, empty/partial analytics, role loss, degraded health, cross-workspace access, pending and completed scans, and production demo exclusion.

#### Paper, SRS and diagram revisions

- [ ] Keep seven major use cases in the high-level UCD. In the granular UCD, place Restore under UC-06, cache provenance/revalidation and View Analytics under UC-05, and align UC-04 administrator inspection and UC-07 support/escalation actors. Document customer ticket submission as the intake that supplies internal support work.
- [ ] UC-02 and Figure 4 show optional keyword, saved-batch deferral, full/partial cache reuse, cache miss and guarded redirects. UC-03 and Figure 5 show progress, polling cancellation and terminal states. UC-04 and Figure 6 show eligibility checks, refresh and linked jobs.
- [ ] UC-05, Figure 7 and the Figure 23 prototype show checked coverage, original/effective statuses, excluded inputs, technical error counts, mock provenance and the difference between revalidation and stale marking. Update FR-6.4–6.7 and FR-7.1–7.5, with the freshness value left for D-10 review.
- [ ] UC-06 Table 8, Figure 8 and FR-2.2–2.7 cover confirmed restore, timestamp conflict, active-owner checks, revocation, eligible transfer and preserved archive history. Document delete independently under the existing policy. Record D-07 default-on member permissions and pause tiers.
- [ ] UC-07 Table 9, Figure 9, FR-8.1–8.3 and FR-8.7–8.8 show requester scope, support queue, receiving-role resolution, conflict behavior and degraded health. Label the planned external-AI system and current mock separately. Include structured errors and S10 defensive URL behavior in acceptance.
- [ ] Retain existing CacheRecord, Workspace, ScanResult, ManualReview and SupportTicket entities. Add the D-08 behaviors to the reporting, workspace and operations component descriptions. There is no new D-08 schema or persistent Analytics store. Full design alignment belongs to D-09.


---

## 2026-12-09 · D-09 Architecture and database alignment (D09_ARCHITECTURE_ALIGNMENT.md)

**Date** 2026-12-09 · **Source** `D09_ARCHITECTURE_ALIGNMENT.md`

**What changed** Source, PostgreSQL schema and requirements reconciled against the verified D-08 checkpoint. Adds ADR 072 to 076.

### D-09 Architecture and Database Alignment

Baseline is the verified D-08 archive, SHA-256 `e0a9fb400f247b14396a92a31dba9656cb65b3f94af93ddbf602ecd0ce33e5c1`. See [verification](#2026-12-09--d-09-verification-d09_verificationmd), the [requirements matrix](#2026-12-09--d-09-requirements-traceability-d09_requirements_traceabilitymd), and the [diagram and integration checklist](#2026-12-09--d-09-diagram-and-integration-revisions-d09_frontend_and_paper_checklistmd).

#### Implementation boundary

Vite/React calls Express under `/api`, using bearer sessions with server-side token hashes and active-account checks. An ordinary platform USER can act in personal scope or in a workspace as OWNER, ADMIN or MEMBER. Workspace ADMIN and platform ADMIN are separate grants. SUPPORT triages tickets, while ADMIN and OPERATOR receive escalations addressed to their role. Internal health is shared by the three internal roles. Job inspection and platform access control have dedicated ADMIN gates. See `src/index.js`, `lib/accountSession.js`, `lib/scanAuthorization.js` and `routes/{admin,operations,support,logs}.js`.

The API and independent BullMQ worker use Prisma/PostgreSQL. The API prepares job and result data, uses compatible cache hits and publishes remaining work to Redis queue `url-scan`. The worker performs bounded HTTP(S) fetches, technical classification, extraction and optional deterministic evaluation, then persists outcomes. It advertises an expiring Redis heartbeat every 10 seconds with a 30-second lifetime. The API discovers workers with cursor SCAN, deduplicates health results and uses bounded probes. PostgreSQL/Redis are separate consistency domains. The enqueue failure handler marks affected results and job state, but cross-store atomicity and recovery after abrupt process loss require design work. See `routes/scan.js`, `queue/queue.js`, `worker.js` and `lib/scanOutcomes.js`.

Resend is an HTTPS transactional mail dependency for configured delivery. Email/reset and invitation behavior also has fixture transports. Reset tokens and invitation tokens are stored as hashes. The evaluator uses `mock/deterministic-v1+rubric-v1` and only runs for completed structural analysis with a target keyword. Claude, external AI availability, billable token use and provider costs belong in the planned view. The API and worker can send optional MongoDB logs independently. No application authorization depends on Mongo availability.

Railway (API and separate worker with managed data services) and Vercel (Vite web) are intended deployment targets. The baseline provides npm entry points and environment configuration, with no Railway/Vercel manifests or deployed topology evidence in the ZIP. The API uses permissive CORS and the frontend defaults to a loopback API. Deployment acceptance needs real origins, HTTPS, environment scoping, Redis/PostgreSQL/Mongo connectivity and separation of API/worker secrets and outbound access. Only the worker needs outbound target-site access. The URL guard performs HTTP(S), credential and public address checks per hop. Transport-level DNS binding and egress controls remain deferred.

#### Relational model

Use `prisma/schema.prisma`, all 21 ordered SQL migrations and the disposable PostgreSQL schema export together. Prisma describes the client model. The SQL-only partial unique index and check constraint for assignments are part of the ERD annotations even when a Prisma schema diff omits them.

- Accounts retain durable business references across closure. Account sessions and reset tokens have user CASCADE relationships and unique token hashes. Soft deletion deidentifies account fields, revokes credentials and releases work in a transaction. ADMIN account restoration is distinct from workspace restoration. Deleted accounts are terminal. Ownership/active work and last-admin checks belong to service logic where applicable.
- Workspaces join users through a composite membership key. The role and the four workspace-level member action flags govern submit, refresh, review and export. Workspace creation and transfer maintain the owner role in application transactions. Workspace-bound batches RESTRICT direct workspace deletion. The explicit delete flow validates the name, other memberships and active jobs before deleting batches and then the workspace.
- The scan graph is batch → URLs and jobs → results → page analysis → AI evaluation. Analysis and evaluation links are unique. Job retry ancestry and URL duplicate ancestry SET NULL on parent removal. Review and assignment history belong to the scan result and cascade with it. Actor references restrict physical removal. The composite completion FK ties a completed assignment to the exact result and assignee's manual review. SQL allows one OPEN assignment per result and checks resolution fields by status.
- Cache entries have a unique scope key and URL fingerprint pair, plus a unique source result and scope/status/expiry indexes. Workspaces or personal owners supply scope. Keyword and evaluator compatibility also affect reuse. Stale marking persists expiry/state and attribution, while selective revalidation creates a successor scan. Review decisions do not rewrite original automated results.
- Support tickets use nullable workspace, assignee and escalation fields. Workspace deletion SET NULL retains the ticket. User attribution uses RESTRICT links. Escalation index covers receiving role and status. Lifecycle-locked writes guard assignment, handoff and resolution.

#### NoSQL model

All collections have a date timestamp and `timestamp_ttl` index. Current code defaults to 90 days and requests changes via `collMod` on index conflict. Treat that as existing runtime behavior pending policy confirmation. MongoDB is optional and best-effort. The logger uses application allowlists and metadata sanitization, strips URL query/fragment text, and stores identifiers as strings. IDs are logical references. No database-enforced FK or Mongo collection validator is installed by the logger.

| Collection | Required inputs | Secondary indexes | Example events |
| --- | --- | --- | --- |
| system_events | event_type, severity, source_service | event_type + descending timestamp | service start, unhandled error, email queued/mock/failure, permission settings |
| processing_events | event_type, scan_job_id, status | scan_job_id + descending timestamp | queue success/failure, retry, check outcome, cache hit, terminal job |
| security_events | event_type, severity, status | actor_user_id + descending timestamp, event_type + descending timestamp | login/session, lifecycle, invitation, export, escalation |
| ai_operation_events | provider, model, request_status | scan_result_id + descending timestamp | mock attempt outcome and latency. Usage/cost fields are optional numbers |

#### Findings and disposition

| Finding | D-09 disposition |
| --- | --- |
| Figures 10–13 and 27 depict a live external AI actor. Resend is missing from the context diagram. | Paper correction. Draw the mock inside the worker and label Claude planned. Show configured Resend integration at the API boundary. |
| Figure 14 and earlier MySQL artifacts predate current PostgreSQL relationships. | Paper correction. Redraw from the verified relational catalog and annotate SQL-only constraints and authorization responsibilities. |
| FR-1.1 calls for confirmation and Terms acceptance. SignIn.jsx checks confirmation, strength and Terms/Privacy acknowledgement. The registration API validates name, email and password length. | Requirements and release gap. Document the current API and verify the UI contract. Authoritative consent wording, versioning and retention require a product/legal decision. |
| FR-2.3 includes notifications to both parties after ownership transfer. | Implemented. Transfer emits a security event and calls the configured mail transport for both parties after commit. Verify provider delivery separately. |
| FR-6.4 specifies five-minute cache matching. The existing cache default is configurable and D-08 documents 168 hours. | D-10 freshness comparison and product decision. Preserve configuration and make the observed value explicit. |
| FR-8.6 mentions blocking actions on integrity failures. `GET /admin/integrity` is a diagnostic. | Requirements gap. Explain the distinction between integrity reporting and transaction/DB guardrails. An administrative workflow policy needs a defined scope. |
| FR-8.7 includes live AI availability, usage and cost. | Planned provider-dependent capability. Queue and worker health have implementation evidence. |
| DNS binding and egress, queue atomicity, lifecycle lock contention and Analytics aggregation | Carry into D-10 or later architecture work. Scope and benchmark separately. |

D-09 proposes documentation changes and verification evidence. No runtime backend change was warranted by the verified D-08 decisions. The gaps above have product, frontend, deployment or architecture dependencies. The paper, original requirements and earlier milestone records are retained as evidence. Amiel owns backend and documentation alignment, Kristoff owns frontend integration, and Kurt owns acceptance.

#### Decision register

| ADR | Proposed decision |
| --- | --- |
| 072 | Base the implemented diagrams on the verified D-08 archive and label planned paths in place. Preserve original diagrams and captions as review evidence. |
| 073 | Derive the ERD from Prisma, all migration SQL and PostgreSQL catalog evidence. Show SQL-only invariants, delete behavior and logical versus physical links. |
| 074 | Document MongoDB as optional operational evidence and describe the existing TTL behavior pending retention approval. |
| 075 | Keep separate platform role, workspace role and personal/workspace data scope labels in the use cases and frontend. |
| 076 | Carry forward D-08 ADRs 063–071 and their release gates. Defer transport, cross-store consistency, contention and aggregation designs to D-10 or later. |


---

## 2026-12-09 · D-09 Requirements traceability (D09_REQUIREMENTS_TRACEABILITY.md)

**Date** 2026-12-09 · **Source** `D09_REQUIREMENTS_TRACEABILITY.md`

**What changed** Matrix mapping each requirement (UC-01 to UC-07) to its API routes, source files and tests.

### D-09 Requirements-to-source traceability

Routes below are under `/api`. Source paths are relative to `tracelink-api/src`. Suite names refer to `tracelink-api/test/*.test.js`. The paper's seven UCFDs and associated activity diagrams anchor each group. This matrix maps requirement actions to source and gives the nearest automated evidence. A listed suite does not establish every UI or provider branch.

| Requirement and actor | Actions and entry points | Authorization, service and persisted records | Automated evidence and gaps |
| --- | --- | --- | --- |
| UC-01 / Table 3 / Fig. 3 / FR-1.1–1.3. Visitor, all platform roles | POST /auth/register, POST /auth/login, GET /auth/me | `routes/auth.js`, `password.js`, `accountSession.js`. Normalized unique email, password hash, active account, hashed sessions, optional security events. | account-lifecycle and transactional-email fixtures create/sign in. Terms acceptance and confirmation are UI/release work. |
| UC-01 / FR-1.4–1.5. Account holder | PATCH /auth/me and /auth/me/password; POST /auth/password-reset/request and /confirm | Session for profile/password updates. Current password for change, valid hashed reset token for reset. `User`, `AccountSession`, `PasswordResetToken`, `mailer.js`. | transactional-email and account-lifecycle. Live delivery pending. |
| UC-01 / FR-1.6–1.9. Account holder and ADMIN | POST /auth/me/archive, DELETE /auth/me, POST /auth/logout, PATCH /admin/users/:userId for eligible archive restore | `accountLifecycle.js` validates actor and consequences, closes credentials, checks workspace/active work and releases pending work. Retain history, deidentify on deletion. ADMIN role and last-admin guard apply to platform access. | account-lifecycle, review-assignment and workspace-permissions. Retention policy open. |
| UC-02 / Table 4 / Fig. 4 / FR-3.1–3.5. SEO and authorized workspace actors | POST /batches and GET /batches/saved. Parse CSV/XLSX, show errors/summary, prepare, defer and reopen | `routes/batches.js`, `parseUrlFile.js`, `normalizeUrl.js`, `scanAuthorization.js`. Owner or enabled member scope. Persist batch, source rows, normalized URL, duplicate reference and optional keyword. | scan-authorization, cache-revalidation, workspace-permissions. File picker/error UI acceptance pending. |
| UC-02 / FR-4.1–4.6. SEO and worker | POST /batches/:batchId/scan. Queue, fetch, limit redirects/deadlines, classify and retry eligible failures, retain per-URL outcomes | Scope plus workspace write policy. `scan.js`, `queue/queue.js`, `worker.js`, `urlGuard.js`, `scanRetryPolicy.js`, `scanOutcomes.js`. Job/result and Redis queue. | scan-authorization, cache-revalidation, scope-reconciliation. Controlled transport and live Redis acceptance pending. |
| UC-02 / FR-5.1–5.5. Worker, planned external AI | Extract structure, evaluate eligible content with criteria, preserve prior evidence on evaluation failure | `analyzePage.js`, `evaluatePage.js`, `mockEvaluator.js`. `PageAnalysis`, `AiEvaluation`. Technical/structural prerequisites and keyword gate. | cache-revalidation and source inspection. Current mock; live Claude and production cost evidence planned. |
| UC-03 / Table 5 / Fig. 5 / FR-6.1–6.3. SEO, workspace owner/admin/member | GET /jobs, GET /jobs/:jobId, GET /jobs/:jobId/diagnostics; select, refresh/poll, open result | `scan.js` and scoped job predicates. Read PostgreSQL job counts and terminal state. | scan-authorization and workspace-permissions. Last-known display, notice and terminal stop require browser acceptance. |
| UC-04 / Table 6 / Fig. 6 / FR-6.4–6.7. ADMIN; scoped SEO for separate cache paths | GET /admin/jobs, /admin/jobs/:jobId/diagnostics and /revalidation; POST /admin/jobs/:jobId/retry or /revalidate. Scoped equivalents under /jobs; GET /cache and POST /cache/stale | ADMIN gate or scoped USER plus refresh permission. `scanCache.js`, `scan.js`, `cache.js`. Use compatible scoped cache, mark stale or schedule successor while preserving originals. | cache-revalidation, scan-authorization, workspace-permissions. Keep Fresh Links through parity, and define freshness target in D-10. |
| UC-05 / Table 7 / Fig. 7 / FR-7.1–7.3. SEO and authorized workspace actors | GET /jobs/:jobId/results, GET /results/:resultId, GET/POST /results/:resultId/reviews and GET /jobs/:jobId/analytics. View, search, filter, review and count | `jobRows.js`, `resultReview.js`, `scan.js`. Job/result scope plus review rights. Preserve automated status, append review, derive effective status. Analytics excludes invalid, duplicate, pending and NOT_SELECTED. | manual-override, review-assignment, scope-reconciliation. Kristoff integrates per-job results with cross-job coverage labels. |
| UC-05 / FR-7.4. Workspace owner/admin and eligible assignee | GET/PUT/DELETE /workspaces/:workspaceId/results/:resultId/assignment, GET /review-assignments | `workspaces.js`, `reviewAssignment.js`. Manager scope, eligible assignee, one open assignment. Review transaction links completion with composite FK. | review-assignment and workspace-permissions. Directory/name selection and inbox need browser acceptance. |
| UC-05 / FR-7.5. SEO or permitted workspace actor | GET /jobs/:jobId/export, CSV/XLSX | `buildExport.js`, scoped export gate, result snapshot, optional export event. | manual-override, scan-authorization and workspace-permissions. Browser download/error presentation pending. |
| UC-06 / Table 8 / Fig. 8 / FR-2.1, 2.4–2.5, 2.7. Owner, workspace admin, member | GET/POST /workspaces; PATCH /workspaces/:workspaceId and /permissions; GET /workspaces/:workspaceId/members | `workspaces.js`. Create membership OWNER, edit as owner, read roster as owner/workspace admin, enforce scope and separate workflow flags. | workspace-permissions and scope-reconciliation. |
| UC-06 / FR-2.2. Owner and invited account | POST /workspaces/:workspaceId/invitations, DELETE /workspaces/:workspaceId/invitations/:inviteId, POST /workspace-invitations/accept | `workspaces.js`, `mailer.js`. Active workspace/owner and token bound to invitee. Hashed invite and member rows. Duplicate, stale/revoked and eligible-state checks. | transactional-email, workspace-permissions and scope-reconciliation. |
| UC-06 / FR-2.3. Owner | POST /workspaces/:workspaceId/members; PATCH/DELETE /workspaces/:workspaceId/members/:userId; POST /workspaces/:workspaceId/transfer | Owner and active workspace, protect OWNER membership, eligible successor, cancel open assignments on removal, event and two transactional emails after transfer. Workspace/member/assignment records. | account-lifecycle, review-assignment, workspace-permissions and scope-reconciliation. Live delivery acceptance pending. |
| UC-06 / FR-2.6 plus D-08 restore. Owner | POST /workspaces/:workspaceId/archive or /restore; DELETE /workspaces/:workspaceId | `workspaces.js`, `accountLifecycle.js`. Restore current password and expected archive timestamp. Delete name confirmation, other-member and active-job checks. | scan-authorization, review-assignment, workspace-permissions and scope-reconciliation. Retention/legal acceptance pending. |
| UC-07 / Table 9 / Fig. 9 / FR-8.1–8.2, 8.8. Requester, SUPPORT, receiving ADMIN/OPERATOR | GET/POST /support/tickets and ticket detail; GET /support/queue; PATCH queue assignment/resolution/escalation; GET /support/escalations and PATCH receiving-role resolution | `support.js`. Requester-only customer reads, scoped submission, active SUPPORT assignment and serialized state changes, receiving role owns handoff resolution. PostgreSQL ticket plus optional audit events. | scope-reconciliation and account-lifecycle. Browser permission and handoff evidence pending. |
| UC-07 / FR-8.3, 8.7. Internal roles | GET /operations/health and separate ADMIN job diagnostics | `operations.js`, Redis queue depth and worker heartbeat, dependency probes. | Source review plus isolated regression. Live Redis, provider cost and AI uptime pending. |
| UC-07 / FR-8.4–8.6. ADMIN and permitted internal readers | GET/PATCH /admin/users, GET /admin/integrity, GET /logs/summary and /logs/:collection | `admin.js`, `logs.js`, roles and collection allowlists. PostgreSQL user/access and integrity reads, optional MongoDB events. | account-lifecycle, source/catalog review. Diagnostic endpoint and policy-wide blocking are distinct. Live Mongo pending. |

Paper Tables 10–33 provide acceptance cases around the flows above, including denial and exception paths. Preserve those IDs and mark acceptance separately from Node suites. The SRS story groups US-SEO, US-WS, US-ADM, US-SUP and US-OPS map through the FR ranges above. D-08 items 01–13 are carried forward through the [D-08 scope matrix](#2026-12-09--d-08-scope-reconciliation-d08_scope_reconciliationmd) and [D-09 review checklist](#2026-12-09--d-09-diagram-and-integration-revisions-d09_frontend_and_paper_checklistmd).

#### Published acceptance cases

| Use case | Latest paper test case tables | Companion evidence |
| --- | --- | --- |
| UC-01 | 10–16 | Account and Access stories, D-01/D-02 and browser sign-up, logout and reset |
| UC-02 | 17–18 | Batch preparation and scan stories, D-03/D-04 and controlled ingestion/worker QA |
| UC-03 | 19 | Scan progress stories, D-03 scoped reads and browser monitoring |
| UC-04 | 20–21 | Cache and Data Integrity stories, D-03/D-04 plus internal diagnostics QA |
| UC-05 | 22–23 | Results and manual verification stories, D-05/D-06/D-08 and report UI |
| UC-06 | 24–30 | Workspace and team stories, D-01/D-02/D-06/D-07/D-08 plus invitation/restore browser QA |
| UC-07 | 31–33 | System Administration, Support and Operations stories, D-02/D-08 and integration acceptance |

The story workbook includes original IDs such as US-1.1 through US-1.3 for registration, sign-in and logout, US-6.3 for integrity diagnostics, and US-8.1/US-8.2 for account administration and activity logs. Keep those workbook IDs distinct from SRS IDs. The midterm workbook UCD Traceability tab and Modules Access Testing tab supply role test inventory. Its recorded cases are historical input and the D-09 runner logs provide independent rerun evidence.


---

## 2026-12-09 · D-09 Diagram and integration revisions (D09_FRONTEND_AND_PAPER_CHECKLIST.md)

**Date** 2026-12-09 · **Source** `D09_FRONTEND_AND_PAPER_CHECKLIST.md`

**What changed** Proposed diagram and paper revisions, each tied to the traceability matrix.

### D-09 proposed diagram and integration revisions

Preserve the paper and requirements as review references. Apply the following proposals on team review. Use the [traceability matrix](#2026-12-09--d-09-requirements-traceability-d09_requirements_traceabilitymd) to link each changed decision branch to source and QA evidence.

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

#### Proposed architecture draft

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

#### Frontend and QA gates

- Kristoff integrates per-job checked Analytics with filters and explicit sample coverage. Kurt verifies effective versus original classification and that excluded rows do not enter totals.
- Kristoff preserves Fresh Links until Scan Results offers equivalent scoped search, detail, provenance, stale marking and immediate revalidation. Kurt verifies both flows and parity before route retirement.
- Kristoff wires password and expectedArchivedAt on restore, maps stale and unauthorized responses, and verifies archive read-only behavior, membership controls and assignment handling with Kurt.
- Kristoff integrates support handoff controls and correlation IDs, verifies pending/empty/error states, and gates demo actors by development build mode. Kurt checks that demo options and any Vite demo password are absent from production output.
- Amiel and Kurt verify provider, Redis, optional Mongo persistence and deployed network boundaries separately. See the [D-08 checklist](#2026-12-09--d-08-frontend-and-paper-checklist-d08_frontend_and_paper_checklistmd) for inherited specifics. D-10 begins after this checkpoint.


---

## 2026-12-09 · D-09 verification (D09_VERIFICATION.md)

**Date** 2026-12-09 · **Source** `D09_VERIFICATION.md`

**What changed** Independent rerun: 37 Node results, 21 migrations on eight databases and no schema diff. Runtime code unchanged.

### D-09 Verification

Verified December 9, 2026 (Asia/Manila) from the local D-08 ZIP. The SHA-256 matched the handoff. ZIP CRC and member inventory were validated independently. All entries from the verified D-08 baseline are preserved byte-for-byte except the cumulative changelog. D-09 adds documentation, verification evidence and a frontend environment example. Runtime source is unchanged.

#### Prior evidence and independent rerun

D-08 reported 37/37 Node test results and 21 migrations across eight disposable PostgreSQL databases. Its eight runner logs and successful migration logs are retained under `verification/d08/`. The earlier failed migration attempts there document local connection restrictions. D-09 independently applied all 21 migrations to each of eight freshly created loopback databases on PostgreSQL 16.16. It regenerated Prisma Client 5.22.0 from the exact extracted schema using dependencies from a local copy with a matching backend lockfile. Node was v24.20.0. The sandbox denied the loopback connection and the independent run used the approved local connection.

| Baseline suite | D-08 reported | D-09 independently passed | D-09 log stem |
| --- | ---: | ---: | --- |
| D-01 Transactional email | 1 | 1 | transactional-email |
| D-02 Account lifecycle | 1 | 1 | account-lifecycle |
| D-03 Scan authorization | 8 | 8 | scan-authorization |
| D-04 Cache and revalidation | 6 | 6 | cache-revalidation |
| D-05 Manual override | 4 | 4 | manual-override |
| D-06 Review assignment | 6 | 6 | review-assignment |
| D-07 Workspace permissions | 6 | 6 | workspace-permissions |
| D-08 Scope reconciliation | 5 | 5 | scope-reconciliation |
| Total | 37 | 37 | run-status |

Counts include Node runner parent entries. All suites had zero failures, skips and cancellations. D-04 reproduced fixture counts of 20/0/4 fetch, extract and evaluate operations per cold/warm/selective round respectively. Circular-dependency warnings arose in mocked queue fixtures. The suite evidence is under `verification/d09/`, alongside migration logs and input hashes. Live mode was disabled.

#### New D-09 checks

- Prisma `migrate diff --from-url … --to-schema-datamodel prisma/schema.prisma --script --exit-code` returned exit 0 and an empty migration.
- PostgreSQL schema-only export from the D-08 regression database contains 16 application tables plus the migration ledger, 33 foreign keys and 37 explicit CREATE INDEX statements. Primary-key indexes are implicit in their constraints. Ten targeted checks on the actual schema export passed, including assignment partial uniqueness and state checks that require SQL inspection beyond Prisma's diff. See `postgresql-schema.sql` and `catalog-checks.log`.
- Three standalone Node tests passed for the Mongo logger contract covering four collection definitions, required fields, allowlisting, identifier representation, sanitization, fake insertion and disabled mode. See `logger-contract.test.cjs` and its run log. TTL and secondary index definitions were inspected in source. A real server deployment and expiry cycle were outside the run.

#### Requirements and diagram evidence

The exact latest paper and SRS names were found in Downloads with a space before `(1)`. The local corrected/labeled paper matches both Downloads copies byte-for-byte. Seven UCFD tables and paper test case tables were extracted as text. Activity Figures 3–9 and Figures 10–15 were inspected as actual embedded diagrams in both papers. Figure 27 was inspected in the latest paper and was absent in the corrected/labeled paper. The corrected Figure 14 and latest Figure 14 depict different revisions. Input and embedded-image fingerprints are in `requirements-evidence.log`.

Reference material includes four corrected activity DOT files (UC-03/04/06/07), high-level UCD DOT, runtime architecture draw.io files, relational DBML/SQL and MySQL Workbench files, and NoSQL JSON/DMM. Historical models are design evidence. Exact editable authorship files were not identified for the embedded granular UCD, each of the three published C4 figures or every original activity diagram. The availability of an editable related model does not establish that it exactly reproduces an embedded figure. Story workbook and test workbook sheets were inspected for identifiers and revision status. The user-story workbook labels 26 retained and 72 proposed stories. The proposed story revisions require team validation.

#### Acceptance still pending

Browser workflows and UI parity, production build demo exclusion, hosted Railway/Vercel deployment, real Resend delivery, Redis queues and heartbeat lifecycle, live Mongo persistence and TTL enforcement, and external AI/provider usage are pending. Legal/retention policy, DNS binding and egress, atomic queue recovery, shared lifecycle lock contention, and cross-job Analytics benchmarking remain deferred. D-10 implementation did not begin.


---

## 2026-12-09 · D-10 Algorithm and code optimization (D10_OPTIMIZATION.md)

**Date** 2026-12-09 · **Source** `D10_OPTIMIZATION.md`

**What changed** A bounded cross-job Analytics endpoint and the cohort and aggregation algorithm behind it.

### D-10 Algorithm and Code Optimization

D-10 starts from the SHA-256-verified D-09 checkpoint. The approved runtime change is the additive scoped checked Analytics endpoint in `tracelink-api/src/routes/scan.js` and `src/lib/cohortAnalytics.js`. D-08's per-job Analytics, full results, exports and the web implementation remain available. Kristoff's Analytics integration is specified in the handoff.

#### Cohort and aggregation algorithm

```text
CLIENT
  list visible jobs, first page with pageSize=100, established order
  take first 15 COMPLETED jobs from that page
  if sample is nonempty, request the ordered distinct IDs in one cohort call

SERVER
  validate 1..15 positive 32-bit integer IDs
  begin repeatable-read transaction
  scope caller's requested jobs using existing job authorization
  for each authorized (job, URL), pick highest result ID
  keep checked valid rows from that job and batch within the selection
  exclude PENDING and NOT_SELECTED, keep checked UNKNOWN
  read the latest manual review by ID for each retained result
  derive original and effective classifications independently
  group and tally coverage, statuses, findings, evaluation labels and failure types
  return ordered summaries and unavailable IDs
```

Job ID remains part of the identity through aggregation. A repeated observation in another job is counted again. Duplicate result rows for one job and URL follow the D-08 last-result-ID rule before exclusion. Original failures, structural findings and mock evaluation labels stay independent of review overrides. The newest confirmation restores the automated classification. Per-job coverage keeps the actual uploaded count and selected/eligible counts. Supported extractor headings use numeric H1 counts or missing count data. The endpoint sets a private no-store response policy.

Let J be sampled jobs, U the sum of their uploaded rows, R candidate results, K checked observations, M the review index size and B output buckets. Full results materialize O(U) rows and transmit O(U) row data. Per-job summaries transmit O(B), while reading and materializing full job row sets. The cohort uses constant HTTP calls for J > 0. Existing job indexes locate candidates. The PostgreSQL latest-result sort can require O(R log R), reviewed status can use O(K log M) indexed lookups, and grouping uses a bounded set of metric expressions per observation. Peak memory and any spill depend on query estimates, metric cardinality, data size and PostgreSQL settings. The request cap bounds job IDs, while uploaded row count controls computational load.

#### Compared paths

- Full results reflects the frontend's current request fan-out. The harness derives canonical checked metrics from returned rows because the legacy full-results summary covers a different population.
- Per-job checked Analytics is the D-08 semantic reference. It preserves checked metrics in a compact response but still materializes the upload rows inside each request.
- The scoped cohort uses PostgreSQL for checked selection and aggregation. One snapshot covers authorization and the data for supplied IDs. The initial SQL expanded metric rows per observation. The follow-up evaluated grouping identical input tuples before expanding buckets and summing counts. Evidence for both versions is retained.
- A loop around the full per-job loader behind one endpoint could cut HTTP fan-out while preserving its materialization cost. That option was assessed from the source. The per-job elapsed and database timings measure the observable D-08 path. No timings are attributed to a separate wrapper.

#### Benchmark protocol

Windows NT 10.0.26300, Intel family 6 model 158, eight logical processors, Node 24.20.0, Prisma 5.22.0 and PostgreSQL 16.16. Each HTTP request was an actual loopback request to the Express routes with bearer sessions. PostgreSQL was disposable and ran locally. Queue, Mongo and external delivery/provider paths were disabled or mocked. No origin sites were contacted.

The 25-row sparse cohort had 14 completed jobs from a 100-row page containing 86 newer queued jobs and three older completed jobs outside that page. It supplied 322 checked observations. The 250-row dense cohort selected 15 of 17 completed jobs and supplied 3,720 checked observations. Every mode used the same visible first page and ordered IDs in each workload. The parity test includes a personal cohort, archived workspace membership, a failed revalidation child and revised reviews. Each workload included an initial reference read and one checked warm-up per path. Five measured rounds rotated path order at one and three concurrent Analytics loads. That produces 5 or 15 elapsed samples and five database groups per cell. Within a concurrent group the load timings share resources.

Payload bytes count UTF-8 response bodies for the list and result/summary sequence, before compression. Elapsed includes HTTP/body transfer and API processing on this machine and excludes canonical client reduction. The database column sums PostgreSQL logged parse, bind, execute and transaction/control durations per group, including parallel connections. It is a workload measure and can exceed elapsed time. Logging and shared local resources can influence timing. The raw logs and CSV show every measured group. Fixture cardinality and repeated label patterns, loopback, lack of TLS/browser, noisy timing and a small sample limit generalization. Capture tenant-sized cases and deployed traces before making latency or capacity commitments.

#### Cache duration and follow-up work

The controlled clock reused one working cached result at 299,999 ms and then evaluated the same persisted expiry at three later offsets. The five-minute setting produced expiresAt = checkedAt + 300,000 ms and reusable counts of 1, 0, 0, 0 at 299,999 ms, 300,000 ms, one hour and 168 hours. The default produced expiresAt = checkedAt + 604,800,000 ms and counts of 1, 1, 1, 0. The adapter exercises the code's strict expiry boundary independently at each offset. D-04 supplies the separate controlled multi-URL cache and selective-refresh workload, including operation counts across the three stages. No live fetch, freshness SLA, or provider billing inference follows from these fixture counts.

Changing the configured duration affects a future real-check write. Previously persisted expiresAt values use the setting that created them. Reuse cannot extend that time. Scope, stale status, original working check and matching evaluation inputs still control reuse. For an A–B–A keyword sequence the one-slot design can retain or rerun evaluations depending on which real check populates the slot. A multi-key design might retain both evaluated inputs but also requires versioning, expiry rules and storage evidence. Content fingerprinting and conditional HTTP are candidates after representative change-rate, extraction and origin validator tests. See the D-10 risk register for scope, DNS, queue, upload and lifecycle details.

#### Measured results

Median [minimum, maximum] across every recorded group. Tables and raw timing rows are in the verification directory.
| Rows/job | Loads at once | Path | Elapsed samples | Requests/load | JSON bytes/load | Elapsed ms/load | DB duration ms/group | DB log entries/group |
| ---: | ---: | --- | ---: | ---: | ---: | --- | --- | --- |
| 25 | 1 | full | 5 | 15 | 281728 | 178.75 [166.31, 282.32] | 91.39 [83.35, 107.31] | 335.00 [335.00, 338.00] |
| 25 | 1 | per-job | 5 | 15 | 25921 | 207.92 [139.31, 242.94] | 89.04 [78.29, 116.82] | 335.00 [335.00, 338.00] |
| 25 | 1 | cohort | 5 | 2 | 26192 | 99.37 [66.97, 133.09] | 36.27 [15.38, 41.18] | 29.00 [26.00, 32.00] |
| 25 | 3 | full | 15 | 15 | 281728 | 496.85 [340.23, 603.96] | 260.75 [247.28, 294.92] | 1005.00 [1005.00, 1011.00] |
| 25 | 3 | per-job | 15 | 15 | 25921 | 430.87 [347.02, 518.90] | 268.41 [249.31, 303.79] | 1005.00 [1005.00, 1008.00] |
| 25 | 3 | cohort | 15 | 2 | 26192 | 98.54 [84.23, 131.39] | 101.78 [79.22, 111.89] | 81.00 [78.00, 81.00] |
| 250 | 1 | full | 5 | 16 | 3101153 | 508.07 [457.63, 672.39] | 362.03 [338.37, 474.46] | 358.00 [358.00, 358.00] |
| 250 | 1 | per-job | 5 | 16 | 12396 | 383.80 [337.98, 421.03] | 348.17 [317.81, 398.79] | 358.00 [358.00, 358.00] |
| 250 | 1 | cohort | 5 | 2 | 12684 | 277.31 [226.69, 316.42] | 223.36 [179.55, 261.93] | 28.00 [26.00, 29.00] |
| 250 | 3 | full | 15 | 16 | 3101153 | 1473.21 [1014.27, 1631.29] | 1206.05 [1040.53, 1315.16] | 1074.00 [1074.00, 1074.00] |
| 250 | 3 | per-job | 15 | 16 | 12396 | 1144.29 [997.94, 1411.99] | 1134.57 [1039.22, 1323.24] | 1074.00 [1074.00, 1083.00] |
| 250 | 3 | cohort | 15 | 2 | 12684 | 434.98 [329.44, 575.30] | 1122.41 [838.55, 1200.82] | 80.00 [78.00, 84.00] |

The final grouping expands one set of buckets per distinct input tuple, then adds that tuple's observation count to each matching bucket. It preserves repeated observations. In the dense EXPLAIN the bucket stage returned 1,050 intermediate rows, versus 26,970 in the unweighted plan. The two captured EXPLAIN executions took about 281 and 294 ms respectively, with different planner estimates and buffer activity. These single plan captures explain intermediate cardinality and index use. The HTTP table measures end-to-end performance separately. The result-by-job and latest-review indexes were usable in the initial plan. Additional indexes need a larger tenant distribution and representative write-load measurements.

The unweighted candidate reduced request and payload fan-out but had a dense single-load median of 683.86 ms, compared with 495.65 ms for the D-08 route in that run. With three dense loads it had a 1,252.12 ms median and a higher database duration sum than the D-08 path. The first and second runs have different host timing. Use each run's paired baselines for comparison. The final dense three-load database median was 1,122.41 ms per group versus 1,134.57 ms for D-08, with overlapping ranges. Final aggregate JSON was about 1–2% larger than D-08 per-job summaries because of the sequence wrapper and coverage flags. It was 90.7% to 99.6% smaller than full results in the two fixtures. These are fixture results and support the additive read path and staged frontend integration. See the raw CSV files, two plans and reversible SQL-only change in `verification/d10/`.


---

## 2026-12-09 · D-10 Decision register (D10_DECISION_REGISTER.md)

**Date** 2026-12-09 · **Source** `D10_DECISION_REGISTER.md`

**What changed** ADR 077 onward for the D-10 Analytics work.

### D-10 decision register continuation

| ADR | Decision |
| --- | --- |
| 077 | Add a bounded scoped Analytics cohort read alongside the existing endpoints. Use the existing visible-job page to select the exact sample and retain D-08 checked-row semantics. Resolve scope and observations in a repeatable-read transaction. |
| 078 | Group checked observations in PostgreSQL using per-job URL result identity and latest manual review ID. Carry original/effective buckets and explicit partial and unavailable states. Integrate in the frontend after browser acceptance. |
| 079 | Preserve configurable cache freshness pending team reconciliation of the SRS five-minute figure and 168-hour default. Treat retention and deletion separately. |
| 080 | Carry forward lifecycle serialization, queue recovery, DNS binding and egress, worker sizing and persistent cache changes for separately scoped validation. |
| [081](#2026-12-09--adr-081-workspace-owner-delegation-081-workspace-owner-delegationmd) | Workspace Owners delegate operational work. |
| [082](#2026-12-09--adr-082-email-only-invitations-082-email-only-workspace-invitationsmd) | Workspace membership requires email invitation acceptance. |
| [083](#2026-12-09--adr-083-operator-to-system-admin-handoff-083-operator-to-admin-ticket-handoffmd) | Operators can transfer receiving-role tickets to System Administrators. |


---

## 2026-12-09 · D-10 Risk register (D10_RISK_REGISTER.md)

**Date** 2026-12-09 · **Source** `D10_RISK_REGISTER.md`

**What changed** Remaining optimization candidates and risks, such as lifecycle lock contention and the upload transaction.

### D-10 remaining optimization and risk register

| Candidate | Assessment and next evidence |
| --- | --- |
| Lifecycle contention | The shared transaction advisory lock serializes otherwise unrelated writes. The D-10 held-lock fixture isolates this property. Per-resource locks would need a single documented acquisition order and coverage across account/session revocation, membership, workspace archive, assignments, support and scan submission. Profile wait and hold separately before proposing the lock design. |
| Upload transaction | CSV/XLSX parse, URL normalization and classification already happen before the lifecycle lock. The transaction writes the batch, bulk-inserts rows and links duplicate groups. Capture lock wait, insert and duplicate-link time by file size and duplicate distribution. Preserve atomic authorization and full batch integrity. |
| PostgreSQL/Redis boundary | Job commit precedes queue enqueue. The synchronous failure handler and deterministic queue job IDs cover some outcomes. A process interruption or ambiguous enqueue can leave unreconciled work. Evaluate recovery against durable job intents, outbox dispatch, idempotent consumption and reconciliation under crash injection. Preserve accepted work and scope checks. |
| DNS and worker egress | Keep HTTP(S), credentials, per-hop host/address checks, environment restrictions and response limits. Resolver validation and socket resolution are currently separate. Evaluate address binding with Host/SNI and certificate verification, per-redirect checks, and deployer-controlled egress for local/reserved networks using synthetic fixtures and deployment acceptance. |
| Worker capacity | Five tasks per worker share DB, CPU and memory. The 2 MiB HTML cap bounds retained body bytes per fetch stage. Decode, DOM and evaluation allocations add memory. Measure process RSS, CPU, job queue lag and p50/p95 duration with mocked body sizes, errors and retries before changing concurrency. |
| Query indexes | Existing result-by-job and latest-review indexes plus unique analysis/evaluation links support the read path. Check plans and buffer use at realistic tenant distributions; weigh new index footprint and write amplification. Keep earlier catalog invariants. |
| Cross-job deduplication | Scoped cache reuse and selective overlap checks can skip work. Concurrent cold jobs can still repeat work across distinct batches. A scoped in-flight design needs lease/retry semantics plus keyword and evaluator inputs, while materializing each job's own observations. Distinct workspace/personal scopes and explicit refresh semantics matter. |
| Cache key variants | One scope/URL slot points at the latest real operational result. A matching completed evaluation requires keyword plus provider and model; the current model label carries the rubric version. A separate immutable evaluation key could include content, normalized keyword, provider, model and rubric, with storage growth, invalidation and lifecycle implications. Keep the approved design pending workload evidence. |
| Content hashes and conditional HTTP | The existing excerpt/extraction fingerprint can help compare extracted content, subject to its configured input bounds. A full evaluation fingerprint should represent exact evaluator inputs. Conditional HTTP may save body bytes for an origin representation with trustworthy ETag or Last-Modified. It still needs guarded requests at every hop, origin/variant binding, valid 304 handling and explicit refresh semantics. Neither technique establishes a freshness guarantee. |
| Retention and provider economics | Freshness gates reuse based on expiry and scope. Deletion, logging expiry policy and evaluation/provider usage are separate decisions. Keep live AI, billing, provider choice and legal approval paths pending. |


---

## 2026-12-09 · D-10 Frontend API and paper handoff (D10_FRONTEND_AND_PAPER_CHECKLIST.md)

**Date** 2026-12-09 · **Source** `D10_FRONTEND_AND_PAPER_CHECKLIST.md`

**What changed** How the frontend calls the new Analytics API, plus the paper handoff.

### D-10 frontend API and paper handoff

For Test #5 role, invitation and support changes, see the [post-D10 checklist](#2026-12-10--post-d10-frontend-and-paper-contract-post_d10_frontend_and_paper_checklistmd).

#### Kristoff · SEO Analytics

Continue calling `GET /api/jobs?page=1&pageSize=100` without a status filter. Keep its first-page job list, total and ordering for existing charts. Filter that page for COMPLETED, then take the first 15 IDs in response order. If there are zero IDs, display an empty sample and skip the second request. For a nonempty sample, call `GET /api/jobs/analytics?jobIds=14,12,11` with the same authenticated request helper. The second request uses a single scoped read snapshot. The list and summary requests have separate snapshots.

The response is `{ jobs, unavailableJobIds }`. Each visible job entry contains exactly the D-08 per-job fields plus `partial`. Job entries preserve requested order. Missing and inaccessible IDs share the same unavailable representation. HTTP 400 indicates malformed, out-of-range, duplicate or excessive IDs. HTTP 401 and 403 use the existing sign-in and SEO guards. Treat a server/network failure as unavailable coverage and keep the first-page charts visible. Retry the cohort with a fresh list if access or job state may have changed. A member may read archived workspace history under the existing read rules. Member export and mutation permissions still apply to their respective endpoints.

Display requested, available and partial job counts with checked versus selected coverage. Partial is true for a non-COMPLETED job or when checked rows are below selected rows. A FAILED job may carry checked observations when explicitly sampled elsewhere. Keep the current page's COMPLETED-only sample by default. Sum the count maps over available jobs for checked findings, evaluation labels, original/effective technical statuses and original failure types. Count each job's checked result separately even when scans share a batch or revisit a URL. Keep checked UNKNOWN and empty/missing buckets distinct from unavailable coverage. Use the effective map for the reviewed outcome view and the original map for automated outcomes. Keep the existing per-job Analytics, results, export and details calls for their respective workflows.

#### Kurt · browser and integration acceptance

- Verify empty, full, mixed unavailable, partial and failed-response states, including sign-out and membership changes between requests. Confirm 14 completed jobs inside a 100-row mixed page remain 14 even if older completed jobs exist.
- Compare graph counts with the D-08 per-job summaries. Include a revalidation child, checked UNKNOWN, a latest confirmation superseding an override, an incomplete job, and a URL repeated in independent jobs.
- Verify the first-page counts and timing charts, archived access, export/assignment guards, separate platform-role pages, support handoff, and production exclusion of demo credentials. Complete the inherited D-08/D-09 gates alongside this integration.

#### Paper, SRS and diagram checklist

| Reference | Revision for team review |
| --- | --- |
| UCFD Table 7, activity Figure 7, FR-7 group | Show first-page cohort selection, bounded scoped summary, checked status and original/effective views, partial and unavailable state. Separate Analytics reads, exports, and review writes. |
| Figures 10 and 27 | Keep the Analytics use case under the SEO role and workspace read scope. Keep platform dashboards distinct. |
| Figures 11–13 | Show an additive bounded API read and PostgreSQL aggregation in the API-to-database path. No data-model change. Preserve optional Mongo, Redis, worker, and mail roles. |
| Figures 14–15 | Carry forward the D-09 relational and document-model corrections and SQL-only constraints. |
| Table 6, Figure 6, cache SRS and paper claims | Record five minutes as the SRS figure pending a team decision. Record configurable 168-hour runtime default as current behavior. Explain future writes, scoped cache keys, selective revalidation and the distinction between freshness and retention. |
| Story/test evidence | Preserve IDs and attach coverage for partial and unauthorized cohorts, review precedence, revalidation selection, and exact caps. Record fixture metrics with the protocol and pending browser evidence. |

Amiel owns backend and evidence. Kristoff owns frontend integration. Kurt owns QA. The D-09 traceability matrix and D-08/D-09 checklists carry forward for the rest of the requirements.


---

## 2026-12-09 · D-10 verification (D10_VERIFICATION.md)

**Date** 2026-12-09 · **Source** `D10_VERIFICATION.md`

**What changed** Test and schema checks for D-10, run from the D-09 archive.

### D-10 verification

The input archive `TraceLink-20261209_Amiel_Discrepancy09-ArchitectureAlignment.zip` matched SHA-256 `7c625abd875d79b6ddb387a17d91a292729619d64156e1dc47fd1e8b3349adf0`. All 237 entries passed ZIP CRC inspection. D-09 architecture, requirements traceability, checklist, changelog and prior evidence informed the implementation.

#### Test and schema checks

| Suite | Node runner results |
| --- | ---: |
| D-01 Transactional email | 1/1 |
| D-02 Account lifecycle | 1/1 |
| D-03 Scan authorization | 8/8 |
| D-04 Cache revalidation | 6/6 |
| D-05 Manual override | 4/4 |
| D-06 Review assignment | 6/6 |
| D-07 Workspace permissions | 6/6 |
| D-08 Scope reconciliation | 5/5 |
| Cumulative D-01–08 | 37/37 |
| D-09 Mongo logger contract | 3/3 |
| D-10 Cohort, benchmark, lock and freshness | 5/5 |

Node counts include parent entries. Each D-01–08 and D-10 test database applied all 21 migrations. A second D-10 database applied all 21 for the weighted candidate. The Prisma Client came from a dependency tree with a matching lockfile. Its schema matched the Prisma-formatted D-10 source schema. The Prisma database diff was empty, and the fresh PostgreSQL catalog export passed all ten inherited SQL checks. The original D-09 evidence remains in place. D-04 repeated 20 cold, 0 warm and 4 selective operations in each of fetch, extraction and evaluation across four rounds. Circular-dependency warnings came from the queue stubs.

The new fixture checks first-page and job caps, duplicate and invalid IDs, same-identity unavailable responses, missing authentication, platform role rejection, archived member read authorization, membership removal, revalidation and failed-partial coverage, unchecked and duplicate-result suppression and checked UNKNOWN. It checks status precedence by review ID with out-of-order timestamps. The benchmark compares checked outputs during every measured load. The TTL fixture runs the production cache predicates against a controlled clock and in-memory database adapter. The lifecycle test applies the real shared advisory lock to independent callbacks with a synthetic 30 ms hold.

#### Reproduction and pending acceptance

See `verification/d10/run.ps1`, using the workspace layout and local prior dependency tree recorded there. For a new isolated host, install only the locked dependencies, generate Prisma Client from this archive, set up a fresh trusted loopback test cluster and point the runner's dependency and cluster paths to those copies. Run `summarize-benchmark.py` to extract the complete raw CSV. The D-09 fixtures use a separate local database per suite. The scripts reject unsupported D-10 database names and the runner uses test configuration.

Browser wiring and acceptance, deployed environment and production bundle/demo checks, live Redis worker/heartbeat and interruption recovery, live Mongo persistence and expiry, external email delivery, deployed DNS/egress checks, external AI/provider usage and legal/retention approval remain pending. The paper and original SRS are reference documents for the later team revision. The D-10 package is a backend checkpoint for that handoff.


---

## 2026-12-09 · Post-D10 Test #5 correction report (POST_D10_CORRECTION_REPORT.md)

**Date** 2026-12-09 · **Source** `POST_D10_CORRECTION_REPORT.md`

**What changed** Test #5 corrections: workspace Owner delegation, email-only invitations and the Operator handoff.

### TraceLink post-D10 correction report

The clean local integration branch and remote both pointed to `1887dd01529919fd8793102cd55ba66491bd19ae`. Corrections were made in an isolated copy of that commit. The source D10 ZIP had 279 entries and matched SHA-256 `51b5d353c17a053d25a24ae0d940f2c314748a2bed1285fdbadbaf52c94def40`. Its original verification logs are retained. The separate TraceLink-Work checkout had staged API work.

Reviewed Kurt's Project Defect Report 5, Rehan's updated UCFD v2 and the Test 5 alignment review. The approved workspace split supersedes the earlier UCFD wording that combines Owner and Workspace Admin. The reviewed alignment recommendations and chat history inform the recheck delegation assumption and the narrow Operator handoff interpretation.

- Workspace role corrections use current membership and the existing transaction lock. On transfer or database upgrade, newly ineligible open assignments become cancelled and retain their history.
- DEF03 requires email-addressed invitations and matching recipient acceptance. The retired direct-add endpoint provides a structured migration response for authorized owners.
- DEF05 expands only the Operator incident handoff path. An active Operator can report their own issue through the current requester route, and a role-routed technical ticket can advance to System Admin with a recorded note.
- DEF04 uses simplified terminology in the integration and paper checklist. DEF01 live AI and DEF06 chat remain deferred. The deterministic mock and API enums for existing scan results remain in use.
- Kristoff owns UI wiring and browser acceptance. Rehan can use the checklist directly for the paper and diagrams. The backend has no dependency on those edits.

See the verification directory for execution results. Team acceptance is pending.


---

## 2026-12-09 · ADR 081 Workspace Owner delegation (081-workspace-owner-delegation.md)

**Date** 2026-12-09 · **Source** `docs/adr/081-workspace-owner-delegation.md`

**What changed** The workspace Owner delegates operational work to Admins and Members.

### ADR 081 — Workspace Owner delegates operational work

A workspace membership applies only in its own workspace. OWNER manages the workspace, monitors its results and delegates review work. ADMIN supervises and performs operational work. MEMBER follows the workspace's current submission, refresh, review and export settings. Personal scope uses its existing rules.

Apply this policy in scan authorization and use the same checks to report workspace action capabilities. Use the established lifecycle transaction to order role changes, assignments, reviews and job admission. Preserve the outcome of a job admitted before a role change. Ownership transfer moves the former Owner to Member and cancels only open assignments held by the new Owner in the transferred workspace. Existing open Owner assignments are cancelled on upgrade. Keep terminal history and leave any reassignment to a manager. D07 pauses work when review permission is disabled and resumes eligibility when it is restored.

Owner delegation also covers stale marking, retry and revalidation. This was the prior checklist recommendation and is the implementation assumption for rechecks.


---

## 2026-12-09 · ADR 082 Email-only invitations (082-email-only-workspace-invitations.md)

**Date** 2026-12-09 · **Source** `docs/adr/082-email-only-workspace-invitations.md`

**What changed** Membership only through accepted email invitations. The legacy members endpoint returns HTTP 410.

### ADR 082 — Workspace membership requires invitation acceptance

The legacy POST members endpoint responds with HTTP 410 for the authorized Owner. Creation accepts email addressing and rejects account IDs. Bind every token to the recipient's account and the email stored at issuance. Acceptance requires an active eligible account, matching email, active workspace and an unrevoked, unexpired, unused token. Preserve existing memberships and pending legacy invitations. Since legacy rows stored only an account ID, the migration records that account's current email for those rows.

Keep the existing authenticated Owner delivery fallback and the no-store header. Only the intended recipient can use the code. Never log the email or token. Use a generic unavailable response for unusable acceptance tokens.


---

## 2026-12-09 · ADR 083 Operator to System Admin handoff (083-operator-to-admin-ticket-handoff.md)

**Date** 2026-12-09 · **Source** `docs/adr/083-operator-to-admin-ticket-handoff.md`

**What changed** Operators hand technical incidents to System Admin. Superseded by ADR 084 on 2026-12-10.

### ADR 083 — Operator can hand off a technical incident to System Admin

An active Operator can submit and track a personal support ticket through the usual requester routes. For a ticket routed to the Operator role by Support, an Operator can advance the handoff to System Admin with a note. Support routing to the technical role identifies the incidents eligible for this path. The role queue is the receiving assignment because the current model assigns escalations to roles.

The transaction checks current account status and role, locks the ticket, validates receiving role and state, and updates routing and handoff metadata together. Preserve Support's initial note, actor and timestamp and add separate fields for the Operator handoff. System Admin can resolve the transferred ticket. Support writes remain blocked after escalation. The prior receiving role loses write access on handoff.

Treat this as the narrow interpretation of Kurt's proposal. The Operator route accepts only ADMIN as the destination and blocks requester self-escalation. General support queue access and platform account authority stay with their existing roles.


---

## 2026-12-09 · Post-D10 verification (POST_D10_VERIFICATION.md)

**Date** 2026-12-09 · **Source** `POST_D10_VERIFICATION.md`

**What changed** Regression results for the Test #5 corrections across every discrepancy suite.

### TraceLink post-D10 verification

Node v24.20.0, Prisma 5.22.0 and PostgreSQL 16.16 on a dedicated loopback test cluster. The test dependency tree used the same API lockfile. Prisma Client was generated from the revised schema. The Node runner counts parent entries.

| Suite | Passing entries |
| --- | ---: |
| D01 transactional email | 1/1 |
| D02 account lifecycle | 1/1 |
| D03 scan authorization | 9/9 |
| D04 cache revalidation | 6/6 |
| D05 manual override | 4/4 |
| D06 review assignment | 7/7 |
| D07 workspace permissions | 6/6 |
| D08 scope reconciliation and Operator handoff | 6/6 |
| D09 logger contract | 3/3 |
| D10 cohort analytics and cache boundaries | 5/5 |
| Total | 48/48 |

All nine clean database suites applied 23 migrations each. Prisma schema diff was empty, and the catalog passed 10 inherited and 4 new checks. A separate populated D10 database applied the two new migrations and verified open Owner cancellation, member work and terminal history, existing memberships and pending invitation backfill. Logger tests used controlled fixtures. Email used a simulated provider. Worker tests used controlled queues and documents.

The source ZIP CRC check passed for all 279 paths. Its logs, lockfiles and environment examples were compared byte for byte with the delivered package.

Reproduction requires the locked API dependencies, a generated Prisma Client, and a dedicated local test cluster on port 55461 with statement duration logging for the D10 benchmark. Set TRACELINK_POSTD10_PG_PORT and TRACELINK_POSTD10_PG_LOG for the verification runners. For the upgrade check, supply the verified D10 API directory to run-upgrade.ps1 as D10Api. See the logs in verification/post-d10.

Test #6 team and browser acceptance, live delivery and infrastructure, live AI and chat remain pending.


---

## 2026-12-10 · Operator escalation alignment report (OPERATOR_ALIGNMENT_CORRECTION_REPORT.md)

**Date** 2026-12-10 · **Source** `OPERATOR_ALIGNMENT_CORRECTION_REPORT.md`

**What changed** Final Operator escalation alignment, built from the Test #5 archive.

### TraceLink final Operator escalation alignment

#### Baseline and scope

The local Test 5 archive SHA-256 is `4e2aea4c8fe4c8207333c168342be44b4dc6c1d4631555e41773b854f051af3b`. All 319 entries passed CRC checks. Its 214 Git-tracked paths matched `52fde15a11c97a863591e2e1b8dd505f34780611`, with nine CRLF-only differences. GitHub returned that commit for `20261209_Amiel_PostD10-Test5Corrections`. Default HEAD `db68817f5adc0955b3005dcd053b49903545a495` was an ancestor containing Kristoff's merge. The separate staged TraceLink checkout and Kristoff import were left in place. This isolated copy uses the approved checkpoint and includes its verification evidence.

#### API contract

All paths below are under `/api`. Every response carries `X-Request-Id`. Errors handled by the support ticket result helper also include `correlationId`. Shared authentication and role errors use the existing response shape. The old Operator forwarding path falls through to the API's `404 ROUTE_NOT_FOUND`.

| Purpose | Method and path | Active role |
| --- | --- | --- |
| Create ordinary ticket | `POST /support/tickets` | Any signed-in requester |
| Create direct escalation | `POST /support/tickets/direct-escalation` | Operator |
| My Tickets | `GET /support/tickets` and `GET /support/tickets/:ticketId` | Requester only |
| Ordinary queue | `GET /support/queue` | Support |
| Assign or resolve ordinary ticket | `PATCH /support/queue/:ticketId/assignment` or `/resolution` | Support |
| Escalate ordinary ticket | `PATCH /support/queue/:ticketId/escalation` | Support |
| Escalated tickets | `GET /support/escalations` | System Administrator |
| Resolve escalation | `PATCH /support/escalations/:ticketId/resolution` | System Administrator |

##### Operator direct submission

Set `Idempotency-Key` to one UUID v4 per submission intent. Reuse it after a timeout or network retry. Use a new key for a new incident. The key is scoped to the requester and omitted from ticket responses. Required fields are `subject` (1–150), `description` (1–4000), `issueType` and `note` (1–2000). Text is trimmed and rejects embedded NULs. `severity` defaults to `MEDIUM` and accepts `LOW`, `MEDIUM`, `HIGH`, or `CRITICAL`. Omit `workspaceId`, use null, or send the numeric ID of a workspace the Operator belongs to. The direct route accepts `TECHNICAL_INCIDENT`, `SCAN_PROBLEM`, and `RESULTS_REPORTS`. `TECHNICAL_INCIDENT` covers platform or worker issues that lack a more specific technical category. The server validates the declared class and justification. Admin judges the incident evidence.

```json
{
  "subject": "Scan worker heartbeat stopped",
  "description": "The worker dashboard reports no heartbeat after the scheduled restart.",
  "issueType": "TECHNICAL_INCIDENT",
  "severity": "HIGH",
  "note": "Restoring the worker requires administrator access."
}
```

The server creates one `OPEN` ticket, fixes `requesterId` and `escalatedById` to the caller, sets `escalatedToRole` to `ADMIN`, records the note and timestamp, and leaves `assigneeId` empty. Response is `201 {"ticket":{...}}`. Same-key normalized replay returns `200` with that ticket's current state, including after resolution. A same-key payload conflict returns `409 IDEMPOTENCY_CONFLICT`. A workspace that was deleted can clear the stored workspace reference, so replay of the original attachment may conflict. My Tickets still provides access to the ticket.

| Status | Error or condition |
| --- | --- |
| 400 | `INVALID_TICKET` for a missing or invalid subject or description |
| 400 | `INVALID_TICKET_CATEGORY` for an invalid technical type or severity |
| 400 | `INVALID_DIRECT_ESCALATION` for a missing or invalid note or key, or extra fields such as `requesterId`, `ticketId`, `assigneeId` or `toRole` |
| 400 | `INVALID_TICKET_WORKSPACE` for an invalid ID or workspace outside current membership |
| 401 | Missing, invalid, revoked or expired session, or inactive account |
| 403 | Existing internal role denial for a non-Operator. `OPERATOR_REQUIRED` if the role fails the transactional recheck |
| 409 | `IDEMPOTENCY_CONFLICT` for the same requester/key with different normalized inputs |

##### Support and Administrator transitions

Support sends `{"toRole":"ADMIN","note":"Evidence and reason for escalation"}` to the ordinary escalation endpoint. Success is 200. Wrong destination, invalid ID or invalid note is `400 INVALID_SUPPORT_ESCALATION`. The ordinary queue contains tickets with no escalation destination. Support gets 404 when attempting to update a directly escalated incident. A stale ordinary transition on a Support-origin escalation gets 409. Admin sends `{"resolution":"Fix and outcome"}` to the escalation resolution endpoint and receives 200. A missing or out-of-scope ticket gets 404. Terminal and duplicate transitions get `409 TICKET_RESOLVED` or `409 TICKET_ESCALATED`. An assigned ordinary ticket keeps its assignment as historical context after escalation. Requesters can still read and track their tickets.

The application emits `TICKET_ESCALATED` (direct action `OPERATOR_DIRECT_ESCALATION`, Support action `ESCALATE_TICKET`) and `ESCALATION_RESOLVED` for committed changes using the request correlation ID. Idempotent replay does not emit another escalation event. Optional security log delivery depends on the existing logger configuration. The database retains the ticket and audit fields independently. Ordinary submissions retain their existing behavior, including accepting separate reports with identical text.

#### Migration and history

Migration `20261210100000_operator_escalation_alignment` records `legacyReroutedAt` and `legacyRerouteReason = SYSTEM_OPERATOR_TO_ADMIN_ALIGNMENT` for unresolved Operator-routed rows. The reason identifies a system action from Operator to Admin. The original escalation actor, timestamp, note, status and assignee remain available. Previously resolved Operator records stay visible to their original requester as history. Previously completed Operator-to-Admin handoff data remains intact. Existing workspace, invitation and scan policies follow the Test 5 checkpoint.

- [ADR 084](#2026-12-10--adr-084-system-administrator-owns-escalations-084-operator-escalation-alignmentmd)
- [Verification report](#2026-12-10--operator-escalation-verification-operator_alignment_verificationmd)
- [Frontend checklist](#2026-12-10--post-d10-frontend-and-paper-contract-post_d10_frontend_and_paper_checklistmd)
- [Paper and RBAC handoff](#2026-12-10--operator-escalation-team-handoff-operator_alignment_team_handoffmd)
- [Test 6 cases](#2026-12-10--kurts-test-6-cases-post_d10_test6_checklistmd)


---

## 2026-12-10 · ADR 084 System Administrator owns escalations (084-operator-escalation-alignment.md)

**Date** 2026-12-10 · **Source** `docs/adr/084-operator-escalation-alignment.md`

**What changed** Only System Administrators receive and resolve escalations. Supersedes ADR 083.

### ADR 084 — System Administrator ownership of ticket escalations

Date 2026-12-10. Accepted for the Operator escalation checkpoint. Supersedes the routing and authorization decision in [ADR 083](#2026-12-09--adr-083-operator-to-system-admin-handoff-083-operator-to-admin-ticket-handoffmd).

#### Decision

Active Platform Operators can submit and track an ordinary ticket or create their own technical incident directly in the System Administrator escalation queue. Direct creation requires justification and fixes the requester and escalator to the authenticated account. It creates a new ticket and accepts no existing ticket ID or routing fields. IT Support triages, assigns and resolves ordinary tickets and can escalate unresolved tickets to System Administrator. System Administrator alone can receive and resolve escalations. My Tickets remains requester-scoped across both paths.

The API adds a dedicated endpoint so existing ordinary submissions retain their semantics. It uses a requester-scoped UUID v4 idempotency key and a database uniqueness constraint. The lifecycle transaction rechecks active account, current session and role, then uses the existing ticket row lock for transitions. Retry with the same normalized payload returns the existing ticket. A conflicting payload gets 409. The persisted escalation actor, note and timestamp provide an audit record even when optional security logging is disabled.

#### Upgrade

The migration treats an unresolved ticket whose current destination is Operator as pending administrative work. It preserves its status, requester, assignee, note, initiating actor and original escalation time. It updates the destination and records a system reroute timestamp and reason on the same row. Resolved Operator tickets, previously forwarded tickets, ordinary tickets and their historical fields retain their values. Keep the Operator role enum value and ADR 083 handoff columns for compatibility. A database constraint prevents an unresolved ticket from returning to the legacy Operator destination.

Deploy migration 24 and the aligned API together. The database constraint intentionally rejects legacy writers that try to create active Operator escalations. The API report includes the payload, responses and integration details.


---

## 2026-12-10 · Operator escalation team handoff (OPERATOR_ALIGNMENT_TEAM_HANDOFF.md)

**Date** 2026-12-10 · **Source** `OPERATOR_ALIGNMENT_TEAM_HANDOFF.md`

**What changed** Who can do what across System Administrator, IT Support and Platform Operator.

### TraceLink Operator escalation handoff

| Internal operation | System Administrator | IT Support | Platform Operator |
| --- | --- | --- | --- |
| Monitor application, database, queue and worker health | Yes | Yes | Yes |
| Submit ordinary ticket and track own tickets | Yes | Yes | Yes |
| Create own direct technical escalation | No | No | Yes |
| View ordinary Support Queue and triage, assign or resolve ordinary tickets | No | Yes | No |
| Escalate an unresolved ordinary ticket to System Administrator | No | Yes | No |
| Receive and resolve escalated tickets | Yes | No | No |
| Manage platform accounts, roles and status, and restore archived accounts | Yes | No | No |
| Inspect administrative scan jobs, revalidate, run integrity checks or read security events | Yes | No | No |
| Read operational system, processing and AI event logs when configured | Yes | No | Yes |

The My Tickets scope uses the signed-in requester ID. Account management requires the System Administrator platform role. The workspace-role matrix and email-only invitation contract are in the [frontend checklist](#2026-12-10--post-d10-frontend-and-paper-contract-post_d10_frontend_and_paper_checklistmd).

```mermaid
flowchart TD
    R[Signed-in requester] --> O[Submit ordinary ticket]
    P[Active Platform Operator] --> O
    P --> D[Escalate own technical incident with justification]
    O --> S[IT Support Queue: Open or Assigned]
    S --> Q{Support can resolve?}
    Q -->|Yes| SR[Support resolves]
    Q -->|No, record evidence| A[System Administrator Escalated Tickets]
    D --> A
    A --> AR[System Administrator resolves]
    O -.-> M[Requester tracks their own ticket in My Tickets]
    D -.-> M
    SR -.-> M
    AR -.-> M
```

#### Amiel — backend

Use the [correction report](#2026-12-10--operator-escalation-alignment-report-operator_alignment_correction_reportmd) for the complete API contract. Coordinate migration 24 and backend deployment in the same release window.

#### Kristoff — frontend

Use [the updated integration checklist](#2026-12-10--post-d10-frontend-and-paper-contract-post_d10_frontend_and_paper_checklistmd). The Operator has Report Incident and My Tickets. Both submission modes are available on Report Incident. System Administrator has Escalated Tickets and its resolution action.

#### Rehan — exact UC-07 replacements for UCFD v5

In Table 9, retain the title and stakeholders. Keep the existing health, Users and Access, integrity, and log workflows. If a log association includes both types, label security events Admin-only and operational system, processing and AI event logs Admin or Operator when configured. Replace the ticket-related text in the following fields.

| Field | Replacement text |
| --- | --- |
| Scenario | A signed-in requester submits and tracks an ordinary support ticket. An active Platform Operator may submit an ordinary ticket to IT Support or directly escalate their own technical incident to the System Administrator with justification. IT Support triages, assigns and resolves ordinary tickets and escalates unresolved tickets to the System Administrator. Only the System Administrator receives and resolves escalations. Platform health monitoring and administrative functions follow the role assignments in UC-07. |
| Triggering Event | A requester selects Submit Ticket or My Tickets, a Platform Operator selects Report Incident, or an authorized internal actor opens their assigned operations queue or administrative function. |
| Brief Description | TraceLink routes ordinary tickets to IT Support for triage, assignment and resolution. IT Support can escalate an unresolved ticket to the System Administrator with supporting evidence. An active Platform Operator can create and directly escalate their own technical incident with a required justification. All escalations enter the System Administrator queue for resolution. Each requester can track their own tickets. |
| Related Use Cases | Submit and Track Own Ticket, Triage and Resolve Ordinary Ticket, Escalate Unresolved Ordinary Ticket to System Administrator, Directly Escalate Own Technical Incident, Receive and Resolve Escalated Ticket, Monitor System and Worker Health, Manage Platform User Accounts and Roles, Verify Stored Data Integrity, Review Structured System and Security Logs. |
| Preconditions, ticket clauses | The requester has an active account and valid session. Any attached workspace must be one the requester belongs to. Direct escalation requires the active Platform Operator role, an incident in an allowed technical category and a justification. Support may act on unresolved ordinary tickets. Receiving and resolving escalations requires the System Administrator role. |
| Postconditions, ticket clause | The ticket has a requester-scoped record. IT Support resolves an ordinary ticket or transfers it to System Administrator. Direct Operator escalation starts in the System Administrator queue. Only System Administrator can resolve tickets after escalation. The requester sees the updated state in My Tickets. |
| Exceptions, ticket clauses | Reject invalid sessions, missing justification, unsupported categories, out-of-scope workspaces, cross-account ticket reads, attempts to route to Operator, and attempts by unauthorized roles to receive, forward or resolve escalations. A repeated direct submission using the same key and payload returns the existing ticket. A conflicting payload or stale transition is rejected. Keep the existing administrative and health exceptions. |

Replace the first three ticket Actor steps and their System counterparts with these four paired steps. Renumber subsequent non-ticket steps.

| Actor | System |
| --- | --- |
| 1. Requester selects Submit Ticket, supplies details and optionally selects a workspace. The requester opens My Tickets to view progress. | 1. Validate account, ticket fields and workspace membership. Create an ordinary ticket in the IT Support Queue and expose it to the requester in My Tickets. |
| 2. Platform Operator selects Report Incident, chooses Direct escalation, enters their technical incident details and justification, and submits. | 2. Verify active Operator and scope, create one incident owned by the caller, record the justification and route it to System Administrator. Show it in the caller's My Tickets. |
| 3. IT Support reviews an ordinary ticket and can assign it to active Support. Support resolves it or escalates the unresolved ticket with evidence. | 3. Lock the ticket and validate its state. Save the assignment or resolution, or route the escalation exclusively to System Administrator. |
| 4. System Administrator opens Escalated Tickets, reviews either escalation path and enters a resolution. | 4. Verify System Administrator role and an unresolved Admin-routed ticket, record the resolution, and make the result visible in the requester's My Tickets. |

**UCD** — Associate the Platform Operator with Monitor System and Worker Health, Submit Ordinary Ticket, Track Own Tickets and Directly Escalate Own Technical Incident. Associate IT Support with Triage Ordinary Tickets, Assign Ordinary Ticket, Resolve Ordinary Ticket, and Escalate Unresolved Ordinary Ticket. Associate only System Administrator with Receive Escalated Ticket and Resolve Escalated Ticket. Keep the separate System Administrator account, integrity and log associations. Associate the SEO or workspace requester with Submit Ordinary Ticket and Track Own Tickets.

**Activity diagram** — Use Requester, Platform Operator, IT Support, TraceLink and System Administrator swimlanes. In the Operator lane branch on Ordinary ticket or Direct technical escalation. The ordinary branch joins the ordinary Support submission flow. The direct branch requires justification and enters Admin Escalated Tickets immediately. From Support triage, the resolvable branch ends in Support resolution and the unresolved branch captures evidence and reaches the same Admin queue. Only the Admin lane resolves escalated cases. Both closure paths update requester-visible status.

**SRS FR-8.2 replacement for ticket routing** — “TraceLink shall allow active users to submit ordinary tickets to IT Support and view tickets they submitted. IT Support shall triage, assign and resolve ordinary tickets or escalate an unresolved ticket exclusively to the System Administrator with an evidence note.”

**SRS FR-8.8 replacement for escalation roles** — “TraceLink shall allow an active Platform Operator to create and directly escalate their own technical incident to the System Administrator with a required justification. The System Administrator shall be the sole recipient and resolver of escalated tickets from either path. TraceLink shall deny Platform Operators access to the general Support Queue, escalated-ticket inbox, ticket assignment, forwarding and resolution actions, other requesters' tickets, and platform account administration. A requester shall retain access to their submitted ticket throughout its lifecycle.”

#### Kurt — Test 6

Use the [updated cases](#2026-12-10--kurts-test-6-cases-post_d10_test6_checklistmd) for browser and API acceptance, including simultaneous submission and resolution and a populated upgrade.


---

## 2026-12-10 · Operator escalation verification (OPERATOR_ALIGNMENT_VERIFICATION.md)

**Date** 2026-12-10 · **Source** `OPERATOR_ALIGNMENT_VERIFICATION.md`

**What changed** Nine clean databases with 24 migrations, plus a populated Test #5 fixture database.

### Operator escalation alignment verification

The final API was verified with Node 24.20.0, Prisma 5.22.0 and PostgreSQL 16.16. Nine clean databases on a dedicated loopback cluster each applied 24 migrations. A separate populated fixture database started from the exact 23-migration Test 5 baseline.

#### Cumulative regression

| Suite | Passing entries | Parent entries included |
| --- | ---: | ---: |
| D01 Transactional email | 1/1 | 0 |
| D02 Account lifecycle | 1/1 | 0 |
| D03 Scan authorization | 9/9 | 1 |
| D04 Cache revalidation | 6/6 | 1 |
| D05 Manual override | 4/4 | 1 |
| D06 Review assignment | 7/7 | 1 |
| D07 Workspace permissions | 6/6 | 1 |
| D08 Scope and Operator escalation | 8/8 | 1 |
| D09 Logger contract | 3/3 | 0 |
| D10 Cohort analytics | 5/5 | 1 |
| Total | 50/50 | 7 |

There were 43 leaf test entries and seven parent entries. The four ticket subtests are included in D08. Assertions cover ordinary Operator submission and Support triage, Admin-only escalation, invalid roles or sessions, requester and workspace isolation, rejection of the retired forwarding route, and correlation propagation. The direct submission race returned one 201 and one 200 for a single ticket and emitted one escalation event. Each duplicate Support escalation and Admin resolution race returned one 200 and one 409. The suite exercises the Express API using disposable accounts and fixture data.

#### Upgrades, schema and logs

- Populated Test 5 upgrade applied migration 24. The open and assigned Operator tickets moved to Admin with a timestamp and system reason. The resolved Operator, prior Operator-to-Admin and ordinary tickets retained their pre-upgrade values. The database rejected an attempt to return an active row to the Operator destination.
- Prisma schema diff was empty. All 18 catalog checks passed, including four new checks for the unique requester key and escalation invariants. The PostgreSQL catalog dump covers the database-only constraints.
- The logger contract passed 3/3, included in the cumulative count. D08 observed the ticket event before optional persistence and verified its request correlation ID. Persistent MongoDB delivery was outside this disposable run.
- The Test 5 archive verified at 319 CRC-clean entries. The cumulative package retains all prior paths, migrations, logs, lockfiles and environment examples. See the companion package hash in the delivery message.

Run logs and scripts are under [verification/operator-alignment](verification/operator-alignment). [Run status](verification/operator-alignment/run-status.log) lists migration and test exit codes. See the [targeted API log](verification/operator-alignment/scope-reconciliation.log), [populated upgrade log](verification/operator-alignment/populated-upgrade.log), [catalog checks](verification/operator-alignment/catalog-checks.log), [Prisma diff](verification/operator-alignment/prisma-diff.log) and [logger contract](verification/operator-alignment/logger-contract.log).

#### Reproduction and limits

Generate Prisma Client from the packaged schema using the unchanged locked dependencies. Use a dedicated PostgreSQL 16 cluster on loopback port 55462 with statement duration logging. Set TRACELINK_OPERATOR_ALIGNMENT_PG_PORT to 55462 and TRACELINK_OPERATOR_ALIGNMENT_PG_LOG to its log path. Run `verification/operator-alignment/run.ps1`. For the populated check, run `run-upgrade.ps1 -Test5Api <verified Test 5 API directory>` against the same disposable cluster.

The run used simulated email, controlled queues and documents, and local fixtures. Cumulative API and database verification is complete. Integrated browser acceptance remains with Kurt after Kristoff wires the two Operator paths. Rehan has exact paper replacements in the handoff. Node emitted existing circular dependency warnings from the scope test's queue stub. Frontend runtime, production data, live providers, and external notifications were outside verification.


---

## 2026-12-10 · Post-D10 frontend and paper contract (POST_D10_FRONTEND_AND_PAPER_CHECKLIST.md)

**Date** 2026-12-10 · **Source** `POST_D10_FRONTEND_AND_PAPER_CHECKLIST.md`

**What changed** Frontend and paper contract with the workspace role table and the final Operator decision.

### TraceLink post-D10 frontend and paper implementation contract

Use alongside the cumulative D10 frontend and paper checklist. This checklist incorporates Test 5 workspace and invitation corrections and the final Operator escalation decision.

| Active shared workspace operation | Owner | Workspace Admin | Member |
| --- | --- | --- | --- |
| Read workspace scans, results, history and analytics | Yes | Yes | Existing read scope |
| Upload and start | Delegate | Yes | Submit toggle |
| Retry, revalidate, mark cache stale | Delegate | Yes | Refresh toggle |
| Perform manual review or receive assignments | Delegate | Yes | Review toggle and active eligibility |
| Manage review assignments | Yes | Yes | No |
| Export | Yes | Yes | Export toggle |
| View directory | Yes | Yes | No |
| Invite, revoke, remove, change membership roles | Yes | No | No |
| Edit workspace, change permissions, transfer, archive, restore, delete | Yes, with lifecycle checks | No | No |

Kristoff should drive controls from each workspace's role, status, and capabilities in GET /workspaces. The response includes submitScans, refreshScans, review, receiveReviewAssignments, manageReviewAssignments, viewMemberDirectory, export, manageInvitations, manageMembers, editSettings, editPermissions, transferOwnership, archive, restore and delete. Lifecycle actions still require the existing confirmations and dependency checks. Archived workspaces preserve scoped history, directory and eligible export. Show Restore to the Owner. Keep owner navigation focused on monitoring, results, reports, review assignment management and workspace administration. Keep personal scan and review navigation available. Assigned to Me spans eligible memberships in other workspaces and preserves scoped history under the existing history rules. Do not hide Assigned to Me globally based on ownership of any workspace.

Send POST /workspaces/:workspaceId/invitations with email. Show pending delivery and recipient acceptance through POST /workspace-invitations/accept. Existing client copy-code fallback is owner-only. Keep member role changes in the membership endpoint after acceptance.

#### Kristoff's ticket screens

- Platform Operator navigation includes **Report Incident** and **My Tickets**. Remove the Operator Escalated Tickets inbox and all receive, assign, forward and resolve controls. Restrict Support Queue to IT Support and Users and Access to System Administrator.
- **Report Incident** offers **Submit to IT Support** (ordinary `POST /api/support/tickets`) and **Escalate to System Administrator** (direct `POST /api/support/tickets/direct-escalation`). The ordinary path uses the existing fields. The direct path shows a technical issue category and a required 1–2000 character justification, supplied as `note`. Display System Administrator as the fixed destination.
- For a direct submission, generate one UUID v4 `Idempotency-Key` and reuse it for the same incident after a timeout. Disable repeated clicks while the request is pending. A 201 creates the ticket and a 200 replay returns that same record. On a conflicting key, keep the form data and ask the user to confirm a new submission.
- **My Tickets** uses `GET /api/support/tickets` and `GET /api/support/tickets/:ticketId`. Display current status, escalation destination when present, and resolution. Historical tickets may show a legacy Operator destination or a system reroute. Refresh after creation and when reopening the list.
- **IT Support** uses the ordinary queue and keeps Assign and Resolve for ordinary tickets. Unresolved tickets can use **Escalate to System Administrator**, with required evidence and fixed `toRole: "ADMIN"`. After escalation, refresh the ordinary queue. On a 409, refresh state.
- **System Administrator** is the only role with **Escalated Tickets** and **Resolve Escalated Ticket**. Use `GET /api/support/escalations` and `PATCH /api/support/escalations/:ticketId/resolution`. Show both origins in the same queue and keep terminal tickets read-only.
- Use [the API contract](#2026-12-10--operator-escalation-alignment-report-operator_alignment_correction_reportmd) for sample payloads and request IDs.

| Response code | Meaning |
| --- | --- |
| 403 WORKSPACE_OWNER_DELEGATION_REQUIRED | Owner attempted an operational action or was selected as assignee |
| 403 WORKSPACE_PERMISSION_DISABLED | Member action toggle is off |
| 403 WORKSPACE_OWNER_REQUIRED | Owner-only settings or membership operation |
| 403 WORKSPACE_DIRECTORY_ROLE_REQUIRED | Directory requires Owner or Workspace Admin |
| 403 REVIEW_ASSIGNMENT_MANAGER_REQUIRED | Assignment mutation requires Owner or Workspace Admin |
| 409 WORKSPACE_ARCHIVED | Workspace is read-only |
| 409 WORKSPACE_STATE_CHANGED | Reload after a concurrent role or state change |
| 410 WORKSPACE_INVITATION_REQUIRED | Switch legacy direct-add to email invitation |
| 400 WORKSPACE_INVITEE_EMAIL_REQUIRED | Supply email addressing only |
| 404 WORKSPACE_INVITEE_UNAVAILABLE | No eligible recipient account |
| 400 INVALID_DIRECT_ESCALATION | Supply the required justification and UUID v4 key, with incident fields only |
| 400 INVALID_TICKET_CATEGORY or INVALID_TICKET_WORKSPACE | Check incident category, severity and workspace scope |
| 400 INVALID_SUPPORT_ESCALATION | Supply the Admin destination and an evidence note |
| 409 IDEMPOTENCY_CONFLICT | This key already identifies a different submission |
| 409 TICKET_ESCALATED or TICKET_RESOLVED | Refresh current ticket state |

Failed invitation acceptance returns generic 404 with INVALID_OR_EXPIRED_INVITATION for unusable tokens. Out-of-scope IDs remain unavailable. Revalidation preview exposes permissionDisabled and permissionCode. Assignment history can include cancellation reason ASSIGNEE_BECAME_OWNER.

#### Rehan’s UCFD, UCD, SRS and activity updates

Use separate Workspace Owner and Workspace Admin actors throughout. In UC-02 limit shared submission to Admin and eligible Member. In cache and recheck flows show Owner delegation. In results and manual review flows distinguish review management from performing a review. In UC-06 make membership, invitations, permission toggles, settings and lifecycle Owner-only. Model email invitation, recipient acceptance and expiry or revocation, with no direct membership creation. Show ownership transfer cancelling the new Owner's open tasks and keeping history. For UC-07 use the exact UCFD, UCD, activity diagram and SRS replacements in the [team handoff](#2026-12-10--operator-escalation-team-handoff-operator_alignment_team_handoffmd). For DEF04 use plain terms such as scan result, manual review and recheck while keeping existing API enum values.


---

## 2026-12-10 · Kurt's Test #6 cases (POST_D10_TEST6_CHECKLIST.md)

**Date** 2026-12-10 · **Source** `POST_D10_TEST6_CHECKLIST.md`

**What changed** Acceptance cases for Test #6.

### Kurt’s Test #6 cases

1. Create a shared workspace. As Owner, attempt upload, batch start, retry, recheck, stale marking and manual review in both UI and API. Expect delegation denials and no writes. Verify results, history, analytics, export and assignment management remain available.
2. As Workspace Admin, submit a scan, perform a recheck and review, receive and manage assignments, export and read the directory. Attempt invite, revoke, remove, role change, settings, permissions, transfer, archive, restore and delete. Verify denials and unchanged state.
3. Toggle each Member permission independently. Verify action denials, stable read scope, review assignment pause and resume, and archived read-only behavior. Try a known ID from a workspace the caller cannot access.
4. Give the Owner a personal batch and an Admin or Member membership in another workspace. Verify the usual actions and Assigned to Me in that other scope. Transfer ownership while racing assignment admission or completion. Verify only newly ineligible open tasks in the transferred workspace are cancelled, with history and explicit reason. Verify already admitted scans finish and further admission uses the new membership.
5. Attempt direct add with Owner, Admin and outsider sessions. Owner gets 410, Admin gets 403, outsider gets 404. Try ID-only and mixed addressing. Confirm email-only invite has no membership before acceptance. Test wrong account, changed email, revoked and expired token, replay, and simultaneous acceptance. Verify archived workspaces block creation and invalidate pending invites. Check other memberships and unrelated responses for data leakage.
6. Run the Operator and Support acceptance cases below.
7. Verify the deterministic mock still runs. Keep live AI and chat out of this acceptance run. Check plain-language labels while API enum values remain stable.

#### Operator escalation acceptance cases

| Case | Steps | Expected result |
| --- | --- | --- |
| 6a Ordinary Operator path | As an active Operator, choose Report Incident and Submit to IT Support. Open My Tickets. As Support, triage, assign to active Support and resolve. | 201 ordinary ticket, Support queue entry, and requester-visible resolution. Admin escalation queue has no entry. |
| 6b Direct Operator path | As an active Operator, choose Direct escalation, select a technical category, add justification and submit. Check My Tickets and the Admin and Support queues. | 201, one OPEN ticket for the Operator with Admin destination, stored justification, escalation actor and timestamp. Admin sees the ticket. Support queue excludes it. |
| 6c Validation | Submit missing, blank and overlength notes, nontechnical category, invalid key, forged requester, ticket ID and recipient fields, and a workspace outside membership. Repeat with an expired or inactive Operator session and other active roles. | 400 on bad inputs or workspace, 401 for unusable sessions, 403 for wrong roles. Compare ticket counts before and after. |
| 6d Support escalation | As Support, escalate an unresolved ordinary ticket with evidence. Try legacy Operator destination, blank note and repeat the allowed Admin escalation. | 400 on bad destination or note, 200 for Admin routing, and 409 on the second transition. My Tickets tracks it. |
| 6e Role isolation | As Operator, check ordinary and escalated queue URLs, assignment, resolution and platform account administration. Try the old forwarding endpoint and another requester's known ID. As Support, try reading and mutating a direct Admin incident. | 403 for restricted roles and role endpoints, 404 for retired forwarding and cross-account detail. Support's ordinary write routes return 404 for a directly escalated ticket. |
| 6f Admin final resolution | Resolve each escalation origin in the Admin queue. Repeat using Operator and Support identities and then repeat as Admin. | Only Admin can resolve. The requester sees both route and final resolution. Admin repeat is 409. Compare error correlation ID with the request ID when returned in JSON. |
| 6g Submission race | Send two direct submissions for the same requester and UUID v4 key concurrently. Retry using changed details and then recheck My Tickets. | One 201 and one 200 with the same ticket ID, a changed-payload retry returns 409, and the original request creates one ticket and one escalation event. |
| 6h Transition race | Race two Support-to-Admin updates and two Admin resolutions on their respective valid states. | Each pair has one winner and one 409. Preserve the successful transition and audit data. |
| 6i Populated upgrade | On disposable PostgreSQL, seed Test 5 with open and assigned Operator-routed tickets, a resolved Operator-routed ticket, an already-forwarded Admin ticket and an ordinary ticket. Apply migration 24 and inspect the Support and Admin queues and My Tickets. | Both unresolved rows move to Admin with the system reroute reason and timestamp. The other three rows retain their histories, with the original requester, note, actor, resolution, handoff data and assignee available as applicable. |


---

## 2026-12-10 · Frontend integration notes (FRONTEND_D10_INTEGRATION.md)

**Date** 2026-12-10 · **Source** `FRONTEND_D10_INTEGRATION.md`

**What changed** Kristoff's frontend integration with the D-10 backend. Started 9 Dec; the newest section (10 Dec) covers the Operator alignment.

### Frontend integration with the D-10 backend

Kristoff, 9 Dec 2026. Follows Amiel's *Frontend Integration Guide for Kristoff* (D-10).

#### What this package is

- **Backend (`tracelink-api`):** unchanged from Amiel's D-10 zip (`TraceLink-20261209_Amiel_Discrepancy10-AlgorithmOptimization.zip`). No authorization, retention or cache policy was changed.
- **Frontend (`tracelink-web`):** 17 files changed so the UI uses the D-10 contracts. The design system (dark teal, panels, pills, buttons) is unchanged; new blocks reuse the existing tokens.

#### Changes by work package

##### WP1: sessions, auth and accounts
- **`services/api.js`:**
  - Errors now carry `code`, `correlationId` and `retryAfter`.
  - A 429 adds "Try again in N seconds"; a 5xx adds "(Reference: …)".
  - A 401 on a request that carried a password keeps the form (wrong password). `REAUTHENTICATION_REQUIRED`, or any other 401, signs out.
- **Users and access:** role and status edits ask for the admin's own password. The field appears only after a change. Plain-language messages for:
  - `LAST_ACTIVE_ADMIN`
  - `ADMIN_REAUTHENTICATION_REQUIRED`
  - `ACTIVE_SCAN`
  - `ACTIVE_SUPPORT_ASSIGNMENT`
  - `TRANSFER_OWNERSHIP_REQUIRED`
  - `ACCOUNT_DELETED`
- **Account:** archive and delete copy matches ACCOUNT_LIFECYCLE.md. Delete closes the account and keeps records de-identified; it is not recoverable. Blockers are explained.
- **Links:** after a password reset the local session is cleared too. Invitation emails are labelled "Email submitted". Invite links (`#/workspaces?invite=`) survive sign-in.

##### WP2: workspaces
- **Restore** needs the owner's password and sends `expectedArchivedAt` exactly as the server returned it.
- **Transfer** needs the owner's password.
- **Archive** asks for confirmation on the page.
- **Member permissions** (new, owner only): four toggles saved with `PATCH /workspaces/:id/permissions`.
- **Conflicts:** `WORKSPACE_STATE_CHANGED` and `WORKSPACE_PERMISSION_DISABLED` reload the workspace instead of retrying.
- **Gating:** New scan hides workspaces where `capabilities.submitScans` is false. Fresh Links disables "Mark stale" when the workspace is archived or `capabilities.refreshScans` is false.

##### WP3: scans and selective re-check
- **Scan results:** a "Re-check links" panel uses `GET /jobs/:id/revalidation` (preview) and `POST /jobs/:id/revalidate`. The preview explains blockers (archived, permission off, active scan, overlap, retry limit). Source and child jobs link to each other.
- **Result drawer:** "Re-check this link" sends `{ urlId }`.
- **Job inspection (admin):** retry a failed job, and preview and re-check a finished one, through `/admin/jobs/:id/...`.
- **New status:** `NOT_SELECTED` is shown as "Not re-checked".

##### WP4: results, reviews, assignments
- **Results table:** shows the effective status, plus "Reviewed · was …" when a review changed it.
- **Assigned to me:** reads `status`, `resolvedAt`, `completedReviewId` and `reviewPaused`. Tabs are To review / Done / Cancelled, with cancellation reasons and a paused banner.
- **Result drawer:** shows the assignment history (latest 5 rounds). Assigning the same reviewer after completion sends `restart: true` ("Start new review round"). "Remove" is enabled only for an open round.

##### WP5: analytics
- **SEO analytics:** two requests, `GET /jobs?page=1&pageSize=100` and then `GET /jobs/analytics?jobIds=` for up to 15 finished jobs, skipped when there are none.
- **Counts:** use effective statuses and checked rows. Partial and unavailable jobs are reported.
- **Fallback:** if the second request fails, the job-list figures stay visible with a warning.

##### WP6: support, health, errors
- **Support queue and Escalated tickets:** reload on `TICKET_ESCALATED` / `TICKET_RESOLVED`.
- **System health:** the degraded banner names which sources are down (database, scan queue, workers).

##### WP7: demo accounts
- `DEMO_PASSWORD` is read only when `import.meta.env.DEV` is true. A production build was checked: the demo password value is not in the output, and the demo panel does not render.

##### Alignment pass (UI quality)
Measured and screenshotted every changed screen at the in-app pane width (~720–780px) and at 1366px. All fixes are in one block at the end of `App.css`, plus two class names:
- **Form rows** (`.inline-form`, `.user-controls`): fields share the row, so rows end flush with the panel edge and buttons stay on the same line as their fields. This affects Users and access search and edit, the workspace invite and add-member rows, and the transfer and restore rows.
- **Rows with a hint under a field** (create workspace): inputs line up at the top.
- **Summary figures** (`.stats`, used on Scan results, Analytics and Overview): when five figures wrap into rows of three, the last one spans the empty space, so borders no longer stop short.
- **Job inspection:**
  - the counts sit on one row with a single divider
  - the Actions block has spacing between the text and the button
  - no disabled button is shown when nothing qualifies
- **Results table:** Route and Note columns have a minimum width, so "Not checked" no longer wraps into tall, uneven rows.
- **Workspace list:** the name column no longer breaks each word onto its own line.
- **Member permission checkboxes:** centred on the title line.

##### Test #4 defect report (Kurt, 8 Dec 2026): UI response
Checked each item against the current build, Final Paper 3 and SRS v0.3. Fixed in the UI:
- **T4-DEF-04, misaligned workspace details:** at 1280px the workspace list scrolled sideways and cut off its actions. Actions now stack in one right-aligned column, "Manage members" is shortened to "Members" (with a full accessible name), and the table padding is tightened. Both lists now fit their panel.
- **T4-DEF-04, "Assigned to me" unclear:** the page intro now says where assignments come from, what to do, and when an item moves to Done or Cancelled.
- **T4-DEF-05, misaligned support ticket fields:**
  - The New ticket form was 58px wider than its panel, because grid items kept their content width, which also caused page-level sideways scroll.
  - Side panels also started 16px lower than the main panel.
  - Both are fixed for every two-column page (Support, Reports, New scan, Workspaces).
- **T4-DEF-05, support tools:**
  - Ticket rows now show a chevron, so it's clear they open to Assign / Resolve / Escalate.
  - The Support queue intro says so.
  - Escalated tickets now show severity, issue type, workspace and opened date, like the requester's list.
- **T4-DEF-05, numbers:**
  - System Health shows each count's percentage and the URL failure rate.
  - Admin Analytics opens with an "At a glance" row (accounts by status, open escalations).
- **T4-DEF-02:** the Deleted counter is labelled "closed by their owners", and the page explains that deletion is the account holder's action (UC-01 Delete Account).

Already resolved, or not a UI fix:
- **T4-DEF-01:**
  - Password reset now exists.
  - Email verification is an open SRS item that needs backend work.
  - 2FA/MFA is in neither the paper nor the SRS.
- **T4-DEF-03:** Job inspection now has retry and re-check (D-05).
- **T4-DEF-04 RBAC:** the backend allows only the workspace OWNER to manage members or delete (`requireWorkspaceOwner`, 403 otherwise). The tester's SEO account likely owned its own workspace.
- **T4-DEF-04, Workspace Owners scanning:** UC-02 lists the SEO Specialist as the only actor, and the Workspace Owner as a stakeholder. Blocking owners would change backend authorization: team decision.
- **T4-DEF-04, "Project Manager" analytics:** the term isn't in the paper; it needs a team definition.
- **T4-DEF-06, per-actor AI usage tracker:** the paper and SRS ask for AI calls, tokens and cost recorded per batch (backend telemetry), not a per-actor view; the mock evaluator has no token data.

#### Operator escalation alignment (10 Dec 2026, latest)

Backend is Amiel's `TraceLink-20261210_Amiel_PostD10-OperatorEscalationAlignment.zip` (SHA-256 `387fc291…ed8c968`), unchanged; 24 migrations. His web folder was again the unchanged original, so this package carries the integrated frontend. This section **supersedes the Platform Operator bullet in the Post-D10 section below** (ADR 083 handoff → ADR 084).

- **Platform Operator navigation:** System health, System logs, Analytics, **Report incident** and **My tickets**. The Operator "Escalated tickets" inbox and its resolve and hand-off controls are removed.
- **Report incident:**
  - **Submit to IT Support** sends an ordinary `POST /support/tickets` with the existing fields.
  - **Escalate to System Administrator** sends `POST /support/tickets/direct-escalation` and shows:
    - a technical category (Technical incident, Scan problem, Results or reports)
    - a required justification (1–2000 characters) sent as `note`
    - the fixed destination "System Administrators".
- **Idempotency:** each direct incident gets one UUID v4 `Idempotency-Key`. It's reused if the same submission is retried and replaced after success. The submit button is disabled while sending. On 409 `IDEMPOTENCY_CONFLICT` the form is kept and the user confirms "It's a new incident" to get a new key.
- **My tickets:** the requester list shows status, escalation destination (including earlier Operator routing and the system reroute date) and resolution.
- **IT Support queue:** escalation is fixed to System Administrators (no destination choice), and the queue reloads after escalating, since escalated tickets leave the ordinary queue.
- **Escalated tickets:** System Administrator only. It shows the origin ("Escalated by IT Support account N" or "Reported directly by Platform Operator account N"), the Operator justification or Support evidence, and any legacy reroute. Resolved tickets are read-only.
- **API client:** `request()` accepts extra headers; `createDirectEscalation` and `newIdempotencyKey` were added; the retired `handOffEscalation` was removed.

##### Verification (10 Dec 2026, local)
- **Database:** backed up first (`db-backups/tracelink_dev-before-OperatorAlign.dump`, not in the zip). `migrate deploy` applied `20261210100000_operator_escalation_alignment` to the populated database (24 migrations).
- **Amiel's backend suites** (disposable databases): 42/42 passed across 8 files.
- **SRS API regression:** 54/54, including 12 new ADR 084 checks:
  - the Operator inbox is 403
  - direct escalation is 201 to ADMIN, and a same-key replay is 200 with the same ticket
  - a key conflict is 409, a missing justification is 400, and a non-Operator is 403
  - the Admin inbox shows the incident, and the Operator sees it under My tickets
  - Support gets 404 on direct incidents and 400 when escalating to an Operator
  - the retired forward route is 404, and the Admin resolves the incident
- **Second script:** 22/22.
- **Browser:**
  - The Operator menu shows Report incident and My tickets, with no Escalated tickets.
  - A direct escalation from the form created incident 30; an ordinary ticket went to IT Support (ticket 31). My tickets shows both.
  - The Support queue doesn't contain incident 30 and escalates only to System Administrators.
  - The Admin sees incident 30 marked as reported directly by an Operator, with its justification.
  - All five roles load every menu page without errors.
- **Frontend:** `eslint` is clean, `vite build` succeeds, and the demo password is not in the production bundle.

#### Post-D10 / Test #5 corrections (10 Dec 2026)

Backend is Amiel's `TraceLink-20261209_Amiel_PostD10-Test5Corrections.zip` (SHA-256 `4e2aea4c…f051af3b`), unchanged. His web folder was identical to the original D-10 one, so this package carries the integrated frontend above, plus the following changes per `POST_D10_FRONTEND_AND_PAPER_CHECKLIST.md`.

- **Controls follow capabilities** from `GET /workspaces`:
  - New scan lists only workspaces with `submitScans`.
  - Saved batches show "Start scan" only with `submitScans`, with a reason otherwise.
  - Fresh Links "Mark stale" follows `refreshScans`.
  - The member directory follows `viewMemberDirectory`.
  - Role changes and removal follow `manageMembers`.
  - Invitations follow `manageInvitations`.
  - Assignment management follows `manageReviewAssignments`.
- **Owner delegation:**
  - In a workspace the user owns, Scan results hides "Retry scan", "Re-check links" (replaced by a note), the drawer's Manual review form and "Re-check this link".
  - Results, history, reports, export and "Assign for review" stay.
  - The signal is the re-check preview's `permissionCode` `WORKSPACE_OWNER_DELEGATION_REQUIRED`.
  - Personal scanning and other workspaces are unaffected, and "Assigned to me" is not hidden.
- **Reviewer list:** the owner is never offered (they can't receive assignments). Members are offered only while `memberCanReview` is on.
- **Email-only invitations:**
  - The invite field accepts an email address only.
  - The "Add by account ID" form is gone; direct add returns 410 `WORKSPACE_INVITATION_REQUIRED`, and the client call is removed.
  - Pending invitations show "Email submitted · waiting for them to accept"; the copy-code fallback shows only to the inviting owner.
  - The member list points to invitations.
  - The account ID card no longer says owners add you by ID.
- **Roles text:** Owner, Admin and Member descriptions follow the checklist's role table.
- **Platform Operator** (superseded by the Operator escalation alignment above):
  - "Support" is in the Operator's menu, to file and track their own tickets.
  - In Escalated tickets, an Operator can hand a ticket they didn't file to System Administrators with a note (1–2000 characters), and the inbox reloads.
  - Admins see the Operator handoff note, time and account.
  - The Operator's own tickets show why they can't hand them off.
- **Assigned to me:** new cancellation reason `ASSIGNEE_BECAME_OWNER` explained.

##### Post-D10 verification (10 Dec 2026, local)
- **Database:** backed up before migrating (`db-backups/tracelink_dev-before-PostD10.dump`, not in the zip). `prisma migrate deploy` applied the 2 new migrations to the populated D-10 database.
- **Amiel's backend suites** (disposable databases): 40/40 tests passed across 8 files.
- **SRS API regression scripts:** 43/43 and 22/22, after switching their invitations to email addressing. ID-addressed invites are now refused with 400 `WORKSPACE_INVITEE_EMAIL_REQUIRED`, and unknown emails with 404 `WORKSPACE_INVITEE_UNAVAILABLE`.
- **Browser:**
  - **Workspace Owner:** New scan offers only Personal. A Demo SEO Team scan shows the owner note, no retry or re-check, no review form, and the reviewer list without the owner. Invites are email only; an unknown address shows the server message.
  - **SEO Specialist (Member):** keeps re-check and review in Demo SEO Team, with no directory or settings there.
  - **Handoff, end to end:** Support escalated ticket 16 to Operators; the Operator handed it to System Administrators with a note; it left the Operator inbox; the Admin sees both notes.
  - **All five roles:** every menu page loads without errors.
- **Frontend:** `eslint` is clean, `vite build` succeeds, and the demo password is not in the production bundle.

#### Verification (9 Dec 2026, local)

- **Frontend:** `npx eslint src` is clean, and `npx vite build` succeeds.
- **Amiel's backend suites:** each was run on its own disposable database (`tracelink_d02_test` … `tracelink_d08_test`), with `TRACELINK_LIVE_TEST=0`. 37/37 tests passed across 8 files:
  - transactional-email
  - account-lifecycle
  - scan-authorization
  - cache-revalidation
  - manual-override
  - review-assignment
  - workspace-permissions
  - scope-reconciliation
- **SRS API regression scripts:** 43/43 and 22/22, after updating them to the D-10 rules (password on restore, transfer and admin edits).
- **Browser:** checked as all five demo roles; every page in each role's menu loads without errors. Exercised end to end:
  - whole-job, single-link and admin re-checks
  - a permission save
  - archive, then restore with a wrong and then the right password
  - admin edits with no password and with a wrong one
  - the invite link through sign-in

#### Not done / open

- **Export button gating:** the results payload has no workspace capabilities, so the export button can't be hidden ahead of time. A member without export permission gets the server's refusal message instead.
- **Team questions still open** (from the guide):
  - retiring Fresh Links
  - terms and consent wording
  - 5-minute vs 168-hour cache freshness

#### Changed files

`tracelink-web/src/`:
- `App.css`
- `App.jsx`
- `components/ResultDrawer.jsx`
- `lib/demoActors.js`
- `lib/status.js`
- `services/api.js`
- `pages/Account.jsx`
- `pages/AdminJobs.jsx`
- `pages/AdminUsers.jsx`
- `pages/Analytics.jsx`
- `pages/Escalations.jsx`
- `pages/FreshLinks.jsx`
- `pages/Health.jsx`
- `pages/ManualReview.jsx`
- `pages/ScanResults.jsx`
- `pages/SupportQueue.jsx`
- `pages/Workspace.jsx`


---

# Appendix


## Cumulative changelog (CHANGELOG.md)

**Source** `CHANGELOG.md` · The team's running changelog, newest first.

### Changelog

#### Post-D10 Operator escalation alignment — 2026-12-10

- Let active Platform Operators submit ordinary requests to Support or directly escalate their own technical incidents to System Administrator with justification and requester-scoped idempotency.
- Restrict escalation reception and resolution to System Administrator. Keep ordinary ticket triage, assignment, resolution and escalation to Admin with IT Support. Remove the legacy Operator forwarding route.
- Reroute unresolved Operator escalations with a system migration record and preserve historical resolutions and handoffs.
- Add ADR 084, cumulative verification evidence, updated integration and Test 6 checklists, and exact UC-07, UCD, activity diagram and SRS replacement guidance.

#### Post-D10 Test #5 corrections — 2026-12-09

- Apply workspace-specific Owner delegation and cancel newly ineligible open assignments with history.
- Require email invitations and matching recipient acceptance. Retire the legacy direct membership route with HTTP 410.
- Add the Operator-to-System-Admin handoff for role-routed technical tickets and preserve both escalation steps.

#### 2026-12-09 · Discrepancy 10

- Add a bounded, authorized cross-job checked Analytics API using grouped PostgreSQL results and a repeatable-read snapshot.
- Record cohort parity, loopback benchmarks, cache freshness boundaries, verification evidence and the frontend and paper handoff.

#### 2026-12-09 · Discrepancy 09

- Reconciled source, PostgreSQL schema and requirements from the verified D-08 checkpoint. Added proposed diagram revisions, requirements traceability and ADR-072–076.
- Independently passed 37 cumulative Node runner results, applied 21 migrations to each of eight fresh databases and found no Prisma schema diff.
- Added catalog and logger checks, a frontend environment example and verification logs. Runtime code is unchanged.

#### 2026-12-09 · Discrepancy 08

- Confirm workspace restoration using the current password and the archive timestamp. Serialize workspace details and invitation revocation with lifecycle operations and guard ownership transfer.
- Add authorized per-job Analytics with explicit checked coverage, original and effective statuses, findings, evaluation labels and automated failure types.
- Serialize ticket creation and transitions with account lifecycle checks, retain receiving-role escalation rules, and emit successful escalation audit events after commit.
- Use incremental heartbeat reads, add stable API-boundary error codes and restrict private URL overrides to explicit development or test modes.
- Record Fresh Links parity requirements, frontend API integration and paper updates in the D-08 handoff.

#### 2026-12-09 · Discrepancy 07

- Added workspace member action flags and owner-only settings, with scope checks for submit, refresh, review and export.
- Preserved scoped archived reads, protected assignments and recorded legacy migration checks. See WORKSPACE_PERMISSIONS.md and D07_VERIFICATION.md.

#### 2026-12-08 · Discrepancy 06

- Persist assignment rounds and record reassignment, cancellation and completion history.
- Complete an open task atomically with the exact authorized assignee review. Preserve D-05 effective status and report behavior.
- Release ineligible work during membership/account transitions and retain archived workspace history for scoped reads.
- See [REVIEW_ASSIGNMENT.md](#2026-12-08--d-06-review-assignment-lifecycle-review_assignmentmd) and [D06_VERIFICATION.md](#2026-12-08--d-06-verification-d06_verificationmd) for the API, migration and acceptance evidence.

#### 2026-12-08 · Discrepancy 05

- Use the latest review for scoped result lists, detail, status filters, whole-job summaries and CSV/XLSX downloads. Preserve original technical findings and expose both status breakdowns.
- Include latest review provenance in downloads and log successful generation using the existing export action. Preserve automated cache, revalidation, operations and assignment semantics.
- Add direct API and PostgreSQL verification, lookup-plan SQL and the frontend and paper handoff in [MANUAL_OVERRIDE.md](#2026-12-08--d-05-manual-override-propagation-manual_overridemd).

#### 2026-12-08 · Discrepancy 04

- Added administrator-only retry and revalidation and scoped SEO revalidation. A preview reports eligible and reusable rows, and a linked follow-up processes eligible URLs from a job or one selected row.
- Preserved job and review history, excluded fresh and permanently failed rows, bounded retries, and blocked overlapping selective work in the same cache scope.
- Retained cache-first execution, preserved significant trailing slashes, and required matching evaluation criteria and mock evaluator provenance before reusing an evaluation.
- Added disposable PostgreSQL acceptance tests, controlled workload measurements and frontend integration notes in [CACHE_REVALIDATION.md](#2026-12-08--d-04-retry-and-stale-result-revalidation-cache_revalidationmd).

#### 2026-12-08 · Discrepancy 03

- Restricted ordinary scan, batch, result, export, review and cache routes to active SEO accounts with personal or workspace access. Kept platform administrator diagnostics and existing internal operations guards.
- Serialized scan writes with account lifecycle, membership changes and workspace archive. Kept archived workspace history accessible to authorized members and blocked new scan-related writes.
- Added direct API role, scope, archive, retry and concurrency coverage, plus a reproducible membership lookup plan. Recorded D-01 and D-02 regression results and Kristoff's UI handoff in [SCAN_AUTHORIZATION.md](#2026-12-08--d-03-scan-authorization-scan_authorizationmd).

#### 2026-12-08 · Discrepancy 02

- Added transaction-protected archive, administrator-assisted restoration, and terminal de-identified closure. Removed the former account-closing path that cascaded deletion through solo workspaces and personal scan batches.
- Added password confirmation for platform account administration and ownership transfer. Protected shared ownership and the last active administrator. Active scans and unresolved support assignments block deactivation, and open review assignments are released.
- Revoked sessions, reset links, and applicable pending invitations. Added post-commit Resend notifications and security events.
- Added account lifecycle indexes, PostgreSQL regression tests, and API and policy notes in [ACCOUNT_LIFECYCLE.md](#2026-12-08--d-02-account-lifecycle-account_lifecyclemd).

#### 2026-12-08 · Discrepancy 01

- Added configurable Resend transactional sending for password resets and workspace invitations, alongside local console mock and disabled modes.
- Preserved response shapes and existing frontend link formats. The invitation response still provides a manual join code, including after provider rejection.
- Added a database-backed reset cooldown, serialized token consumption and issuance with account changes, revoked sessions following resets, and bounded recovery and invitation request rates. Serialized invitation issuance and acceptance per workspace.
- Added isolated backend retests and setup instructions. Uses the existing Prisma migrations and both existing dependency lockfiles.

#### D-07 — Workspace Permission Settings (2026-12-09)

- Added owner-edited, default-on member settings for initial scans, repeat scan actions, manual reviews and exports.
- Shared the existing lifecycle lock for policy changes and write admission. Open review assignments pause and resume with the current policy.
- Added workspace capability responses and a frontend handoff in WORKSPACE_PERMISSIONS.md.


## Web app template README (README.md)

**Source** `tracelink-web/README.md` · The unchanged React and Vite template README from `tracelink-web`.

### React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

#### React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

#### Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
