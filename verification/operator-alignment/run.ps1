
$ErrorActionPreference = 'Stop'
$pg = 'C:/Program Files/PostgreSQL/16/bin'
$root = (Resolve-Path "$PSScriptRoot/../..").Path
$env:NODE_ENV = 'test'
$env:TRACELINK_LIVE_TEST = '0'
$env:LOG_TO_MONGODB = 'false'
$env:REDIS_URL = 'redis://127.0.0.1:1'
$env:PGHOST = '127.0.0.1'
$env:PGPORT = $env:TRACELINK_OPERATOR_ALIGNMENT_PG_PORT
if ($env:PGPORT -ne '55462') { throw 'Use the dedicated local Operator alignment cluster on port 55462' }
$env:PGUSER = 'postgres'
Remove-Item Env:MONGODB_URI,Env:RESEND_API_KEY,Env:PGPASSWORD -ErrorAction SilentlyContinue
$env:TRACELINK_D10_PG_LOG = (Resolve-Path $env:TRACELINK_OPERATOR_ALIGNMENT_PG_LOG).Path
Set-Location "$root/tracelink-api"
$env:NODE_PATH = Join-Path (Get-Location).Path 'node_modules'
Set-Content "$PSScriptRoot/run-status.log" -Value ('Run ' + (Get-Date -Format o))
$prisma='node_modules/prisma/build/index.js'
$suffix = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$suites = 'transactional-email','account-lifecycle','scan-authorization','cache-revalidation','manual-override','review-assignment','workspace-permissions','scope-reconciliation','cohort-analytics'
$n = 0
$failures = 0
foreach ($suite in $suites) {
  $n++
  $db = if ($n -eq 9) { "tracelink_d10_test_$suffix" } else { 'tracelink_d{0:00}_test_{1}' -f $n,$suffix }
  & "$pg/createdb.exe" -w $db
  if ($LASTEXITCODE) { throw "Database creation failed for $suite" }
  $env:DATABASE_URL = "postgresql://postgres@127.0.0.1:${env:PGPORT}/$db"
  & node $prisma migrate deploy > "$PSScriptRoot/$suite-migrate.log" 2>&1
  if ($LASTEXITCODE) { throw "Migration failed for $suite" }
  $count = & "$pg/psql.exe" -X -w -d $db -Atc 'SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL'
  if ($LASTEXITCODE -or $count -ne '24') { throw "Migration count mismatch for $suite" }
  $testPath = if ($n -eq 9) { "$root/verification/d10/cohort-analytics.test.cjs" } else { "test/$suite.test.js" }
  & node --test $testPath > "$PSScriptRoot/$suite.log" 2>&1
  $testExit = $LASTEXITCODE
  if ($testExit) { $failures++ }
  "$suite migrations=$count test-exit=$testExit" | Tee-Object -Append "$PSScriptRoot/run-status.log"
}
& "$pg/pg_dump.exe" -w -s --no-owner --no-privileges -d $db > "$PSScriptRoot/postgresql-schema.sql"
if ($LASTEXITCODE) { throw "Schema dump failed" }
& node $prisma migrate diff --from-url $env:DATABASE_URL --to-schema-datamodel prisma/schema.prisma --script --exit-code > "$PSScriptRoot/prisma-diff.log" 2>&1
$diffExit = $LASTEXITCODE
"Prisma diff exit=$diffExit" | Tee-Object -Append "$PSScriptRoot/run-status.log"
if ($diffExit) { $failures++ }
& node --test "$root/verification/d09/logger-contract.test.cjs" > "$PSScriptRoot/logger-contract.log" 2>&1
$loggerExit = $LASTEXITCODE
"Logger contract exit=$loggerExit" | Tee-Object -Append "$PSScriptRoot/run-status.log"
if ($loggerExit) { $failures++ }
python "$PSScriptRoot/check-catalog.py"
if ($LASTEXITCODE -or $failures) { throw 'One or more checks failed' }

