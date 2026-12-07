# MongoDB Logging Setup (for teammates)

TraceLink writes its logs to MongoDB. You do **not** need a MongoDB or Atlas account. Rehan owns the cluster and gives you a connection string. This takes about 5 minutes.

## Before you start

- Node.js **20.19 or newer** (check with `node -v`).
- You have already pulled the latest branch and run `npm install` inside `tracelink-api` (this installs the MongoDB driver).
- You received a line starting with `MONGODB_URI=` from Rehan in a **direct message**.

## Steps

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

## If it does not work

| What you see | What to do |
|---|---|
| Console says `MongoDB logging is off` | `MONGODB_URI` is missing, empty, or has a typo in its name. Check step 2, then restart. |
| `Authentication failed` | The line was copied wrongly, often with a missing character or an extra space. Paste it again from the message. |
| `Server selection timed out` or `ECONNREFUSED` | Your network may be blocking the connection. Try another network, or tell Rehan. |
| `querySrv ECONNREFUSED` or `ENOTFOUND` | Your DNS cannot resolve the address. Try another network, or switch your DNS to 8.8.8.8. |
| `Cannot find module 'mongodb'` | Run `npm install` inside `tracelink-api`. |

## Rules

- **Never commit or share your `MONGODB_URI`.** `.env` is already git-ignored. Do not paste the string into the group chat, screenshots, or the repo.
- If you do not need logs, you can leave `MONGODB_URI` out of `.env`. TraceLink still runs. It just does not record logs.
- If the string leaks or you lose it, tell Rehan. He will change the password and send a new one.
