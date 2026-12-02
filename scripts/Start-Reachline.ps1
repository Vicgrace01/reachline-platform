$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$ApiScript = Join-Path $PSScriptRoot "Start-API.ps1"
$WebScript = Join-Path $PSScriptRoot "Start-Web.ps1"

Write-Host "`nREACHLINE FULL APPLICATION" -ForegroundColor Green
Write-Host "Opening the API and the web app in separate PowerShell windows." -ForegroundColor Cyan
Write-Host "Keep both windows open while using Reachline." -ForegroundColor Yellow

$Shell = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"
if (-not (Test-Path $Shell)) { $Shell = "powershell.exe" }
Start-Process -FilePath $Shell -ArgumentList @("-NoExit", "-ExecutionPolicy", "Bypass", "-File", "`"$ApiScript`"")
Start-Sleep -Seconds 2
Start-Process -FilePath $Shell -ArgumentList @("-NoExit", "-ExecutionPolicy", "Bypass", "-File", "`"$WebScript`"")
Write-Host "`nWhen Next.js reports Ready, open http://localhost:3000" -ForegroundColor Green
