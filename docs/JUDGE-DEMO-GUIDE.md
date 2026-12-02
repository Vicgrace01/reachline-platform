# Reachline — Judge Demo Room

## Open

After the patch has been built and deployed, open:

`https://reachline-platform.onrender.com/judges`

The public landing page also includes an **Interactive judge room** link.

## How judges can participate

The room uses one shared in-memory demo API. Each participant chooses a display name and a role. Changes appear for other participants after the five-second refresh interval.

1. **Retailer:** choose an outlet, enter a carton quantity and submit at least two replenishment requests.
2. **Manufacturer / RTM manager:** while the requests are still NEW, select them and calculate the demand-pooling cost preview. It uses the costs entered in the form and does not dispatch a vehicle.
3. **Distributor:** switch role, accept each new request, allocate stock and mark it dispatched.
4. **Retailer:** switch role and confirm receipt of dispatched orders.
5. **Field representative:** choose at least 12 different red/out-of-stock outlets in Demo Cluster A, submit an in-stock observation for each, and watch the readiness calculation update. The original seed begins at 11/30 in stock; 12 distinct positive observations bring it to 23/30 (76.7%), meeting the demo's 75% availability rule with complete fresh evidence.
6. **Manufacturer / RTM manager:** review the current readiness decision and approve activation once the API reports READY.
7. **Any participant:** inspect the shared outlet grid, partner assignment and audit events.

## Honest demo boundaries

- All outlet, partner, order and stock records are synthetic.
- The outlet grid is a selector, not a surveyed map of Oyingbo.
- Field observations in this room are simulated online inputs. Camera capture, GPS validation and anti-fraud evidence checks are not implemented yet.
- The partner is preassigned by the demo seed. Automated multi-partner ranking is not implemented yet.
- Demand pooling is a cost preview based on user-entered assumptions. It does not book or dispatch a consolidated trip.
- Role switching is not authentication or access control.
- State is shared only while the single demo API process is running. An API restart resets the in-memory data. The reset button clears changes for every participant.

## Build and deploy

Extract the patch ZIP into the Reachline repository root, then run:

```powershell
.\scripts\Install-JudgeRoom.ps1 -ProjectRoot .
```

The script updates the landing-page link, runs the web typecheck and production build, commits the new room, guide and landing-page link, and pushes `main`. A connected Render service with auto-deploy enabled should then build the new revision.
