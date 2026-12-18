param(
    [ValidateRange(1024, 65535)]
    [int] $Port = 55432
)

$ErrorActionPreference = 'Stop'
$containerName = 'administrapochi-weekly-concurrency-test'
$database = 'weekly_closing_concurrency_test'
$user = 'weekly_test'
$password = 'weekly_test_password'
$token = [guid]::NewGuid().ToString('N')
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$v1 = Join-Path $repo 'SQL\administrapochi_schema_v1.sql'
$v2 = Join-Path $repo 'SQL\V2_fix_weekly_closing_reopen.sql'
$tempV1 = Join-Path ([System.IO.Path]::GetTempPath()) "weekly-schema-$token.sql"
$containerId = $null
$envNames = @('WEEKLY_CONCURRENCY_ENABLED', 'WEEKLY_CONCURRENCY_PORT', 'WEEKLY_CONCURRENCY_TOKEN')
$oldEnv = @{}
foreach ($name in $envNames) {
    $oldEnv[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}

function Invoke-Docker {
    $output = & docker @args
    if ($LASTEXITCODE -ne 0) { throw "Docker command failed: docker $($args -join ' ')" }
    return $output
}

function Verify-Container {
    $identity = (Invoke-Docker inspect --format '{{.Id}} {{index .Config.Labels "weekly-test-token"}}' $containerId) -join ''
    if ($identity -ne "$containerId $token") { throw 'Container identity mismatch; stopping.' }
}

function Sql([string] $query) {
    Verify-Container
    return (Invoke-Docker exec $containerId psql -X -v ON_ERROR_STOP=1 -At -U $user -d $database -c $query)
}

try {
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Docker CLI is unavailable.' }
    & docker info --format '{{.ServerVersion}}' | Out-Host
    if ($LASTEXITCODE -ne 0) { throw 'Docker daemon is unavailable.' }
    if (-not (Test-Path -LiteralPath $v1 -PathType Leaf) -or
        -not (Test-Path -LiteralPath $v2 -PathType Leaf)) { throw 'V1 or V2 SQL file is missing.' }
    $names = @(Invoke-Docker ps -a --filter "name=^/$containerName`$" --format '{{.Names}}')
    if ($names.Count -gt 0) { throw "Container name is already in use: $containerName" }
    $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)
    try { $listener.Start() } finally { $listener.Stop() }

    $created = (Invoke-Docker create --name $containerName --label "weekly-test-token=$token" `
        -e "POSTGRES_DB=$database" -e "POSTGRES_USER=$user" -e "POSTGRES_PASSWORD=$password" `
        -p "127.0.0.1:${Port}:5432" postgres:16) -join ''
    if ($created -notmatch '^[a-f0-9]{64}$') { throw 'Docker did not return a full container ID.' }
    $containerId = $created
    Verify-Container
    Invoke-Docker start $containerId | Out-Null
    $ready = $false
    for ($i = 0; $i -lt 60; $i++) {
        & docker exec $containerId pg_isready -q -U $user -d $database
        if ($LASTEXITCODE -eq 0) { $ready = $true; break }
        Start-Sleep -Seconds 1
    }
    if (-not $ready) { throw 'PostgreSQL readiness timeout.' }
    Verify-Container
    $identity = (Sql 'SELECT current_database() || '':'' || current_user;') -join ''
    if ($identity -ne "${database}:${user}") { throw "Database identity mismatch: $identity" }
    Write-Host "Disposable PostgreSQL container: $containerId; database: $identity"
    Sql 'SELECT version();' | Out-Host

    $content = [System.IO.File]::ReadAllText($v1)
    $pattern = '(?m)^\\(?:un)?restrict [^\r\n]+(?:\r?\n|$)'
    if ([regex]::Matches($content, $pattern).Count -ne 2) {
        throw 'Unexpected pg_dump restrict directives; inspect V1 before adapting it.'
    }
    $adapted = [regex]::Replace($content, $pattern, '')
    [System.IO.File]::WriteAllText($tempV1, $adapted, [System.Text.UTF8Encoding]::new($false))
    Verify-Container
    Invoke-Docker cp $tempV1 "${containerId}:/tmp/weekly-v1.sql" | Out-Null
    Invoke-Docker cp $v2 "${containerId}:/tmp/weekly-v2.sql" | Out-Null
    Verify-Container
    Invoke-Docker exec $containerId psql -X -v ON_ERROR_STOP=1 -U $user -d $database -f /tmp/weekly-v1.sql | Out-Host
    Verify-Container
    Invoke-Docker exec $containerId psql -X -v ON_ERROR_STOP=1 -U $user -d $database -f /tmp/weekly-v2.sql | Out-Host

    $tables = (Sql "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relname IN ('weekly_closings','weekly_closing_pochis','weekly_closing_reopens');") -join ''
    $badFks = (Sql "SELECT count(*) FROM pg_constraint WHERE contype='f' AND connamespace='public'::regnamespace AND NOT convalidated;") -join ''
    $fks = (Sql "SELECT count(*) FROM pg_constraint WHERE contype='f' AND connamespace='public'::regnamespace;") -join ''
    $constraint = (Sql "SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid='public.weekly_closings'::regclass AND conname='chk_weekly_closings_admin_close';") -join ''
    if ($tables -ne '3' -or $badFks -ne '0' -or [int]$fks -eq 0 -or
        $constraint -notmatch 'admin_closed_by IS NOT NULL' -or $constraint -notmatch 'admin_closed_at IS NOT NULL') {
        throw 'Schema or constraint verification failed.'
    }
    Sql "BEGIN; INSERT INTO users(name,username,password_hash,role) VALUES ('test','constraint-check','test','OWNER'); INSERT INTO weekly_closings(owner_id,week_year,week_number,week_start,week_end,status,admin_closed_by,admin_closed_at) SELECT id,2020,1,'2019-12-30','2020-01-05','OPEN',id,now() FROM users WHERE username='constraint-check'; ROLLBACK;" | Out-Null
    Sql "CREATE TABLE public.weekly_test_identity (token text NOT NULL); INSERT INTO public.weekly_test_identity VALUES ('$token');" | Out-Null

    $env:WEEKLY_CONCURRENCY_ENABLED = 'true'
    $env:WEEKLY_CONCURRENCY_PORT = "$Port"
    $env:WEEKLY_CONCURRENCY_TOKEN = $token
    Push-Location (Join-Path $repo 'backend')
    try {
        for ($round = 1; $round -le 2; $round++) {
            Write-Host "Concurrency test round $round of 2"
            & .\mvnw.cmd '-Dtest=WeeklyClosingConcurrencyPostgresTest' test
            if ($LASTEXITCODE -ne 0) { throw "Concurrency tests failed in round $round." }
            $report = Join-Path (Get-Location) 'target\surefire-reports\TEST-com.administrapochi.services.WeeklyClosingConcurrencyPostgresTest.xml'
            if (-not (Test-Path -LiteralPath $report -PathType Leaf)) { throw 'Surefire report is missing.' }
            [xml] $result = Get-Content -LiteralPath $report -Raw
            if ([int]$result.testsuite.tests -ne 13 -or [int]$result.testsuite.failures -ne 0 -or
                [int]$result.testsuite.errors -ne 0 -or [int]$result.testsuite.skipped -ne 0) {
                throw "Concurrency test report is incomplete or contains failures in round $round."
            }
        }
    } finally { Pop-Location }
} finally {
    foreach ($name in $envNames) {
        [Environment]::SetEnvironmentVariable($name, $oldEnv[$name], 'Process')
    }
    try {
        if ($containerId) {
            try {
                Verify-Container
                $deadlocks = @(Invoke-Docker logs $containerId 2>&1 | Select-String -Pattern 'deadlock detected')
                if ($deadlocks.Count -gt 0) {
                    $deadlocks | ForEach-Object { Write-Warning $_ }
                    throw 'PostgreSQL reported a deadlock.'
                }
            } finally {
                Verify-Container
                Invoke-Docker rm -f -v $containerId | Out-Host
            }
        }
    } finally {
        if (Test-Path -LiteralPath $tempV1 -PathType Leaf) { Remove-Item -LiteralPath $tempV1 }
    }
}
