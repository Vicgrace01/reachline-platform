$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$PythonExe = @(
    (Join-Path $Root ".venv311\Scripts\python.exe"),
    (Join-Path $Root ".venv\Scripts\python.exe")
) | Where-Object { Test-Path $_ } | Select-Object -First 1

if (-not $PythonExe) { throw "No existing Python environment found. Run scripts\Start-API.ps1 once first." }

Write-Host "=== REACHLINE API TESTS ===" -ForegroundColor Cyan
Set-Location $Root
$env:PYTHONPATH = Join-Path $Root "apps\api"
& $PythonExe -m pytest -q apps/api/tests
if ($LASTEXITCODE -ne 0) { throw "API tests failed." }

Write-Host "`n=== REACHLINE WEB TYPECHECK ===" -ForegroundColor Cyan
Set-Location (Join-Path $Root "apps\web")
if (-not (Test-Path ".\node_modules\next\package.json")) { throw "Web dependencies are missing. Run npm install in apps\web first." }
npm run typecheck
if ($LASTEXITCODE -ne 0) { throw "Web typecheck failed." }
Write-Host "`nAll configured checks passed." -ForegroundColor Green
