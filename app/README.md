# Couchbase Data Viewer — Frontend

A Next.js (App Router) dashboard for connecting to Couchbase, filtering indexed
data, building a cache, and browsing paged records. It talks to the Spring
backend in this repository through Next.js **route handlers** that proxy to the
API, so the browser never calls the backend directly.

## Stack

- Next.js 15 (App Router) + React 19
- TypeScript
- Tailwind CSS

## Architecture

```
Browser ──▶ Next.js route handlers (/app/src/app/api/**) ──▶ Spring backend (:8090)
```

The proxy base URL is configured with the `BACKEND_URL` environment variable
(defaults to `http://localhost:8090`).

### Proxied endpoints

| Frontend route                | Backend endpoint           | Purpose                          |
| ----------------------------- | -------------------------- | -------------------------------- |
| `POST /api/connect`           | `POST /api/connect`        | Connect to Couchbase             |
| `GET  /api/connection/status` | `GET  /api/connection/status` | Connection status indicator   |
| `GET  /api/indexes/data`      | `GET  /api/indexes/data`   | Indexed fields for filters       |
| `POST /api/cache/build`       | `POST /api/cache/build`    | Build cache from filters         |
| `GET  /api/cache/stats`       | `GET  /api/cache/stats`    | Cache document count             |
| `GET  /api/get/page`          | `GET  /api/get/page`       | Fetch a sorted page from cache   |

## Features

- **Connection bar** with all Couchbase connection fields and a live status
  indicator (polls the status endpoint every 5s).
- **Filter panel** built dynamically from the data collection's indexed fields.
- **Performance pane** showing timings returned by each backend call.
- **Search** builds the cache from the active filters, then loads page 1.
- **Data table** with a sticky header, click-to-sort columns (asc/desc),
  compact rows, page navigation, and a configurable page size (default 25).
- Loading indicators and graceful, user-friendly error messages throughout.

## Getting started

```bash
cd app
npm install
# Optional: point at a non-default backend
# echo "BACKEND_URL=http://localhost:8090" > .env.local
npm run dev
```

Open http://localhost:3000. Make sure the Spring backend is running on
`http://localhost:8090` (or set `BACKEND_URL`).

> Note: the cache build requires at least one filter value, so enter a value in
> at least one filter field before pressing **Search**.

## Production build

```bash
npm run build
npm start
```
