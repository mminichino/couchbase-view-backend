# Couchbase Data Viewer

A two-tier web application for connecting to a Couchbase cluster, filtering documents
by indexed fields, and browsing the matching records in a fast, sortable, virtualized
table.

The application is split into:

- **Backend** (`/src`) — a Spring Boot WebFlux service that talks to Couchbase.
- **Frontend** (`/app`) — a Next.js (React) single-page UI.

## Architecture at a glance

```
Browser (Next.js UI)                Next.js route handlers           Spring WebFlux backend          Couchbase
─────────────────────               ──────────────────────          ──────────────────────          ─────────
TanStack Table + Virtual   ──▶  /api/*  (JSON proxy)         ──▶  /api/connect, /api/indexes,   ──▶  Cluster /
IndexedDB (document store)  ──▶  /api/stream/documents        ──▶  /api/stream/documents (NDJSON)      Collection
                                  (streaming pass-through)          ID query + async KV gets
```

The defining design decision: **there is no server-side cache collection.** Instead of
copying matching documents into a Couchbase "cache" collection and paging over it, the
backend **streams** matching documents directly to the browser, which persists them into
**IndexedDB** and renders them with a virtualized table. All sorting, filtering, and
paging happens client-side against IndexedDB.

## How a search works

1. The user connects to a cluster and a **data collection**. The backend lists the
   collection's indexed fields, which become the filter inputs in the UI.
2. The user enters one or more filter values and clicks **Search**.
3. The frontend `POST`s the filters to `/api/stream/documents`. The backend:
   - runs a single N1QL query to resolve **all matching document IDs**;
   - fans out **asynchronous KV `get` operations** (bounded concurrency) and emits each
     document as soon as it is retrieved.
4. The response is **NDJSON** (newline-delimited JSON): one `meta` message (total count +
   indexed fields), many `doc` messages, then one `end` message (timings + streamed count).
5. The browser reads the stream incrementally, **writes documents to IndexedDB in batches**,
   and renders rows as they arrive so the visible area appears quickly.
6. After the stream completes, the default sort is applied and the table virtual-scrolls
   the full result set. Subsequent **sort / page** changes only re-query IndexedDB — no
   new backend round-trip.

## Backend (`/src`)

A reactive Spring Boot service. Key pieces:

### Key features

- **Connection management** — connect to Couchbase with optional TLS and a custom trust
  certificate; connection state is held server-side and polled by the UI.
- **Indexed-field discovery** — reads `system:indexes` to derive the filterable fields of
  the data collection.
- **Streaming document fetch** — the core of the redesign. Resolves matching IDs with one
  query, then streams documents to the client as NDJSON via asynchronous KV reads.
- **Metrics** — Micrometer timers/counters for Couchbase operations and HTTP requests,
  exposed via Spring Boot Actuator (`/actuator/prometheus`). Per-request timings are also
  returned inline in stream responses.
- **Legacy cache endpoints retained** — the original cache build/stats and page endpoints
  remain available for backward compatibility, though the UI no longer uses them.

### Key API endpoints

| Method & path                  | Purpose                                                        |
| ------------------------------ | ------------------------------------------------------------- |
| `POST /api/connect`            | Connect to a cluster and data collection.                     |
| `GET  /api/connection/status`  | Current connection status (polled by the UI).                 |
| `GET  /api/indexes/data`       | Indexed fields on the data collection (drives the filters).   |
| `POST /api/stream/documents`   | **Stream matching documents as NDJSON** (primary data path).  |
| `POST /api/cache/build`        | Legacy: build a server-side cache collection (unused by UI).  |
| `GET  /api/cache/stats`        | Legacy: cache document count.                                 |
| `GET  /api/get/page`           | Legacy: paged read from the cache collection.                 |

### Streaming internals

- `DocumentStreamService` resolves IDs (`SQLQueryService.selectDocumentIds`) and fans out
  KV gets with `Flux.flatMap(..., concurrency, prefetch)`, emitting `DocumentStreamMessage`
  records.
- `StreamController` exposes the endpoint, producing `application/x-ndjson`.
- Throughput is tunable via `viewer.cache-build.{concurrency,kvConnections,queryPrefetch}`
  in `application.yml` (these tunables are shared with the streaming pipeline).

### Key libraries / frameworks (backend)

- **Spring Boot 3.5 (WebFlux)** — reactive, non-blocking HTTP and streaming.
- **Project Reactor** (`Flux`/`Mono`) — the streaming/concurrency model.
- **Couchbase Java SDK** (reactive client) — KV and N1QL access.
- **Micrometer + Prometheus** — metrics, fronted by **Spring Boot Actuator**.
- **Bean Validation (Jakarta)** — request validation.
- **Java 17**, built with **Gradle**.

## Frontend (`/app`)

A Next.js App Router project. The Next.js server hosts both the UI and thin route handlers
that proxy to the backend (the `/api/stream/documents` route streams the response straight
through rather than buffering it).

### Key features

- **Connection bar** — enter cluster/credentials and a single **data collection** (the old
  cache-collection inputs were removed). Status badge polls the backend.
- **Session persistence** — connection settings are saved to `localStorage` and the app
  **auto-reconnects** on reload/restart; a "Forget session" button clears them. *(Note: the
  password is stored locally to enable auto-reconnect — acceptable for an internal tool, not
  for shared deployments.)*
- **Filter panel** — one input per indexed field; Search streams the matching documents.
- **Virtualized data table** — only ~the visible rows are in the DOM; documents are loaded
  lazily from IndexedDB for the current window. Click a header to sort.
- **Paging with "All"** — rows-per-page of 10 / 25 / 50 / 100, plus **"All"** (the default),
  which virtual-scrolls the entire result set. Sort/page operations re-query IndexedDB only.
- **Performance pane** — live metrics for the redesigned pipeline: backend `queryIds` and
  `fetchDocuments`, plus client-side `timeToFirstRow`, `writeIndexedDB`, `sortIndexedDB`,
  per-page `queryIndexedDB`, total document count, and streaming throughput (docs/s).

### Data flow & storage

- `lib/db.ts` — `DocumentStore`, an IndexedDB wrapper: batched writes, fetch-by-ids, and a
  cursor-based ordered-id scan for arbitrary-field sorting.
- `lib/api.ts` — `streamDocuments()` reads the NDJSON stream and dispatches
  `onMeta` / `onBatch` / `onEnd` callbacks; legacy JSON helpers remain.
- `components/DataTable.tsx` — builds the column/header/sort model with TanStack Table and
  virtualizes the body rows with TanStack Virtual, loading visible documents from IndexedDB.

### Key libraries / frameworks (frontend)

- **Next.js 15 / React 19** — UI and server route handlers.
- **TanStack Table** — column model, headers, and sorting state.
- **TanStack Virtual** — row virtualization (renders only visible rows).
- **idb** — ergonomic IndexedDB access (the browser-side document store).
- **Tailwind CSS** — styling.
- **TypeScript**.

## Running locally

### Backend

```bash
./gradlew bootRun
# serves on http://localhost:8090
```

### Frontend

```bash
cd app
npm install
npm run dev
# serves on http://localhost:3000
```

The frontend proxies API calls to the backend via the `BACKEND_URL` environment variable
(defaults to `http://localhost:8090`). See `app/.env.example`.

### Docker Compose

```bash
docker compose up
```

Brings up the backend and frontend together (the frontend's `BACKEND_URL` is wired to the
backend service automatically).

## Configuration

Backend tunables live in `src/main/resources/application.yml`:

- `server.port` — backend HTTP port (default `8090`).
- `viewer.cache-build.concurrency` — in-flight KV gets while streaming.
- `viewer.cache-build.kvConnections` — KV sockets per node (IO parallelism).
- `viewer.cache-build.queryPrefetch` — query rows buffered ahead of the fetch stage.
- `management.endpoints.web.exposure.include` — exposed Actuator endpoints (health,
  prometheus, metrics).

## Testing

```bash
./gradlew test     # backend unit tests
cd app && npm run build   # frontend type-check + production build
```
