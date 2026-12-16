# PrintDrop Queue

PrintDrop Queue lets independent print shops register with their own shop link, customer QR, PIN-protected counter, live queue, and print rates. The single Node/Express service hosts the storefront, API, dashboard, and SSE feeds.

## Features

- Shop registration with a shop-selected 6–12 digit PIN stored as a unique-salt scrypt hash; each shop has a unique URL and a downloadable/printable customer QR poster.
- Independent shop dashboards, queues, rates, signed shop-specific sessions, and job ownership checks.
- Shopkeepers stay signed in across browser/app closes and service restarts for up to 30 days using an HttpOnly signed cookie; explicit sign-out clears it. Dashboard polling does not consume upload/login rate-limit quota.
- Customer upload for PDF/JPG/PNG (up to 5 MB), mobile-friendly live queue status, and cancellation.
- PDF page counting, copy count, shop-specific B&W/color/duplex pricing, and one-time authenticated print stream.
- File buffers are RAM-only, capped at 150 MB across the service, zero-filled on completion/cancellation/TTL expiry, and removed after 10 minutes. A process restart also wipes active jobs.
- SJF queue ranking with aging, SSE updates, upload/login rate limiting, MIME magic-byte validation, and health check.

## Run locally

```sh
npm install
cp .env.example .env
# For local-only testing, leave DATABASE_URL unset: shop registration is intentionally disabled.
npm start
```

Open `http://localhost:10000/` to register a shop after setting `DATABASE_URL`, or open `/admin` and enter a shop ID plus its PIN. Customer pages use `/s/<shop-id>` and dashboards use `/admin/<shop-id>`.

## Database setup and retention warning

Set the canonical Render service's `DATABASE_URL` to the existing temporary free Postgres connection URL. Do not paste that secret into chat. The app creates only the isolated `printdrop` schema and `printdrop.shops` table; it does not modify or drop the old Dependency Ghost tables. If the database connection is missing or unavailable, shop registration cannot succeed. The 30-day session signature uses `SESSION_SECRET` when configured, otherwise the stable Render `ADMIN_PIN` secret; changing that signing key requires shopkeepers to sign in again. Set `DATABASE_SSL=false` only when connecting to a local database that does not support TLS.

The selected free Render Postgres database is in **Oregon**, while the app runs in **Singapore**, so shop account reads/writes cross regions and may be slower. It is temporary and scheduled to expire on **January 12, 2027**; back up or migrate shop records before then. PDFs and other uploaded print files are never persisted to Postgres: they remain only in service RAM and are wiped when done or after 10 minutes. The vault is per-process, so restarts erase jobs and reset queue numbers; run one service instance only.

## Pricing

Defaults are B&W ₹3 per page, color ₹10 per page, and duplex ₹1 per sheet; duplex pricing takes precedence over the per-page rate. Each shop can change its own rates in the dashboard.

## Checks

```sh
npm test
```
