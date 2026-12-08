param([switch]$CohortOnly)
$ErrorActionPreference = 'Stop'
$pg = 'C:/Program Files/PostgreSQL/16/bin'
$root = (Resolve-Path "$PSScriptRoot/../..").Path
$cluster = (Resolve-Path "$root/../pgdata").Path
$deps = (Resolve-Path "$root/../../D09-work/TraceLink-Discrepancy-08/tracelink-api/node_modules").Path
$env:NODE_PATH = $deps
$env:NODE_ENV = 'test'
$env:TRACELINK_LIVE_TEST = '0'
$env:LOG_TO_MONGODB = 'false'
$env:REDIS_URL = 'redis://127.0.0.1:1'
$env:PGHOST = '127.0.0.1'
$env:PGPORT = '55490'
$env:PGUSER = 'postgres'
Remove-Item Env:MONGODB_URI,Env:RESEND_API_KEY,Env:PGPASSWORD -ErrorAction SilentlyContinue
Set-Location "$root/tracelink-api"
if ((Get-FileHash package-lock.json).Hash -ne (Get-FileHash "$deps/../package-lock.json").Hash) { throw 'Dependency lockfile mismatch' }
$formatted = "$root/../formatted.prisma"
Copy-Item prisma/schema.prisma $formatted -Force
& node "$deps/prisma/build/index.js" format --schema $formatted
if ($LASTEXITCODE) { throw 'Prisma schema format failed' }
if ((Get-Content $formatted -Raw).Replace("`r`n", "`n") -cne
    (Get-Content "$deps/.prisma/client/schema.prisma" -Raw).Replace("`r`n", "`n")) { throw 'Prisma Client schema mismatch' }
$suffix = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
& "$pg/pg_ctl.exe" -D $cluster -l "$root/../pg.log" -o "-h 127.0.0.1 -p 55490 -c log_min_duration_statement=0" -w start
if ($LASTEXITCODE) { throw 'Disposable DB start failed' }
try {
  & "$pg/psql.exe" -d postgres -Atc 'SELECT version()' > "$PSScriptRoot/environment.log"
  node -v >> "$PSScriptRoot/environment.log"
  $suites = 'transactional-email','account-lifecycle','scan-authorization','cache-revalidation','manual-override','review-assignment','workspace-permissions','scope-reconciliation','cohort-analytics'
  $n = 0
  if ($CohortOnly) {
    $suites = 'cohort-analytics'
    $n = 8
  }
  foreach ($suite in $suites) {
    $n++
    $db = if ($n -eq 9) { "tracelink_d10_test_$suffix" } else { 'tracelink_d{0:00}_test_{1}' -f $n,$suffix }
    & "$pg/createdb.exe" -w $db
    if ($LASTEXITCODE) { throw "Database creation failed for $suite" }
    $env:DATABASE_URL = "postgresql://postgres@127.0.0.1:55490/$db"
    $env:TRACELINK_D10_PG_LOG = "$root/../pg.log"
    & node "$deps/prisma/build/index.js" migrate deploy > "$PSScriptRoot/$suite-migrate.log" 2>&1
    if ($LASTEXITCODE) { throw "Migration failed for $suite" }
    $count = & "$pg/psql.exe" -X -w -d $db -Atc 'SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL'
    if ($LASTEXITCODE -or $count -ne '21') { throw "Migration count mismatch for $suite" }
    $testPath = if ($n -eq 9) { "$PSScriptRoot/cohort-analytics.test.cjs" } else { "test/$suite.test.js" }
    & node --test $testPath > "$PSScriptRoot/$suite.log" 2>&1
    $testExit = $LASTEXITCODE
    "$suite migrations=$count test-exit=$testExit" | Tee-Object -Append "$PSScriptRoot/run-status.log"
    if ($testExit) { throw "Test failed for $suite" }
  }
  & "$pg/pg_dump.exe" -w -s --no-owner --no-privileges -d $db > "$PSScriptRoot/postgresql-schema.sql"
  & node "$deps/prisma/build/index.js" migrate diff --from-url $env:DATABASE_URL --to-schema-datamodel prisma/schema.prisma --script --exit-code > "$PSScriptRoot/prisma-diff.log" 2>&1
  "Prisma diff exit=$LASTEXITCODE" | Tee-Object -Append "$PSScriptRoot/run-status.log"
  & node --test "$root/verification/d09/logger-contract.test.cjs" > "$PSScriptRoot/logger-contract.log" 2>&1
  "Logger contract exit=$LASTEXITCODE" | Tee-Object -Append "$PSScriptRoot/run-status.log"
  & python "$PSScriptRoot/check-catalog.py"
  if ($LASTEXITCODE) { throw 'Catalog check failed' }
  & python "$PSScriptRoot/explain-cohort.py"
  if ($LASTEXITCODE) { throw 'Cohort plan check failed' }
} finally {
  & "$pg/pg_ctl.exe" -D $cluster -m fast -w stop
}
