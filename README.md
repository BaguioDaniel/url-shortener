# Snip: URL Shortener

A micro web app for creating short links with optional custom slugs, expiration dates, UTM
campaign parameters and click analytics. It's built on the RFF take-home boilerplate (Express +
Knex + PostgreSQL + React/Vite/Tailwind, orchestrated with Docker Compose).

## Quick start

```bash
docker compose up --build
```

| Service      | URL                                        |
| ------------ | ------------------------------------------ |
| Frontend     | http://localhost:3000                      |
| API          | http://localhost:8000                      |
| Short links  | `http://localhost:8000/<slug>`             |
| Health/cache | http://localhost:8000/api/health           |
| pgAdmin      | http://localhost:5050 (admin@example.com / pass) |

Migrations run automatically through the `db-migration` service before the API starts. All
configuration lives in the root [`.env`](.env). It's committed on purpose, because the app must
run straight from the repo and the file contains only local development values.

## Features

- **Shorten any valid http(s) URL.** You get a random 8-character slug (`[a-z0-9]`, generated with
  `crypto.randomInt`) or your own custom slug.
- **Optional expiration** with quick presets (1h / 1d / 7d / 30d). Expired links return
  **410 Gone**, and unknown links return **404**.
- **Optional UTM parameters.** They're merged into the destination URL (existing query and `#fragment`
  are kept), with a live preview in the form.
- **Copy-to-clipboard**, with a fallback for non-secure contexts.
- **QR code for every link**, generated in the browser (`qrcode.react`), with a PNG download. The code
  points at `/<slug>?src=qr`, so the analytics page can show QR scans separately from link clicks.
- **Link management.** A recent-links list shows status badges (Active / Expires soon / Expired),
  click counts and a delete button. It shows 10 links at first; **Load more** adds 10 at a time, up to 50, and **Show less**
  collapses it back to 10.
- **Analytics page** (`/links/:slug`): total clicks, link clicks vs QR scans, last click, clicks per
  day (last 30 days), top referrers and recent clicks.
- **Validation on both sides.** The client gives instant feedback. The server is authoritative,
  returns per-field errors, and the UI maps them back onto the matching inputs.
- **Edge cases handled:** duplicate custom slug (409), reserved slugs (`api`, `health`…),
  `javascript:`/`data:` URLs, links that point back at the shortener (redirect loops), past
  expiry dates, malformed JSON (400) and oversized bodies (413).

## Performance design

The redirect path (`GET /:slug`) is the hot path, and it's built to avoid touching the database:

1. **In-process LRU + TTL cache** ([lru-cache.ts](server/src/cache/lru-cache.ts)). This is the
   default approach from the brief. Lookups check the cache before the DB. Map insertion order
   gives O(1) LRU eviction, so frequently used slugs stay cached and cold ones are evicted. Cached
   entries store `expiresAt`, so a link flips to 410 at exactly the right moment, even while cached.
2. **Negative caching.** An unknown slug is cached as "missing" for 30 seconds, so typos, scanners
   and enumeration attempts can't hammer Postgres.
3. **Write-through on create.** New links are cached immediately, since they're usually clicked
   right away. Creating or deleting a link also invalidates any stale entry.
4. **Write-behind click tracking** ([click-tracker.ts](server/src/services/click-tracker.ts)).
   This is my own addition. A redirect only pushes the click onto an in-memory buffer. Every 2
   seconds (or every 500 clicks) the buffer is flushed in **one transaction**: a multi-row
   `INSERT` into `url_clicks`, plus one `UPDATE … SET "clickCount" = "clickCount" + n` per link.
   On `SIGTERM` the buffer is flushed before exit.
5. **302, not 301.** Browsers cache 301s permanently, which would bypass expiry and analytics.

**Result:** with a warm cache, a redirect costs **zero DB round-trips**. Cache stats (size, hits,
misses, hit rate) and the number of pending clicks are exposed at `GET /api/health`.

**Trade-offs:** the cache is per-process, so running several API instances would need Redis (or a
pub/sub invalidation channel). Click analytics lag by up to one flush interval, and a hard crash
can lose up to ~2 seconds of buffered clicks.

## API

All JSON responses use `{ "data": ... }` on success and
`{ "error": { "code", "message", "details?" } }` on failure.

| Method | Path               | Description |
| ------ | ------------------ | ----------- |
| POST   | `/api/urls`        | Create a short link. Body: `url` (required), `customSlug`, `expiresAt` (ISO 8601), `utmSource`, `utmMedium`, `utmCampaign`, `utmTerm`, `utmContent`. Returns **201**, or 400 `VALIDATION_ERROR` / 409 `SLUG_TAKEN` / 413 `PAYLOAD_TOO_LARGE`. |
| GET    | `/api/urls`        | Newest links first (`?limit=1..100`, default 50). Returns `nextCursor`; pass it back as `?before=` for the next page (keyset pagination). Invalid cursor → 400. |
| GET    | `/api/urls/:slug`  | Link details plus analytics (`stats.dailyClicks`, `topReferrers`, `recentClicks`, `bySource`). 404 if unknown. |
| DELETE | `/api/urls/:slug`  | Delete a link and its clicks (cascade). Returns **204**, or 404. |
| GET    | `/api/health`      | DB status, cache statistics and pending click count. |
| GET    | `/:slug`           | **302** redirect to the destination; **404** unknown; **410** expired. `?src=qr` records the click as a QR scan. |

Example:

```bash
curl -X POST http://localhost:8000/api/urls -H "Content-Type: application/json" \
  -d '{"url":"https://example.org/p","customSlug":"summer-sale","utmSource":"newsletter"}'
```

## Database schema

```
short_urls                                   url_clicks
───────────────────────────────              ──────────────────────────────
id              uuid PK                ┌──<  id           bigserial PK
slug            varchar(32) UNIQUE     │    shortUrlId   uuid FK → short_urls.id (ON DELETE CASCADE)
originalUrl     text                   │    clickedAt    timestamptz
destinationUrl  text (UTM applied)     │    referrer     text
utmSource … utmContent  varchar        │    userAgent    text
expiresAt       timestamptz NULL       │    source       varchar(16) 'link' | 'qr'
clickCount      bigint (denormalised)  │    INDEX (shortUrlId, clickedAt)
lastAccessedAt  timestamptz NULL       │
createdAt / updatedAt (trigger)  ──────┘   1 short_url → N clicks
INDEX (createdAt)
```

Migrations: [20261209090000_create-short-urls.js](server/src/db/migrations/20261209090000_create-short-urls.js)
and [20261209100000_add-click-source.js](server/src/db/migrations/20261209100000_add-click-source.js) (adds `url_clicks.source`).
The boilerplate's example migrations are left untouched, so existing migration history stays valid.

## Project structure

```
server/src/
  rest-api.ts            # entry: start server, graceful shutdown
  app.ts                 # builds Express app + wires dependencies
  config.ts              # typed env config
  routes/                # HTTP layer (urls API, public redirect)
  services/              # UrlService (links + redirect cache), ClickTracker (write-behind), click-stats (analytics queries)
  cache/lru-cache.ts     # LRU + TTL cache
  lib/                   # pure helpers: validation, slug, UTM, click source, cursor, HttpError (+ unit tests)
  middleware/            # async handler, error handler (+ unit tests)
client/src/
  pages/                 # HomePage, LinkDetailsPage
  components/            # ShortenForm, ShortLinkResult, QrCode, LinkList, CopyButton, StatusBadge, Layout
  hooks/                 # useLinkList (paged "Recent links" state)
  lib/                   # api client, URL helpers
```

## Environment variables (root `.env`)

| Variable | Default | Purpose |
| -------- | ------- | ------- |
| `DB_CONNECTION_URI` | `postgres://rff:rff@localhost:5432/rff?sslmode=disable` | Used for local runs; compose overrides the host to `db` |
| `PORT` | `8000` | API port |
| `SHORT_URL_BASE` | `http://localhost:8000` | Public origin of short links (e.g. `https://short.link` in production) |
| `DEFAULT_SLUG_LENGTH` | `8` | Length of generated slugs |
| `CACHE_MAX_ENTRIES` | `10000` | LRU capacity |
| `CACHE_TTL_SECONDS` | `300` | TTL of cached links |
| `CACHE_NEGATIVE_TTL_SECONDS` | `30` | TTL for cached "missing"/expired results |
| `CLICK_FLUSH_INTERVAL_MS` | `2000` | Click buffer flush interval |
| `VITE_API_URL` | `http://localhost:8000` | API base URL used by the frontend |

## Testing

```bash
cd server && npm install && npm test       # 27 unit tests (validation, slug, UTM, LRU cache, click source, cursor, error handler)
cd server && npm run typecheck
cd client && npm install && npm run lint && npm run build
```

End-to-end API checks were run against the running Docker stack.

## Known limitations / next steps

- No authentication, so all links are global. Next step: user accounts with per-user links.
- The cache is per-process. Move it to Redis to scale out horizontally.
- No rate limiting on link creation (would add `express-rate-limit` or a gateway rule).
- Analytics are basic (no geo/device parsing). Click rows could be rolled up into daily
  aggregates for very high-traffic links.
- No integration tests against a real DB in CI. The API was verified manually with curl.
- Link editing would be a natural addition.
- QR codes encode `SHORT_URL_BASE`. With the default `http://localhost:8000`, a phone cannot open
  them; set it to the machine's network address (and allow port 8000 through the firewall) to scan.
