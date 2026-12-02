# Reachline — Complete UI + API Rebuild

**Adaptive Coverage Orchestration for FMCG Route-to-Market**

This package rebuilds the Reachline product experience around the existing FastAPI decision engine. It is designed to be extracted over the existing `Reachline_Starter_Batch_01` folder so the previously installed `.venv` and `apps\web\node_modules` can be reused.

## Start Reachline on Windows

### Recommended: overlay the package onto the existing project

This avoids repeating dependency downloads where the old project already has its Python virtual environment and Node dependencies.

1. Download `Reachline_Complete_Rebuild.zip`.
2. Stop any previous Reachline API and Next.js terminals.
3. Run PowerShell:

```powershell
$ErrorActionPreference = "Stop"
Expand-Archive -LiteralPath "$HOME\Downloads\Reachline_Complete_Rebuild.zip" -DestinationPath "$HOME\Reachline_Starter_Batch_01" -Force
Set-Location "$HOME\Reachline_Starter_Batch_01"
.\scripts\Start-Reachline.ps1
```

The ZIP contains `apps`, `scripts`, `README.md` and the root Python configuration. It deliberately excludes `node_modules`, `.next` and Python virtual environments, so extracting over the old project does not replace the dependency folders.

Two PowerShell windows open: one for FastAPI and one for Next.js. Keep both open. When Next.js reports `Ready`, open:

- Public product landing page: <http://localhost:3000>
- Guided product walkthrough: <http://localhost:3000/demo>
- Sign-in / role entry: <http://localhost:3000/login>
- Workspace: <http://localhost:3000/workspace>
- API documentation: <http://127.0.0.1:8000/docs>

### Fresh folder installation

When using a new folder instead of overlaying the existing project, run `scripts\Start-Reachline.ps1` as above. The scripts create a Python virtual environment and install API packages if needed, and run `npm install` once if `apps\web\node_modules` is absent. A network connection is required for that first-time dependency install.

## Product experience included

### Public entry
- Branded animated splash with skip and reduced-motion handling.
- FMCG Route-to-Market landing page with an interactive-looking coverage engine visual.
- Product narrative covering market intelligence, adaptive coverage paths and connected participant roles.
- Calls to explore the guided product walkthrough or enter a workspace.

### Guided demonstration
- Resets the deterministic synthetic dataset.
- Loads the manufacturer objective and three market clusters.
- Shows initial market readiness and outlet-level stock evidence.
- Posts twelve new field stock observations through the API.
- Recalculates readiness using deterministic backend policy rules.
- Calculates pooled-delivery cost using explicitly entered synthetic assumptions.
- Stops at the human approval gate; a manager action is required to release activation.
- Displays next-wave advice and the audit history.
- Supports play, pause, resume and reset.

### Role-specific workspaces
The role chooser opens a different workspace experience for:
- **Manufacturer / RTM manager:** Command Centre, Coverage Missions, Market Explorer, Demand Desk, Channel Partners, Execution Board, Availability, Insights, Data Connections and Audit.
- **Distributor:** Partner overview, fulfilment queue, retailer demand, observed partner performance and activity history.
- **Field representative:** Priority outlet checks, market selection and stock verification.
- **Retailer:** Retail home, replenishment request, order activity and retailer stock check-in.
- **Analyst / reviewer:** Market evidence, performance and audit.

### API-backed operations
- Market workspace and readiness calculations.
- Outlet list with current evidence state and timestamp.
- Distributor/partner stock and delivery capacity.
- Partner acceptance and delivery-completion rates from request history.
- Retailer replenishment request creation and lifecycle updates.
- Individual-drop versus pooled-route cost preview.
- Stock evidence submission from field or retailer role.
- Human-controlled activation approval.
- Next-wave recommendation.
- Audit history and synthetic demo reset.

## Seed data and product scenario

The API starts with **synthetic demo records**:
- Gino Tomato Mix Classic, 50g (synthetic SKU record).
- Three simulated market clusters.
- Thirty target outlets per cluster (90 total).
- Three simulated distribution partners.
- Seeded outlet evidence and eight retailer replenishment records.

The proposed GBfoods pilot described in the pitch is a separate proposal: Gino Tomato Mix Classic 50g in the Oyingbo–Ebute Metta catchment, with 2–3 GBfoods-approved partners and 42 proposed retailers. The prototype's 90 synthetic outlet records are not GBfoods outlets and are not represented as that proposed 42-outlet pilot.

## Checks

Run from the project root after both dependency environments are available:

```powershell
.\scripts\Run-Checks.ps1
```

The API test suite currently contains 13 tests covering readiness, evidence states, approval controls, outlet/partner reads, retailer requests, request-state transitions and pooled-cost arithmetic.

Manual commands:

```powershell
# API tests
$env:PYTHONPATH = "$PWD\apps\api"
& .\.venv\Scripts\python.exe -m pytest -q apps/api/tests

# Web checks
Set-Location .\apps\web
npm run typecheck
npm run build
```

If your working Python environment is `.venv311`, use that interpreter path instead of `.venv`.

## Important prototype boundaries

This is a **full-stack hackathon prototype**, not a production GBfoods deployment.

- The API repository is in-memory. Restarting the API or using Reset Demo restores the synthetic seed; it is not persistent production storage.
- Role selection is a demonstration identity switch. It is not real authentication, tenant isolation or production role-based authorisation.
- The readiness engine is deterministic and API-backed. A market cannot be released unless the backend returns `READY`; release is a manager action and is audited.
- The pooled-delivery feature currently calculates a cost preview from user-entered assumptions. It does not create a supplier booking, live consolidated dispatch or verified transport quotation.
- Partner scorecards are calculated from synthetic request history, not live distributor service-level agreements or audited performance.
- The Connections screen previews CSV headers and row count in the browser. It does not import files into the API or persist a mapping.
- No live SAP, ERP, SFA, DMS, WhatsApp, USSD, payment or fintech integration is connected.
- Offline field capture/synchronisation, predictive stock-out models, credit underwriting and automated partner incentives are roadmap capabilities, not working integrations in this build.
- Outlet coordinates and cluster geometry are illustrative. They are not a verified Oyingbo outlet map.
- All demo requests, stock checks, partner quantities, cost inputs and resulting metrics are synthetic or user-entered demonstration data.

## Main folders

```text
apps/
  api/
    reachline_api/
    tests/
  web/
    src/app/
    src/components/
    src/lib/
scripts/
  Start-Reachline.ps1
  Start-API.ps1
  Start-Web.ps1
  Run-Checks.ps1
```

## Deploy to GitHub + Render

The repository includes a single-service Render deployment. It runs the Next.js frontend and FastAPI demo API in one Docker web service; frontend API requests use same-origin `/api/v1` routing, so no second public API URL or CORS setup is required.

1. Extract the ZIP and open PowerShell in the project root.
2. Run `scripts\Publish-Reachline.ps1`. With GitHub CLI installed and authenticated, it creates `Vicgrace01/reachline-platform` and pushes the initial commit. Without GitHub CLI, it prepares the local commit and prints the GitHub repository creation/push steps.
3. Open <https://dashboard.render.com/blueprints/new>, select `Vicgrace01/reachline-platform`, and apply the root `render.yaml` Blueprint.
4. Open the generated `https://reachline-platform.onrender.com` URL and check `/api/v1/health`.

See [DEPLOY-NOW.md](DEPLOY-NOW.md) for the exact deployment steps and prototype limitations.
