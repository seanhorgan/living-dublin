# Architecture

```
 Dublin & Irish open feeds ─┐
 Google Maps Platform (opt)├─► adapters ─► store ─► SSE (1 Hz deltas) ─► browser
                           │               ├─► rules + Gemini intel ─► observations & /api/ask
                           │               └─► SQLite: frames, events, env, health
 OSM · Overture · Terrarium · TFI GTFS ─► bake ─► ~67 MB compressed tiles ─► browser / GCS
```

## Choices

| Question | Choice | Why |
|---|---|---|
| Renderer | Three.js, WebGL 2, custom shaders | One unified atmospheric lighting model over Dublin terrain, buildings, water, trees, and live vehicles. |
| Geography | Baked binary tiles (`web/public/city`) | Combines Overture Maps buildings, OSM footprints/roads/landuse, AWS Terrarium z13 DEM, and TFI GTFS transit shapes offline into compact gzipped tiles (~67 MB total) decoded in a Web Worker. |
| Transport | Server-Sent Events (`/api/stream`) | One-way compressed deltas at 1 Hz; works cleanly over Cloud Run with `--session-affinity`. |
| Server | Node HTTP, `better-sqlite3`, `ws`, `@google/genai` | Minimal runtime footprint; each data source is an isolated adapter auto-discovered from `server/src/adapters/`. |
| AI Intelligence | Google Gemini (`@google/genai`) | Powers periodic cross-source briefings (`GeminiIntel`) and interactive `/api/ask` Q&A grounded in live `Store` state + optional Google Search grounding, supporting both `GEMINI_API_KEY` and Vertex AI ADC. |
| UI | Zero-framework DOM (`web/src/ui/dom.ts`) | All text goes through `textContent`, keeping feed and LLM strings safe from HTML injection. |

## Local coordinate frame

Metres east and south of Dublin Town Centre (`52.2713 N, 9.7016 W`), `y` up (`shared/geo.ts` mirrors `tools/bake/geo.py`).
Region bounds: `52.03 N .. 52.52 N`, `-10.30 W .. -9.35 W` (~54 x 64 km covering Dublin, Fenit, Banna, Ballyheigue, Listowel, Castleisland, Dublin Airport, Killorglin, Killarney, Slieve Mish Mountains, Castlegregory, and Dingle).

## Bake pipeline (`tools/bake`, Python)

1. `fetch_overture.py`: clips Overture Maps buildings and ocean/bay water polygons directly via DuckDB spatial/httpfs to the Dublin bounding box.
2. `osm_extract.py`: streams the Geofabrik Ireland & Northern Ireland OSM PBF with `pyosmium`, extracting roads, rail, land use, rivers/lakes, piers, trees, street lamps, named places, POIs, runways, and OSM building heights/levels.
3. `fill_dtm.py`: fetches AWS Terrarium z13 elevation tiles across Dublin (-100 m bathymetry floor to 922 m mountain summits) and resamples to a 10 m terrain grid.
4. `bake.py`: builds 1 km near tiles (`g`, `b`, `m`, `t`) and 4 km far tiles (`f`, `l`) across Dublin with architectural styling for Irish slate/terracotta roofs, stone churches, Blennerville Windmill, and Fenit Lighthouse, plus woodland canopy scatter for Dublin Town Park, Ballyseedy Woods, and Killarney National Park.
5. `shore.py`: computes the shoreline distance raster for Dublin Bay, Brandon Bay, Dingle Bay, Castlemaine Harbour, Shannon Estuary, and Lough Leane.
6. `shapes.py`: extracts Dublin rail and bus corridor geometries from Transport for Ireland (TFI) static GTFS zips (Irish Rail, Bus Éireann, Local Link).
7. `codec.py`: delta/zigzag/byte-plane encodes and gzips all tiles for fast Web Worker decoding.

## Server (`server/src`)

- **Adapters** (`adapters/<domain>/*.ts`): `{ id, intervalMs, poll | stream }`, auto-loaded by `core/load.ts`. Optional Google Maps Platform adapters (`routes`, `air-quality`, `weather`, `places`) obey strict no-SQLite-caching and minimal `X-Goog-FieldMask` compliance rules.
- **Store & Streams**: normalized entity, event, env, and observation maps with spatial grid index and shared per-tick deflated SSE broadcast.
- **Deterministic Rules** (`intel/rules.ts`): run every 20 s to correlate Met Éireann warnings, Fenit Pier tide turns/surges, OPW Dublin river rises, Dublin Airport runway `08/26` activity, Dublin Bay vessels, Irish Rail delays, planning, and Dublin aurora (`Kp >= 5.5`).
- **Gemini Intelligence** (`intel/gemini.ts`): builds a compact factual telemetry snapshot from `Store` for both periodic briefings and `POST /api/ask`, never fabricating readings when feeds are quiet.
- **History**: SQLite rolling frames (15 s intervals), events, env snapshots, and observations.

## What is not observed

Ambient road cars (labeled simulated), lit residential windows, procedural street lamps where OSM lacks `highway=street_lamp`, representative woodland scatter, and untagged residential roof pitches.
