$ErrorActionPreference = 'Stop'
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = New-Object Security.Principal.WindowsPrincipal($identity)
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Open PowerShell as Administrator and run this script. No configuration was changed.'
}
$configPath = 'C:\Program Files\MongoDB\Server\8.2\bin\mongod.cfg'
$backupPath = 'C:\FinStock\server\.mongodb\mongod.cfg.before-replica-set'
$config = [IO.File]::ReadAllText($configPath)
if ($config -notmatch 'dbPath:\s*C:\\Program Files\\MongoDB\\Server\\8\.2\\data' -or $config -notmatch 'bindIp:\s*127\.0\.0\.1') {
    throw 'MongoDB configuration differs from the inspected local service. No changes made.'
}
if ($config -notmatch '(?m)^replication:') {
    if ($config -notmatch '(?m)^#replication:') { throw 'Expected replication marker is missing. No changes made.' }
    if (-not (Test-Path -LiteralPath $backupPath)) { Copy-Item -LiteralPath $configPath -Destination $backupPath }
    $updated = $config -replace '(?m)^#replication:', "replication:`r`n  replSetName: finstock-rs"
    [IO.File]::WriteAllText($configPath, $updated)
    try { Restart-Service -Name MongoDB -ErrorAction Stop }
    catch {
        [IO.File]::WriteAllText($configPath, $config)
        Start-Service -Name MongoDB -ErrorAction SilentlyContinue
        throw 'Service restart failed. Original configuration restored; inspect the MongoDB service before retrying.'
    }
} elseif ($config -notmatch 'replSetName:\s*finstock-rs') {
    throw 'A different replica-set configuration exists. No changes made.'
}
& 'C:\Program Files\nodejs\node.exe' (Join-Path $PSScriptRoot 'initialize-local-replica-set.js')
if ($LASTEXITCODE -ne 0) { throw 'Replica configuration is enabled but initialization needs review. Run the initialization script again after checking MongoDB.' }
