param([Parameter(Mandatory)][string]$D10Api)
$ErrorActionPreference = 'Stop'
$pg = 'C:/Program Files/PostgreSQL/16/bin'
$api = (Resolve-Path "$PSScriptRoot/../../tracelink-api").Path
$oldSchema = (Resolve-Path "$D10Api/prisma/schema.prisma").Path
$env:PGHOST = '127.0.0.1'
$env:PGPORT = $env:TRACELINK_POSTD10_PG_PORT
$env:PGUSER = 'postgres'
if ($env:PGPORT -ne '55461') { throw 'Use the dedicated local Test 5 cluster on port 55461' }
$db = 'tracelink_postd10_upgrade_' + [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
$env:DATABASE_URL = "postgresql://postgres@127.0.0.1:${env:PGPORT}/$db"
$log = "$PSScriptRoot/legacy-upgrade.log"
& "$pg/createdb.exe" -w $db
if ($LASTEXITCODE) { throw 'Disposable database creation failed' }
& node "$api/node_modules/prisma/build/index.js" migrate deploy --schema $oldSchema > $log 2>&1
if ($LASTEXITCODE) { throw 'D10 baseline migration failed' }
& "$pg/psql.exe" -X -w -d $db -f "$PSScriptRoot/upgrade-seed.sql" >> $log 2>&1
if ($LASTEXITCODE) { throw 'Upgrade fixture setup failed' }
& node "$api/node_modules/prisma/build/index.js" migrate deploy --schema "$api/prisma/schema.prisma" >> $log 2>&1
if ($LASTEXITCODE) { throw 'Post-D10 upgrade migration failed' }
& "$pg/psql.exe" -X -w -d $db -f "$PSScriptRoot/upgrade-check.sql" >> $log 2>&1
if ($LASTEXITCODE) { throw 'Upgrade assertions failed' }
Get-Content $log -Tail 7
