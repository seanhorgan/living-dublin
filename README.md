# Living Dublin

**A live, three-dimensional miniature of County Dublin, Ireland, in the browser.** Irish Rail trains, aircraft over Dublin Airport, Atlantic vessels, Fenit tides, OPW river gauges, and Met Éireann weather move in real time across a 54 x 64 km 3D terrain stretching from Banna Strand, Ballyheigue, and Listowel over Dublin Bay and the Slieve Mish Mountains to Killarney, Killorglin, and Dingle.

Built from the open-source architecture of [RealMithrandir/living-boston](https://github.com/RealMithrandir/living-boston), transformed for County Dublin with Irish open data, **Google Gemini** (`@google/genai`), optional **Google Maps Platform** live layers, and **Google Cloud Run + Cloud Storage** deployment.

![Dublin Town Centre, Dublin Ship Canal, Blennerville, and Dublin Bay in 3D](docs/media/dublin-overview.jpg)

| | |
|---|---|
| ![Ask Dublin grounded local intelligence drawer](docs/media/ask-dublin.jpg) | ![Fenit Harbour, Pier tide gauge, Little Samphire Lighthouse, and Dublin Bay](docs/media/fenit-harbour.jpg) |

## What it does

- **A real 3D County Dublin.** Over 131,000 Overture Maps buildings and 96,000 OpenStreetMap footprints on AWS Terrarium elevation (from Dublin Bay sea level up to 922 m peaks in Slieve Mish, Mount Brandon, and Killarney), with 618,000 woodland and park trees, 14,000 street lamps, 670 bridges, and local landmarks including Blennerville Windmill, St. John's Church spire, and Little Samphire Lighthouse at Fenit.
- **Live Dublin open feeds (zero keys required).**
  - **Weather & Atlantic:** Met Éireann Valentia Observatory, Met Éireann weather warnings, Dublin Airport (`EIKY`) METAR, Open-Meteo Dublin hourly forecast & CAMS European AQI, RainViewer precipitation radar, Marine Institute Atlantic weather buoys (`M3`/`M6`), and Dublin Bay wave state.
  - **Tides & Dublin rivers:** Live 15-minute OPW Fenit Pier tide gauge combined with Marine Institute Fenit astronomical predictions, Dingle Harbour & Kilrush gauges, 24 live OPW hydrometric river stations (River Lee at Blennerville, Ballyard, Ballymullen, Manor West, River Feale at Listowel, River Laune, Flesk), and EPA Ireland Dublin Blue Flag beaches.
  - **Transport & maritime:** Live Irish Rail trains on the Dublin-Farranfore-Killarney-Mallow corridor + live Casement Station (`TRLEE`) departures, live ADS-B aircraft (`adsb.fi` / `adsb.lol`) with Dublin Airport runway `08/26` inference, live AIS vessels (`Open Waters AIS`) in Dublin Bay, Dingle Harbour, and the Shannon Estuary, plus the Tarbert-Killimer Shannon Ferry schedule.
  - **Civic, culture & science:** Department of Housing Dublin County Council planning applications, Dublin County Council notices, Dublin Today, Radio Dublin, Siamsa Tíre, Dublin GAA, Dublin FC, DIAS Irish National Seismic Network, iNaturalist Dublin wildlife sightings, ISS passes, Dublin aurora alerts (`Kp >= 5.5`), and RIPEstat/IODA Irish internet telemetry.
- **Google Gemini local intelligence (`@google/genai`).**
  - **Ask Dublin (`A` key):** Ask natural-language questions about live Dublin & Dublin conditions (*"Weather and Fenit tide right now?"*, *"Good conditions to walk Banna Strand?"*), grounded directly in live telemetry from the server store with optional **Google Search grounding** and one-click **"Fly to ..."** camera buttons. Works via `GEMINI_API_KEY` or Vertex AI ADC (`GOOGLE_GENAI_USE_VERTEXAI=true`), with a clean local telemetry fallback when no credentials are set.
  - **Town Briefing Synthesizer:** Periodically synthesizes cross-source Dublin observations into the live activity feed.
- **Optional Google Maps Platform layers (`GOOGLE_MAPS_API_KEY`).** Adds live Dublin arterial road corridor travel times (N22, N21, N69, N86, R558, Dublin Bypass via Routes API), Air Quality API, Weather API, and Dublin/Dublin Places API (New) enrichment.
- **Also:** 48 hours of SQLite playback, 16 curated Dublin views, 19 local area boundaries, search, lighting/weather/season previews, ambient mode, and a live data-source health drawer.

## Run it locally

Needs Node 20 or newer (and [uv](https://docs.astral.sh/uv/) if baking the 3D tiles from scratch).

```sh
git clone https://github.com/seanhorgan/living-dublin && cd living-dublin
npm install
sh tools/get-city.sh     # downloads pre-baked 53 MB 3D Dublin & Dublin tiles (or run 'npm run bake' to rebuild)
npm run build
npm start                # http://localhost:8787
```

No keys are required to run. `npm run dev` runs the API server with hot-reload Vite frontend on `http://localhost:5173`.

To enable **Google Gemini** ("Ask Dublin" and periodic town briefings) or optional **Google Maps Platform** / **TFI GTFS-Realtime** bus feeds, copy `.env.example` to `.env`:

```sh
cp .env.example .env
# Set GEMINI_API_KEY=... (or GOOGLE_GENAI_USE_VERTEXAI=true + GOOGLE_CLOUD_PROJECT=...)
# Optionally set GOOGLE_MAPS_API_KEY=... and/or TFI_GTFSR_API_KEY=...
```

## Deploy to Google Cloud Run

Living Dublin includes a ready-to-run Cloud Run + Cloud Storage deployment pipeline targeting `europe-west1` (closest EU region to Ireland) with Vertex AI ADC and GCS-mounted 3D tiles:

```sh
PROJECT_ID=your-gcp-project ./deploy/cloudrun.sh
```

See [docs/DEPLOY.md](docs/DEPLOY.md) for Cloud Run, Cloud Build (`cloudbuild.yaml`), Secret Manager, and Docker Compose options.

## How it works

```
 Dublin & Irish open feeds ─┐
 Google Maps Platform (opt)├─► adapters ─► store ─► SSE (1 Hz deltas) ─► Three.js WebGL2
                           │               ├─► rules + Gemini intel ─► live feed & /api/ask
                           │               └─► SQLite 48h history
 OSM · Overture · Terrarium · TFI GTFS ──► bake ──► 67 MB tiles ──► browser / GCS
```

Details: [ARCHITECTURE.md](ARCHITECTURE.md), [DATA_SOURCES.md](DATA_SOURCES.md), [DATA_LICENSES.md](DATA_LICENSES.md), and [writing an adapter](docs/ADAPTERS.md).

## Controls

Drag to pan, right-drag to rotate and tilt, scroll to zoom. Double-click any vehicle to follow it.
`A` Ask Dublin (Gemini) · `/` search · `L` layers · `P` Dublin views & local areas · `T` time & playback · `M` ambient mode · `H` hide UI · `?` about

## Development & verification

- `npm run typecheck`
- `npm test`
- `npm run probe -- '^(irishrail|tide-fenit|opw-water|weather-now)' 15` (runs adapters live against real endpoints)
- `npm run registry` (regenerates `DATA_SOURCES.md` and `registry/_status.json` from a running server)

Code is [MIT](LICENSE). Data keeps its own licenses (see [DATA_LICENSES.md](DATA_LICENSES.md)). Not affiliated with or endorsed by Dublin County Council, Iarnród Éireann, Met Éireann, or any data provider. Not for navigation, maritime safety, or travel decisions.
