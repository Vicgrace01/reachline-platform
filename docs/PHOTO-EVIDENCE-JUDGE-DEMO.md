# Reachline photo-evidence judge demonstration

## Retailer-to-manager shelf verification

1. Sign in through the normal demo workspace as a retailer and select the shop/outlet.
2. Create a replenishment request. A distributor participant advances it through acceptance, allocation and dispatch.
3. The retailer opens **My orders** and confirms receipt when the order is dispatched.
4. The retailer returns to **Retail home**. Shelf-photo capture is enabled for the delivered order and selected outlet.
5. The retailer photographs Gino Tomato Mix Classic 50g on the shelf and submits the photo. The API stores the linked retailer request ID with the image.
6. A manufacturer manager opens **Stock check-in / Availability** in the normal workspace. The incoming photograph appears in the review queue as a large preview.
7. The manager opens the full-size inspection view, checks outlet, order and submission context, then approves or rejects it.
8. Approval creates a manager-reviewed stock observation and recalculates market readiness. The action appears in the shared audit history.

## Judge participation

Judges should participate through the same role-based workspaces used by the product: retailer, distributor and manufacturer. The retailer-to-manager workflow above is the primary demonstration path; the separate Judge Room is not required for this flow.

## Integrity limits

- These are demo records and judge/retailer-submitted photographs, not GBfoods pilot evidence.
- The browser capture attribute is a camera hint; a browser may still allow gallery selection.
- The server records photo submission time. Original camera capture time, EXIF metadata and GPS are not independently authenticated or validated.
- The image is re-encoded and compressed in the browser before upload. This build is not EXIF-preserving and does not perform AI product recognition.
- The manufacturer performs a human visual review. No automated product classification or anti-spoofing model is implemented.
- The role/session system remains a demonstration and is not production authentication. Review role is supplied by the client.
- Photo records are held in the API's in-memory repository. They are shared while the current service process runs, but are lost on service restart or demo reset. This is not durable production storage.
