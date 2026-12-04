# Writing a data source adapter

1. Add a record to a file in `registry/` (type `SourceRecord` in `shared/model.ts`).
2. Add `server/src/adapters/<domain>/<name>.ts` that default-exports `defineAdapter({ id, intervalMs, poll })` (or an array of adapters). It is discovered automatically with no core changes. Files starting with `_` are helpers.
3. Run `npm run probe -- '^your-id$'` to test it once against the real endpoint and inspect the output. Run `npm run typecheck` to confirm types stay clean.

See `server/src/adapters/transit/irishrail.ts` and `server/src/adapters/env/water.ts` for complete examples, and `server/src/core/adapter.ts` for the contract and shared helpers (`csv`, `ical`, `xmlAll`, `plain`, `redact`, `ts`, `localTime`, `localDate`, `distM`, `bearing`).

## Rules

- **Never fabricate.** No invented endpoints, positions, times, or sample data. If a feed is down, throw.
- `t` is the provider's timestamp, not the fetch time (unless the provider gives none).
- Set `basis` truthfully: `observed`, `estimated`, `scheduled`, `historical`, or `simulated`.
- IDs are stable across polls: `${sourceId}:${nativeId}`.
- Be a polite client: poll no faster than the data changes or rate limits allow. Fetchers support conditional `ETag` / `If-Modified-Since` requests.
- Use documented public endpoints within their terms. No scraping behind logins or bypassing access controls.
- Secrets come only from `ctx.secret()`; declare them in `requires` or `optional`. Without `requires`, the adapter stays dormant.
- **Google Maps Platform compliance:** never cache raw GMP API responses in SQLite (`ctx.cacheSet`), always request minimal `X-Goog-FieldMask` fields, and halt cleanly on HTTP `400`, `403`, or `429`.
- Privacy: strip personal data (applicant names, phone numbers, vehicle registrations) using `redact()` or field omission.
- Clip to Dublin & Mid/North Dublin (`inBounds`) unless publishing regional sea/sky context.
- Prefer metric units (`°C`, `km/h`, `m`) for weather, roads, and rivers; keep `ft`/`kt` for aviation and `kt` for maritime vessels.

## Props the renderer understands

| kind | props |
|---|---|
| any | `color` (hex), `status`, `url`, `image` (https still image URL), `layer` (override layer grouping) |
| transit | `route`, `to`, `stop`, `occupancy`, `cars`, `dir`, `train`, `detail` |
| aircraft | `callsign`, `type` (ICAO type code), `typeName`, `category` (ADS-B A1..C3), `onGround`, `vr` (m/s), `squawk`, `from`, `to` |
| vessel | `class`: cargo, container, tanker, tug, passenger, cruise, ferry, fishing, sailing, pleasure, pilot, research, other; `length`, `beam`, `dest`, `status` |
| gauge/buoy/sensor | `readings: [{ name, value, unit }]` |
| venue | `venue` key; events refer to it via `props.venue` |
| roadsegment | `path: [[lat,lon],...]`, `ratio` (current / free-flow), `kmh` |
| event with extent | `path` or `polygon: [[lat,lon],...]` |
