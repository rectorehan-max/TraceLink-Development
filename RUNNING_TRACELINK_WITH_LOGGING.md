# Running TraceLink with MongoDB Logging

This guide is for teammates who are pulling the branch that adds structured MongoDB logging. It covers what to install, what to put in your `.env` files, how to start everything, and how to check that logs are being written.

Branch to use until it is merged: `20261202_Recto_Init-Loggings` (after the merge, use `main`).

---

## 1. Quick answers

**Do I need a MongoDB Atlas account to run TraceLink?**
No. If `MONGODB_URI` is missing from your `.env`, TraceLink still runs normally and just prints one line saying logging is off. You only need MongoDB if you want to see or test the logs.

**Do we all have to make our own Atlas account?**
No. The recommended setup is **one shared Atlas cluster** owned by one teammate (Rehan). Everyone else gets their own database user on that cluster (see section 4) and connects with their own connection string. You do not need your own Atlas account for this. If you would rather have your own free cluster, that works too, but then your logs are separate from the team's.

**Because it is on the cloud, do we all share the same data?**
It depends on what the data is:

| Data | Shared? | Why |
|---|---|---|
| MongoDB logs | Only if you use the same cluster **and** the same database name | The cluster is in the cloud. Anyone with its connection string and the same `MONGODB_DB_NAME` reads and writes the same logs. |
| PostgreSQL (accounts, batches, scan results) | No, unless the team agrees to share one | Each person normally runs their own database through `DATABASE_URL`. |
| Redis (the scan queue) | No, unless the team agrees to share one | Each person should use their own, see the warning below. |
| `.env` files | Never | They hold passwords and are git-ignored. Do not commit or post them. |

**Recommended: share the cluster, but use your own database name.** Set `MONGODB_DB_NAME=tracelink_logs_<yourname>` (for example `tracelink_logs_amiel`). Reason: log events refer to PostgreSQL IDs such as `scan_job_id: "5"`. If everyone's local PostgreSQL has a job 5 and everyone writes to the same log database, the events mix together and are very confusing to read. With one database name per person, each of you sees only your own events, while still using one cluster. For a shared demo, everyone can temporarily use the same name.

> **Warning about Redis:** if two teammates use different PostgreSQL databases, they must also use different Redis instances (or different Redis databases). Otherwise one person's worker can pick up the other person's scan jobs.

---

## 2. What you need installed

- **Node.js 20.19.0 or newer** (Node 22 LTS is a good choice). Check with `node -v`. The MongoDB driver requires 20.19+, and the page analysis library requires 20.18.1+.
- **Git**
- **PostgreSQL** for your own development database
- **Redis**: an Upstash database (`rediss://...` URL) or a local Redis
- Optional: **MongoDB Compass** (free desktop app) to browse the logs. Atlas also has a Browse Collections page in the browser.

---

## 3. Setup, step by step

### 3.1 Get the code

```bash
git clone https://github.com/rectorehan-max/TraceLink-Development.git
cd TraceLink-Development
git checkout 20261202_Recto_Init-Loggings
```

If you already have the repository:

```bash
git fetch origin
git checkout 20261202_Recto_Init-Loggings
git pull
```

### 3.2 Install the API

```bash
cd tracelink-api
npm install
npx prisma --version
```

The Prisma output must say **5.22.x**. Always run `npx prisma ...` inside `tracelink-api`, after `npm install`. If you run it anywhere else, npx downloads a newer Prisma (version 8) that does not work with this project.

### 3.3 Create `tracelink-api/.env`

This file is git-ignored. Create it yourself:

```
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/YOUR_DB_NAME
REDIS_URL=rediss://default:PASSWORD@YOUR-HOST.upstash.io:6379

# MongoDB logging (optional, leave out MONGODB_URI to turn logging off)
MONGODB_URI=mongodb+srv://YOUR_DB_USER:YOUR_DB_PASSWORD@YOUR-CLUSTER.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB_NAME=tracelink_logs_yourname

# Optional
LOG_RETENTION_DAYS=90
LOG_HASH_SECRET=any-random-text
# LOG_TO_MONGODB=false
```

What the logging settings mean:

| Setting | Purpose |
|---|---|
| `MONGODB_URI` | Connection string from Atlas. If it is missing, logging is off and the app still runs. |
| `MONGODB_DB_NAME` | Which database on the cluster holds your logs. Use your own name (see section 1). |
| `LOG_RETENTION_DAYS` | Events older than this are deleted automatically. Default is 90. Note the spelling: a **single** underscore between `RETENTION` and `DAYS`. |
| `LOG_HASH_SECRET` | Used to hide email addresses in login logs. Any random text. |
| `LOG_TO_MONGODB=false` | Turns logging off even if `MONGODB_URI` is set. |

If your password contains characters like `@ : / ? # %`, either change the password to letters and numbers, or URL-encode it in the connection string (for example `@` becomes `%40`).

### 3.4 Update your database

Still in `tracelink-api`:

```bash
npx prisma migrate deploy
npx prisma generate
```

- `migrate deploy` applies all 14 migrations to your PostgreSQL database. It does not delete your data.
- `generate` rebuilds the Prisma client. Stop the API and worker first. On Windows, a running process makes `generate` fail with `EPERM`.
- If `migrate deploy` complains that the database is not empty or has drifted, your local database was probably created another way. For a local development database only, `npx prisma migrate reset` fixes it, but it **deletes all local data**. Never run it on a shared database.

### 3.5 Test the MongoDB connection (optional)

```bash
node scripts/check-mongo.js
```

Success prints `Connected...` and `MongoDB is ready.` If it fails, see section 7.

### 3.6 Install and configure the web app

```bash
cd ../tracelink-web
npm install
```

Create `tracelink-web/.env.development.local` (git-ignored):

```
VITE_DEMO_PASSWORD=pick-a-test-only-password
```

- The password must be **12 to 128 characters**. Use a test-only password, not a real one.
- It enables the **Demo sign-in** cards on the sign-in page.
- If your API is not on port 3000, also add `VITE_API_BASE_URL=http://localhost:PORT/api`.

---

## 4. For the cluster owner: letting teammates in

Do this once per teammate, in the Atlas website:

1. **Database Access** > add a database user for that teammate, with a strong password and read and write access. Use one user per person so a single person can be removed without affecting the rest.
2. **Network Access** > add the teammate's IP address. For a student project, "allow access from anywhere" (`0.0.0.0/0`) is simplest, so nobody gets locked out when they change Wi-Fi. That is fine only because every database user has a strong password.
3. Send the teammate **their own connection string** privately. Do not post it in a group chat that others can forward, and never commit it.
4. Agree on database names (for example `tracelink_logs_<name>`).

The free cluster has only **0.5 GB** of storage in total, shared by everyone. The 90-day automatic deletion helps, and so does everyone using their own database name only when they need to.

---

## 5. Start everything

Use three terminals.

**Terminal 1: API** (from `tracelink-api`)
```bash
node src/index.js
```
(or `npm start`, which runs `prisma migrate deploy` first)

**Terminal 2: worker** (from `tracelink-api`)
```bash
node src/worker.js
```

**Terminal 3: web app** (from `tracelink-web`)
```bash
npm run dev
```
Open the URL that Vite prints (5173 or 5175 are both fine).

**One time only: create the demo accounts.** With the API running, open a fourth terminal in `tracelink-api` and run:
```bash
node scripts/seed-demo-actors.js
```
It creates five accounts: SEO Specialist, Workspace Owner, System Administrator, Support Staff, and Platform Operator, all with the password from `VITE_DEMO_PASSWORD`. Safe to run again. Restart `npm run dev` if you created `.env.development.local` after it was already running, because Vite only reads that file when it starts.

On the sign-in page, scroll to **Demo sign-in**, choose a role, and click **Sign in**.

---

## 6. Check that logging works

1. After starting the API and worker, open your database in Atlas (Browse Collections) or Compass. You should see four collections: `system_events`, `processing_events`, `security_events`, and `ai_operation_events`.
2. `system_events` gets a `SERVICE_STARTED` event from `api`, and another from `worker`.
3. Sign in with a wrong password, then a right one. `security_events` gets `LOGIN_FAILED` and `LOGIN_SUCCESS`.
4. Upload a CSV or XLSX with URLs **and a target keyword**, then start the scan. `processing_events` fills with `SCAN_JOB_QUEUED`, a `URL_CHECKED` per URL, and `SCAN_JOB_COMPLETED`.
5. With a target keyword set, `ai_operation_events` gets one document per page that was evaluated. The evaluator is a mock for now (`provider: "mock"`). Pages that were not retrieved, are not HTML, or have too little content are not evaluated, so they have no AI event.
6. Useful filters to paste into Atlas or Compass:
   - `{ "event_type": "LOGIN_FAILED" }`
   - `{ "scan_job_id": "5" }` in `processing_events`
   - `{ "severity": "ERROR" }` in `system_events`

### What gets logged

| Collection | Events |
|---|---|
| `security_events` | `ACCOUNT_REGISTERED`, `ACCOUNT_REGISTER_FAILED`, `LOGIN_SUCCESS`, `LOGIN_FAILED`, `LOGOUT`, `SESSION_REJECTED`, `PASSWORD_CHANGED`, `PASSWORD_CHANGE_FAILED`, `ACCESS_DENIED`, `MEMBER_ADDED`, `MEMBER_ROLE_CHANGED`, `MEMBER_REMOVED`, `INVITATION_CREATED`, `INVITATION_REVOKED`, `INVITATION_ACCEPTED`, `INVITATION_REJECTED` |
| `processing_events` | `SCAN_JOB_QUEUED`, `SCAN_JOB_RETRY_QUEUED`, `SCAN_JOB_QUEUE_FAILED`, `URL_CHECKED`, `CACHE_HIT`, `URL_CHECK_RETRY`, `URL_CHECK_FAILED`, `PAGE_ANALYSIS_FAILED`, `SCAN_JOB_COMPLETED`, `SCAN_JOB_FAILED` |
| `system_events` | `SERVICE_STARTED` (API and worker), `SERVICE_ERROR` (queue submission, report export, worker connection problems) |
| `ai_operation_events` | One event per evaluation attempt, with provider, model, status, and latency |

### What is never logged

Passwords, session tokens, invitation tokens, API keys, full email addresses (only a short keyed hash), raw URLs or URL query strings (only a fingerprint), the target keyword, and page text.

Logging never stops a scan or a request. If MongoDB is unreachable, the app keeps working and the event is skipped, with a message in the console.

---

## 7. Troubleshooting

| Problem | Likely cause and fix |
|---|---|
| `[CLI.V7_COMMAND] prisma generate is a Prisma 7 command...` or a prompt to install `prisma@8` | You ran `npx prisma` outside `tracelink-api` or before `npm install`. Go to `tracelink-api`, run `npm install`, then check `npx prisma --version` shows 5.22. Do not follow the "use prisma7" or "contract emit" suggestions. |
| `EPERM` during `prisma generate` (Windows) | The API or worker is still running. Stop both and try again. |
| `Cannot find module ...` after install | Corrupted `node_modules`, often caused by OneDrive syncing the folder. Delete `node_modules`, run `npm install` again, and consider moving the project out of OneDrive. |
| Console says "MongoDB logging is off" | `MONGODB_URI` is missing or empty in `tracelink-api/.env`, or `LOG_TO_MONGODB=false`. That is fine if you do not need logs. |
| `Server selection timed out` or `ECONNREFUSED` | Your IP is not allowed in Atlas Network Access, or your network blocks it. Ask the owner to add your IP, or try another network. |
| `Authentication failed` | Wrong database username or password (this is the database user, not an Atlas login). Special characters in the password may need URL-encoding. |
| `querySrv ECONNREFUSED` or `ENOTFOUND` | Your DNS cannot resolve the `mongodb+srv` address. Try another network or switch your DNS (for example 8.8.8.8). |
| Collections exist but stay empty | Restart the API and worker after changing `.env`. Check the console for "MongoDB logging could not connect". Make sure you scan with a target keyword to get AI events. |
| No Demo sign-in cards | `VITE_DEMO_PASSWORD` is missing, shorter than 12 characters, or in the wrong file. It must be in `tracelink-web/.env.development.local`, and `npm run dev` must be restarted. |
| `seed-demo-actors.js` says to set `VITE_DEMO_PASSWORD` | Same file as above. The API must also be running on port 3000. |
| Scans start but never finish | The worker is not running, or API and worker use different `REDIS_URL` or `DATABASE_URL` values. Both read the same `tracelink-api/.env`. |
| Another teammate's scans show up on your worker | You share a Redis with them. Use your own Redis instance or database. |

---

## 8. Do not commit secrets

Before every commit, check that none of these files are staged: `tracelink-api/.env`, `tracelink-web/.env.development.local`, and anything containing a connection string or password. Both are already in `.gitignore`. If a secret is ever committed or pasted in chat, change that password in Atlas (or Upstash, or PostgreSQL) right away.
