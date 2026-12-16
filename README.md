# PrintDrop Queue

A single Node.js/Express service for a small print counter. The same Render Web Service hosts its static pages, API, live queue and Server-Sent Events (SSE) endpoints.

## Features

- Customer upload for PDF, JPG and PNG (up to 5 MB), mobile-friendly queue status and cancellation.
- PDF page count via `pdf-lib`, configurable B&W/color/duplex pricing and copy count.
- In-memory-only temporary file buffers, 150 MB RAM ceiling, upload reservation against concurrent requests, 10-minute TTL and periodic zero-fill cleanup.
- SJF queue ranking with a four-page-per-minute aging boost.
- Shopkeeper PIN login, live queue, one-time authenticated print stream, done-and-wipe action, rates editor and QR poster.
- 25-second SSE heartbeat, upload/login rate limiting, MIME magic-byte validation and Render health check.

## Run locally

```sh
npm install
cp .env.example .env
# Set ADMIN_PIN to a private value in .env
npm start
```

Open `http://localhost:10000/`, `/admin`, or `/s/raju-xerox`. For local development only, the default PIN is `1234`; set `ADMIN_PIN` before exposing the service.

## Pricing defaults

The attached product brief did not include a completed formula. This implementation uses B&W ₹3 per page, color ₹10 per page, and duplex ₹1 per sheet (duplex takes precedence over the B&W/color per-page rate); each rate is editable in the shop dashboard and can also be set with `BW_RATE`, `COLOR_RATE`, and `DUPLEX_RATE`.

## Deployment and operational notes

`render.yaml` describes a free Singapore-region Render Web Service. Configure `ADMIN_PIN` as a private generated/secret environment variable. The vault is process memory, not durable storage: a Render restart, cold start or instance replacement wipes all active jobs and resets queue numbering. Free instances may sleep; the next request can take time to wake the service. A single in-memory queue is intended for one running instance, not horizontal scaling.

Node.js zero-fill is best-effort for the retained Buffer; runtime/PDF parsing may allocate internal copies that cannot be securely erased. Run checks with `npm test`.
