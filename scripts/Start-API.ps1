$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$ApiPath = Join-Path $Root "apps\api"
$Requirements = Join-Path $ApiPath "requirements.txt"

Write-Host "`n==============================================" -ForegroundColor Green
Write-Host " REACHLINE API - ADAPTIVE COVERAGE ENGINE" -ForegroundColor Green
Write-Host "==============================================" -ForegroundColor Green

# Reuse a previously created environment where possible.
$PythonExe = $null
$Candidates = @(
    (Join-Path $Root ".venv311\Scripts\python.exe"),
    (Join-Path $Root ".venv\Scripts\python.exe")
)
foreach ($Candidate in $Candidates) {
    if (Test-Path $Candidate) { $PythonExe = $Candidate; break }
}

if (-not $PythonExe) {
    $VenvPath = Join-Path $Root ".venv311"
    $PyLauncher = Get-Command py -ErrorAction SilentlyContinue
    if ($PyLauncher) {
        & py -3.11 -m venv $VenvPath
        if ($LASTEXITCODE -ne 0) {
            Write-Warning "Python 3.11 was not found. Trying the default Python launcher."
            & py -3 -m venv $VenvPath
        }
    } else {
        $PythonCommand = Get-Command python -ErrorAction SilentlyContinue
        if (-not $PythonCommand) { throw "Python was not found. Install Python 3.11 or newer, then rerun this script." }
        & python -m venv $VenvPath
    }
    $PythonExe = Join-Path $VenvPath "Scripts\python.exe"
}

if (-not (Test-Path $PythonExe)) { throw "Could not locate the Reachline virtual-environment Python executable." }
$Version = & $PythonExe --version
Write-Host "Using $Version at $PythonExe" -ForegroundColor Cyan

& $PythonExe -c "import fastapi, uvicorn, pydantic" 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Installing API dependencies (first run only)..." -ForegroundColor Yellow
    & $PythonExe -m pip install -r $Requirements
    if ($LASTEXITCODE -ne 0) { throw "Python dependency installation failed." }
} else {
    Write-Host "API dependencies already installed; reusing the existing environment." -ForegroundColor DarkGreen
}

$env:PYTHONPATH = $ApiPath
$env:CORS_ORIGINS = "http://localhost:3000,http://127.0.0.1:3000"
Set-Location $Root
Write-Host "`nAPI: http://127.0.0.1:8000" -ForegroundColor Green
Write-Host "Docs: http://127.0.0.1:8000/docs" -ForegroundColor Green
Write-Host "Synthetic demo data resets when the API process restarts." -ForegroundColor Yellow
& $PythonExe -m uvicorn reachline_api.main:app --app-dir $ApiPath --reload --host 127.0.0.1 --port 8000
