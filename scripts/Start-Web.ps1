$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$WebPath = Join-Path $Root "apps\web"
Set-Location $WebPath

Write-Host "`n==============================================" -ForegroundColor Green
Write-Host " REACHLINE - FULL PRODUCT EXPERIENCE" -ForegroundColor Green
Write-Host "==============================================" -ForegroundColor Green

if (-not (Test-Path ".env.local")) {
    Copy-Item ".env.example" ".env.local"
}

# When this ZIP is extracted over the existing Reachline project, its installed
# node_modules is intentionally preserved and reused. A fresh folder installs once.
if (-not (Test-Path ".\node_modules\next\package.json")) {
    Write-Host "Installing pinned web dependencies (first run in a fresh folder)..." -ForegroundColor Yellow
    npm install
    if ($LASTEXITCODE -ne 0) { throw "Web dependency installation failed. Check network access and rerun npm install in apps\web." }
} else {
    Write-Host "Existing Next.js dependencies found; reusing node_modules." -ForegroundColor DarkGreen
}

if (Test-Path ".next") {
    Remove-Item ".next" -Recurse -Force
}
Write-Host "`nWeb: http://localhost:3000" -ForegroundColor Green
Write-Host "API expected at: http://127.0.0.1:8000" -ForegroundColor Green
npm run dev
