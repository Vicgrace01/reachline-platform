param(
    [string]$Owner = 'Vicgrace01',
    [string]$Repository = 'reachline-platform',
    [ValidateSet('public', 'private')][string]$Visibility = 'public'
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $Root

Write-Host ''
Write-Host 'REACHLINE - GITHUB PUBLISHER' -ForegroundColor Cyan
Write-Host ('Project root: ' + $Root) -ForegroundColor Gray

if (!(Test-Path -LiteralPath '.\render.yaml')) { throw 'render.yaml is missing from the project root.' }
if (!(Test-Path -LiteralPath '.\Dockerfile')) { throw 'Dockerfile is missing from the project root.' }
if (!(Get-Command git -ErrorAction SilentlyContinue)) { throw 'Git is not installed or is not on PATH.' }

# Confirm sensitive/local files are ignored before staging anything.
$GitIgnoreText = Get-Content -LiteralPath '.\.gitignore' -Raw
foreach ($RequiredIgnore in @('.env', '.env.local', 'node_modules/', '.venv/')) {
    if ($GitIgnoreText -notmatch [regex]::Escape($RequiredIgnore)) {
        throw ('Required ignore rule is missing from .gitignore: ' + $RequiredIgnore)
    }
}

if (!(Test-Path -LiteralPath '.\.git')) {
    git init
    if ($LASTEXITCODE -ne 0) { throw 'git init failed.' }
}

git branch -M main
if ($LASTEXITCODE -ne 0) { throw 'Could not set the main branch.' }

$ConfiguredName = git config user.name
if (!$ConfiguredName) { git config user.name 'Victor Nwaruwe' }
$ConfiguredEmail = git config user.email
if (!$ConfiguredEmail) { git config user.email '216505386+Vicgrace01@users.noreply.github.com' }

git add --all
if ($LASTEXITCODE -ne 0) { throw 'git add failed.' }

$Staged = @(git diff --cached --name-only)
$Forbidden = @($Staged | Where-Object { (($_ -match '(^|/)\.env($|\.)') -and ($_ -notmatch '(^|/)\.env\.example$')) -or ($_ -match '(^|/)node_modules/') -or ($_ -match '(^|/)\.venv/') })
if ($Forbidden.Count -gt 0) {
    throw ('Refusing to commit local secrets or dependencies: ' + ($Forbidden -join ', '))
}

if ($Staged.Count -gt 0) {
    git commit -m 'Prepare Reachline full-stack MVP for deployment'
    if ($LASTEXITCODE -ne 0) { throw 'git commit failed.' }
} else {
    git rev-parse --verify HEAD *> $null
    if ($LASTEXITCODE -ne 0) { throw 'Nothing is staged and there is no initial commit to push.' }
}

$FullName = $Owner + '/' + $Repository
$RemoteUrl = 'https://github.com/' + $FullName + '.git'
$Gh = Get-Command gh -ErrorAction SilentlyContinue
$GhReady = $false
if ($Gh) {
    gh auth status *> $null
    if ($LASTEXITCODE -eq 0) { $GhReady = $true }
}

if ($GhReady) {
    gh repo view $FullName *> $null
    if ($LASTEXITCODE -ne 0) {
        Write-Host ('Creating GitHub repository: ' + $FullName) -ForegroundColor Cyan
        gh repo create $FullName ('--' + $Visibility) --source . --remote origin --push --description 'Reachline - Adaptive Coverage Orchestration for FMCG Route-to-Market'
        if ($LASTEXITCODE -ne 0) { throw 'GitHub repository creation or push failed. Run gh auth status and retry.' }
    } else {
        $CurrentRemote = git remote get-url origin 2>$null
        if (!$CurrentRemote) {
            git remote add origin $RemoteUrl
            if ($LASTEXITCODE -ne 0) { throw 'Could not add the GitHub remote.' }
        } elseif ($CurrentRemote -ne $RemoteUrl) {
            git remote set-url origin $RemoteUrl
            if ($LASTEXITCODE -ne 0) { throw 'Could not update the GitHub remote.' }
        }
        git push -u origin main
        if ($LASTEXITCODE -ne 0) { throw 'Git push failed. Check GitHub permissions and retry.' }
    }
    Write-Host ''
    Write-Host ('SUCCESS: https://github.com/' + $FullName) -ForegroundColor Green
    Write-Host 'Next: connect this repository in Render Blueprint deploy.' -ForegroundColor Cyan
    exit 0
}

$CurrentRemote = git remote get-url origin 2>$null
if (!$CurrentRemote) {
    git remote add origin $RemoteUrl
    if ($LASTEXITCODE -ne 0) { throw 'Could not add the GitHub remote.' }
} elseif ($CurrentRemote -ne $RemoteUrl) {
    git remote set-url origin $RemoteUrl
    if ($LASTEXITCODE -ne 0) { throw 'Could not update the GitHub remote.' }
}

Write-Host ''
Write-Host 'Git commit is ready. GitHub CLI is missing or not authenticated.' -ForegroundColor Yellow
Write-Host ('Create an empty repository here: https://github.com/new?name=' + $Repository) -ForegroundColor Cyan
try { Start-Process ('https://github.com/new?name=' + $Repository) } catch { }
Write-Host 'On GitHub, create the repository WITHOUT a README, .gitignore or license.' -ForegroundColor Cyan
Write-Host 'Then return here and run:' -ForegroundColor Cyan
Write-Host 'git push -u origin main' -ForegroundColor White
Write-Host ('Repository URL: https://github.com/' + $FullName) -ForegroundColor Green
