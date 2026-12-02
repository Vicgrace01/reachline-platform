# Reachline product experience map

## Public visitor journey
1. Reachline splash resolves the brand mark and market-to-shelf route.
2. Landing hero identifies Reachline as an Adaptive Route-to-Market platform for FMCG manufacturers.
3. Product story explains PLAN → MAP → MATCH → EXECUTE → VERIFY → IMPROVE.
4. Adaptive-path section shows pooled demand, underserved-market channel expansion and consented finance referral.
5. Participant section explains manufacturer, distributor, field and retailer responsibilities.
6. Visitor enters the guided product walkthrough or role-entry screen.

## Shared Coverage Mission model
The current backend retains the internal API entity name `LaunchWave` from the starter. The UI presents it as a manufacturer Coverage Mission. Its mission data includes product/SKU, markets, target outlet IDs, distributor mapping and readiness policy.

## Role workspaces

### Manufacturer
Command centre → Coverage Missions → Markets & Outlets → Demand Desk → Channel Partners → Execution Board → Availability → Insights → Data Connections → Audit.

### Distributor
Partner overview → Fulfilment queue → Retailer demand → Partner performance → Activity history.

### Field representative
Selected market → priority outlet checks → stock verification → submission history.

### Retailer
Retail home → replenishment request → order progress → retailer stock check-in.

### Analyst
Overview → market evidence → performance → partner scorecards → audit.

## Key deterministic rules
- Available / unavailable / unknown / stale are different states.
- Evidence coverage and availability have separate denominators.
- Distributor stock is not shelf availability.
- Replenishment request status advances through an allowed lifecycle; invalid jumps are rejected by the API.
- Pooled preview accepts only at least two new requests from the same mission, market and SKU.
- Pooled cost is calculated from user-entered assumptions and labelled accordingly.
- Activation is only released when readiness is `READY` and an authorised manager role submits the approval reason.
