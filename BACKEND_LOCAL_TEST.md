# TraceLink local backend verification

Use the 20261122_Amiel_Backend-LocalVerification branch to try the integrated backend. Its code matches revision 85cc64f. The examples use PowerShell 7 and fixture data.

## Start the backend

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

## Run a signed-in scan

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

## Verify account, workspace and support boundaries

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

## Remaining work

Live AI evaluation and model selection, browser sign-in and workspace screens, email-based recovery and invitation delivery, and structured MongoDB logging remain open. The operations API gives aggregate database and queue counts. Worker heartbeat and independently reproduced live operations diagnostics remain open. Teammate verification and peer review are the next steps before merging.
