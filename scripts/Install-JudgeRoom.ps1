param(
  [string]$ProjectRoot = (Get-Location).Path
)
$ErrorActionPreference = "Stop"
$root = (Resolve-Path -LiteralPath $ProjectRoot).Path
$landing = Join-Path $root "apps\web\src\components\LandingPage.tsx"
$component = Join-Path $root "apps\web\src\components\JudgeRoom.tsx"
$page = Join-Path $root "apps\web\src\app\judges\page.tsx"

if (-not (Test-Path (Join-Path $root ".git"))) { throw "ProjectRoot is not a Git repository: $root" }
if (-not (Test-Path $landing)) { throw "Cannot find Reachline LandingPage.tsx under $root" }
if (-not (Test-Path $component)) { throw "JudgeRoom.tsx is missing. Extract the ZIP into the project root first." }
if (-not (Test-Path $page)) { throw "judges\page.tsx is missing. Extract the ZIP into the project root first." }

$source = [System.IO.File]::ReadAllText($landing)
$needle = '<Link href="/login" className="button button--outline">Enter workspace <ArrowUpRight size={16} /></Link>'
if ($source.Contains('href="/judges"')) {
  Write-Host "Landing page already links to /judges." -ForegroundColor Yellow
} elseif ($source.Contains($needle)) {
  $addition = '<Link href="/judges" className="button button--dark">Interactive judge room <ArrowRight size={16} /></Link>'
  $updated = $source.Replace($needle, $needle + "`r`n            " + $addition)
  Copy-Item -LiteralPath $landing -Destination ($landing + '.bak') -Force
  [System.IO.File]::WriteAllText($landing, $updated, (New-Object System.Text.UTF8Encoding($false)))
  Write-Host "Added the public Judge Room link. LandingPage.tsx.bak created." -ForegroundColor Green
} else {
  throw "Could not find the expected Enter workspace link. No landing-page change was made."
}

Push-Location (Join-Path $root "apps\web")
try {
  if (-not (Test-Path "node_modules")) { throw "apps\web\node_modules is missing. Run npm install in apps\web, then rerun this script." }
  Write-Host "Running TypeScript check..." -ForegroundColor Cyan
  npm run typecheck
  if ($LASTEXITCODE -ne 0) { throw "TypeScript check failed. Fix the errors before deploying." }
  Write-Host "Running production build..." -ForegroundColor Cyan
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "Production build failed. Fix the errors before deploying." }
} finally { Pop-Location }

Push-Location $root
try {
  git add "apps/web/src/components/JudgeRoom.tsx" "apps/web/src/app/judges/page.tsx" "apps/web/src/components/LandingPage.tsx" "scripts/Install-JudgeRoom.ps1" "docs/JUDGE-DEMO-GUIDE.md"
  git commit -m "Add interactive shared judge demo room"
  if ($LASTEXITCODE -ne 0) { throw "Git commit failed. Review git status and commit manually if necessary." }
  git push origin main
  if ($LASTEXITCODE -ne 0) { throw "Git push failed. The local commit exists; resolve the push issue and push main." }
} finally { Pop-Location }
Write-Host "Judge Room added and pushed. After deployment, open /judges on your Reachline URL." -ForegroundColor Green
