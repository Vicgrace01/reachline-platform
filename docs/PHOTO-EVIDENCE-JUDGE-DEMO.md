# Reachline photo-evidence judge demonstration

## What it demonstrates

1. A participant opens `/judges?join=field` on a phone using the QR code on the manufacturer view.
2. The phone opens the field-contributor experience and offers the rear camera through the browser's file input capture hint.
3. The participant photographs Gino Tomato Mix Classic 50g in the outlet/shelf context and submits it.
4. The photograph is stored in the shared demo API's in-memory repository and appears in the manufacturer review queue.
5. The manufacturer reviewer visually approves or rejects it. Approval creates a field-verified stock observation using the server's photo-submission timestamp and updates readiness.
6. The decision is appended to the shared audit history.

## Important integrity limits

- This is a live judge-submitted photo, not a GBfoods pilot record.
- The browser capture attribute is a camera hint. A browser may still permit choosing a gallery image.
- The server records upload/submission time, not a cryptographically trusted camera capture time.
- GPS is not captured or independently validated.
- A human manager reviews the image. There is no automated product recognition or anti-spoofing model in this build.
- Images are held in the demo API's in-memory store. They are shared while the current service process is running, but reset on API restart or a demo reset. This is not durable production storage.
- For the clearest demonstration, photograph a real sachet on a visible retail shelf with surrounding shop context, not against a blank background.
