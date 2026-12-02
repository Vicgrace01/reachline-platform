# Deploy Reachline to GitHub + Render

This package deploys the Next.js frontend and FastAPI API together as one Render web service. The browser calls `/api/v1`; Next.js proxies those requests to FastAPI inside the same container. This avoids a second service, CORS configuration, and manually copying an API URL.

## 1. Publish to GitHub (PowerShell)

Extract the ZIP, open PowerShell in the extracted `Reachline_Complete_Rebuild` folder, then run:

```powershell
.\scripts\Publish-Reachline.ps1
```

If GitHub CLI (`gh`) is installed and authenticated, the script creates `Vicgrace01/reachline-platform` and pushes the code. If not, it prepares the Git commit and prints the one-time GitHub repository creation steps. Create an **empty** repository named `reachline-platform`, then run `git push -u origin main`.

## 2. Deploy using the Render Blueprint

1. Open https://dashboard.render.com/blueprints/new
2. Connect/select `Vicgrace01/reachline-platform`.
3. Render reads the root `render.yaml` and builds the Docker service.
4. Keep the service name `reachline-platform` and region `Frankfurt`.
5. Select **Apply** / **Deploy Blueprint**.
6. Wait for the Docker build and service health check to pass.

Render's Blueprint reference: https://render.com/docs/blueprint-spec

## 3. Verify the live app

Open the generated `https://reachline-platform.onrender.com` URL. Check:

- `/` — public landing page
- `/demo` — guided demo
- `/login` — role entry
- `/workspace` — role workspaces
- `/api/v1/health` — API health through the same public origin
- `/docs` is not enabled on the frontend; API docs are available locally at `http://127.0.0.1:8000/docs` during development.

## Important prototype limits

- API data is in-memory synthetic demo data. A container restart resets the demo seed; it is not persistent production storage.
- Role selection is a demo identity switch, not production authentication or tenant isolation.
- No GBfoods ERP/SAP/DMS, WhatsApp, USSD, payment or fintech integration is connected.
- The demo must not be presented as live GBfoods data.
- Render free web services can spin down when idle; first request after idle may take longer. For a continuous judge demo, use an appropriate paid instance or wake the service before presenting.
