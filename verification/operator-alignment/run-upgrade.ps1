param([Parameter(Mandatory)][string]$Test5Api)
$ErrorActionPreference = 'Stop'
$pg = 'C:/Program Files/PostgreSQL/16/bin'
$api = (Resolve-Path "$PSScriptRoot/../../tracelink-api").Path
Set-Location $api
$baseline = (Resolve-Path "$Test5Api/prisma/schema.prisma").Path
$env:PGHOST = '127.0.0.1'
$env:PGPORT = '55462'
$env:PGUSER = 'postgres'
Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
$db = 'tracelink_operator_upgrade_' + [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
$env:DATABASE_URL = "postgresql://postgres@127.0.0.1:55462/$db"
$log = "$PSScriptRoot/populated-upgrade.log"
& "$pg/createdb.exe" -w $db
if ($LASTEXITCODE) { throw 'Disposable database creation failed' }
function Assert-MigrationCount($expected) {
    $count = & "$pg/psql.exe" -X -w -d $db -Atc 'SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL'
    if ($LASTEXITCODE -or $count -ne "$expected") { throw "Expected $expected completed migrations, found $count" }
    "Completed migrations=$count" | Add-Content $log
}
& node node_modules/prisma/build/index.js migrate deploy --schema $baseline > $log 2>&1
if ($LASTEXITCODE) { throw 'Test 5 baseline deployment failed' }
Assert-MigrationCount 23
& "$pg/psql.exe" -X -w -d $db -f "$PSScriptRoot/upgrade-seed.sql" >> $log 2>&1
if ($LASTEXITCODE) { throw 'Legacy fixture setup failed' }
& node node_modules/prisma/build/index.js migrate deploy >> $log 2>&1
if ($LASTEXITCODE) { throw 'Operator alignment deployment failed' }
Assert-MigrationCount 24
& "$pg/psql.exe" -X -w -d $db -f "$PSScriptRoot/upgrade-check.sql" >> $log 2>&1
if ($LASTEXITCODE) { throw 'Legacy upgrade assertions failed' }
Get-Content $log -Tail 14
