# Working Development of TraceLink

# Running TraceLink Locally (from a fresh `git clone` of `main`)

Repository: https://github.com/rectorehan-max/TraceLink-Development

This guide was written against the `main` branch at commit `9480d9b` ("added filter search and export reports", 2026-11-11). The repo's own `README.md` still describes an older version of the prototype (CSV only, older page names), so follow this guide instead.

Commands are written for **Windows (PowerShell or Command Prompt)** first. Differences for macOS/Linux are in [Section 12](#12-macoslinux-differences).

---

## 0. What you are about to run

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

## 1. Prerequisites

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

## 2. Clone the repository (main branch)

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

## 3. Install dependencies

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

## 4. PostgreSQL

You need an **empty database** named `tracelink_sprint` (the name the team uses; you can pick another, just keep the same name in `.env` later).

### Option A: PostgreSQL installed on Windows

1. Install PostgreSQL from https://www.postgresql.org/download/windows/ . Remember the password you set for the `postgres` user. Keep the default port `5432`.
2. Create the database. Either:
   - **pgAdmin:** open pgAdmin, right-click **Databases**, choose **Create > Database**, name it `tracelink_sprint`, save. Or
   - **psql** (if `psql` is on your PATH): `psql -U postgres -c "CREATE DATABASE tracelink_sprint;"`

### Option B: PostgreSQL in Docker (no install, easy to delete)

```bash
docker run -d --name tracelink-postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=tracelink_sprint -p 5432:5432 -v tracelink-pgdata:/var/lib/postgresql/data --restart unless-stopped postgres:16
```

This creates the database for you. With this option your connection string is:

```
postgresql://postgres:postgres@localhost:5432/tracelink_sprint?schema=public
```

Check it is running with `docker ps`. You should see `tracelink-postgres`.

---

## 5. Redis

Redis is the job queue. Without it, the API cannot start scans and the Worker cannot receive them. Pick **one** option.

### Option A: Docker (recommended, no expiry)

```bash
docker run -d --name tracelink-redis -p 6379:6379 --restart unless-stopped redis:7
docker exec -it tracelink-redis redis-cli ping
```

The second command should reply `PONG`. Your Redis URL is:

```
redis://localhost:6379
```

(Note `redis://` with one `s`, because there is no TLS locally.)

### Option B: Upstash (free cloud Redis)

1. Create an account at https://console.upstash.com and create a **Redis** database. Pick a nearby region (Singapore is closest to the Philippines).
2. Open the database and copy the **TCP / ioredis** connection string. It looks like:
   `rediss://default:<password>@<name>.upstash.io:6379`
   (Note `rediss://` with two `s`, because Upstash requires TLS.)
3. Do **not** use the REST URL or REST token. They will not work with BullMQ.

> **Warning:** free Upstash databases can be archived or deleted after a period of inactivity. When that happens you will see `getaddrinfo ENOTFOUND <name>.upstash.io` errors in the API and Worker. The fix is to restore or create a new database and put the new URL in `.env` (see Troubleshooting).

### Option C: Redis inside WSL

In PowerShell run `wsl --install` and restart. In the Ubuntu terminal run `sudo apt update && sudo apt install redis-server -y` then `sudo service redis-server start`. Your Redis URL is `redis://localhost:6379`. You must run the `service ... start` command again after each reboot.

---

## 6. Create the `.env` file for the API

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

## 7. Set up the database tables (Prisma)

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

## 8. Start everything (three terminals)

Open **three** terminal windows. Keep them open while you use the app.

### Terminal 1: the API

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

### Terminal 2: the Worker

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

### Terminal 3: the Web app

```bash
cd C:\dev\TraceLink-Development\tracelink-web
npm run dev
```

Expected output includes `Local: http://localhost:5173/`. Open that address in your browser.

The web app talks to `http://localhost:3000/api` by default. Only if your API runs somewhere else, create `tracelink-web/.env` containing `VITE_API_BASE_URL=http://<host>:<port>/api` and restart `npm run dev`.

---

## 9. Smoke test (confirm it all works)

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

## 10. What the prototype does right now

Working:

- Upload a **CSV or XLSX** file of URLs (first column; optional header row such as `URL`, `Link`, `Website`)
- URL cleanup: bare domains get `https://`, invalid and duplicate rows are stored and labeled
- Start a scan; the Worker checks each URL (HTTP status, redirects, final URL, timeouts, network errors)
- View results, search by URL, filter by status
- Export results to CSV or XLSX (including invalid and duplicate rows, clearly labeled)

Not built yet (these pages are visual mock-ups): Overview, Reports, Analytics, Workspace, Manual Review, Support Queue. There is also **no login**: every batch is attributed to an auto-created development user (`dev@tracelink.local`). AI evaluation, page analysis, caching, workspaces and manual review are not implemented.

Limits: `.xls` (old Excel) files are rejected, uploads are capped at 10 MB, and each URL check times out after 10 seconds.

---

## 11. Day-to-day use

### Starting again later

1. Make sure PostgreSQL and Redis are running (Docker Desktop open, or Upstash database active).
2. Start the API, Worker and Web app in three terminals (Section 8).

### After the API or Worker code changes

The API and Worker do not auto-reload. Stop (`Ctrl+C`) and start again. For auto-restart while developing you can run `node --watch src/index.js` and `node --watch src/worker.js`.

### Getting updates from GitHub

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

### Stopping

Press `Ctrl+C` in each of the three terminals. To stop the Docker containers: `docker stop tracelink-postgres tracelink-redis`. Start them again with `docker start tracelink-postgres tracelink-redis`.

### Wiping data (start from a clean slate)

- **Database (all batches, URLs, scans):** from `tracelink-api`, run `npx prisma migrate reset` and answer `y`. This drops and recreates all tables.
- **Queue (stuck or leftover jobs):** stop the Worker first, then clear Redis: `docker exec -it tracelink-redis redis-cli FLUSHDB` (Docker), or run `FLUSHDB` in the Upstash console's CLI tab.

---

## 12. macOS/Linux differences

- Use a normal terminal. Create `.env` with `nano .env` instead of `notepad .env`.
- Use `curl http://localhost:3000/health` to test the API (on Windows PowerShell use `curl.exe`, because `curl` is an alias for something else).
- Install PostgreSQL and Redis with Homebrew (`brew install postgresql@16 redis`, then `brew services start postgresql@16 redis`) or use the Docker commands above unchanged.
- Create the database with `createdb tracelink_sprint`. On many Mac/Linux setups the PostgreSQL user is your own username, with no password: `postgresql://YOUR_USERNAME@localhost:5432/tracelink_sprint?schema=public`.
- Replace `C:\dev\...` paths with your own, and `cd ..\tracelink-web` with `cd ../tracelink-web`.

---

## 13. Troubleshooting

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

## 14. Quick reference (cheat sheet)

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

See [Account lifecycle](ACCOUNT_LIFECYCLE.md) for the D-02 API, data handling and isolated test instructions.
