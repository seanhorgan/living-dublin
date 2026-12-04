# Living Dublin

**A live, three-dimensional miniature of County Dublin, Ireland, in the browser.** DART and InterCity
trains, aircraft into Dublin Airport, ships in Dublin Bay, Dublin Port tides, Liffey river gauges and
Met Éireann weather move in real time across a 42 x 51 km 3D terrain stretching from Balbriggan,
Skerries and Lambay Island in the north, past Howth and the North Bull, over the city and its quays,
to Dún Laoghaire, Dalkey, Killiney and the Dublin Mountains in the south.

Built from the open-source architecture of [RealMithrandir/living-boston](https://github.com/RealMithrandir/living-boston),
transformed for County Dublin with Irish open data, **Google Gemini** (`@google/genai`), optional
**Google Maps Platform** layers, and **Google Cloud Run + Cloud Storage** deployment. The County Kerry
build of the same code is [living-kerry](https://github.com/seanhorgan/living-kerry) — this repo is a
sibling, not a branch.

Live: **https://dublin.horgan.net**

![Dublin city centre from the Liffey quays: Temple Bar, Trinity, the GPO and the Rotunda in 3D](docs/media/dublin-overview.png)

## What it does

- **A real 3D County Dublin.** 673,493 Overture Maps buildings and 646,468 OpenStreetMap footprints on
  AWS Terrarium elevation (sea level up to the 744 m Dublin Mountains), with woodland and park canopies,
  street lamps, 2,612 bridges, and 1,619 building tiles across 31 named areas — Dublin City Centre,
  Clontarf, Howth, Malahide, Swords, Tallaght, Clondalkin, Lucan, Blanchardstown, Dún Laoghaire,
  Dalkey & Killiney, the mountains and the rest.
- **Live Dublin open feeds (zero keys required).**
  - **Weather & air:** Met Éireann Phoenix Park observations, Met Éireann weather warnings (county and
    Irish Sea), Dublin Airport (`EIDW`) METAR with runway inference (`10L/28R`, `10R/28L`, `16/34`),
    Open-Meteo Dublin forecast and CAMS European AQI, RainViewer precipitation radar.
  - **Tides & rivers:** Dublin Port tide gauge read in both datums (Chart Datum and OD Malin) against
    Marine Institute astronomical predictions, plus Howth and Skerries gauges; OPW 15-minute hydrometric
    gauges on the Liffey, Dodder, Tolka and their tributaries; EPA bathing-water results for Dublin's
    beaches (Portmarnock, Dollymount, Sandymount, Seapoint, Killiney, Sutton, the Fingal strands).
  - **Transport & maritime:** DART, commuter and InterCity trains and stations across the county, live
    ADS-B aircraft (`adsb.fi` / `adsb.lol`) with Dublin Airport approach/departure inference, live AIS
    vessels in Dublin Bay and the Irish Sea, and Marine Institute offshore buoys.
  - **Sport & culture:** Dublin GAA inter-county fixtures and results for football, hurling, ladies
    football and camogie (parsed from dublingaa.ie, pinned to the venue on the map), the county board's
    newsroom, club news from St Vincent's, Lucan Sarsfields and Thomas Davis, Shelbourne Park greyhound
    results, and Shamrock Rovers at Tallaght Stadium.
  - **Civic & science:** planning applications from all four Dublin authorities (Dublin City, Fingal,
    South Dublin, Dún Laoghaire-Rathdown, with applicant details stripped), RTÉ News · Dublin, The
    Liberty and Extra.ie, DIAS seismic network, iNaturalist and eBird, ISS passes, aurora alerts, and
    RIPEstat/IODA internet telemetry.
- **Google Gemini local intelligence (`@google/genai`).**
  - **Ask Dublin (`A` key):** natural-language questions about live conditions (*"Weather and Dublin
    Port tide right now?"*, *"Any DART delays or flights into Dublin Airport?"*), grounded in live
    telemetry from the server store, with optional **Google Search grounding** and one-click
    **"Fly to …"** camera buttons. Runs on Vertex AI ADC (`GOOGLE_GENAI_USE_VERTEXAI=true`) or a
    `GEMINI_API_KEY`, with a clean local-telemetry answer when no model is available.
  - **Town Briefing:** periodically synthesises cross-source observations into the live activity feed.
- **Optional Google Maps Platform layers (`GOOGLE_MAPS_API_KEY`).** Traffic-aware travel times along the
  M50, M1, N4, N7, the Port Tunnel and the M11, plus Air Quality, Weather and Places enrichment.
- **Also:** 48 hours of SQLite playback, 18 curated Dublin views, 31 local areas, search,
  lighting/weather/season previews, ambient mode, and a live data-source health drawer.

## Run it locally

Needs Node 20 or newer (Node 24 is what the deployment tests with), and [uv](https://docs.astral.sh/uv/)
only if you want to re-bake the 3D tiles.

```sh
git clone https://github.com/seanhorgan/living-dublin && cd living-dublin
npm install
sh tools/get-city.sh     # downloads the pre-baked 113 MB County Dublin tiles (or 'npm run bake' to rebuild)
npm run build
npm start                # http://localhost:8787
```

No keys are required to run. `npm run dev` runs the API server with the hot-reloading Vite frontend on
`http://localhost:5173`.

To enable **Gemini** ("Ask Dublin" and the town briefing) or optional **Google Maps Platform** /
**TFI GTFS-Realtime** bus feeds, copy `.env.example` to `.env`:

```sh
cp .env.example .env
# GEMINI_API_KEY=...   (or GOOGLE_GENAI_USE_VERTEXAI=true + GOOGLE_CLOUD_PROJECT=...)
# GOOGLE_MAPS_API_KEY=... and/or TFI_GTFSR_API_KEY=...
```

Note: this project runs Gemini on the **global** endpoint (`GOOGLE_CLOUD_LOCATION=global`) — every
Gemini 3.x model 404s on `europe-west1` for this project, and the global endpoint carries no EU
data-residency guarantee.

## Deploy to Google Cloud Run

The live service is Cloud Run `living-dublin` in project `living-tralee`, region `europe-west1`, with the
baked tiles in `gs://living-dublin-city-living-tralee` mounted read-only at `/app/web/public/city`, and
`dublin.horgan.net` served through a Cloudflare Worker in front of it.

```sh
PROJECT_ID=living-tralee ./deploy/cloudrun.sh         # full rollout: APIs, SA, bucket, tiles, image, service
gcloud builds submit --config cloudbuild.bake.yaml .  # re-bake the tiles only
```

See [docs/DEPLOY.md](docs/DEPLOY.md) for the Cloud Build, Secret Manager and Docker Compose options, and
`projects/living-tralee/cloudflare/dublin/` in the fleet repo for the edge half.

## How it works

```
 Dublin & Irish open feeds ─┐
 Google Maps Platform (opt)├─► adapters ─► store ─► SSE (1 Hz deltas) ─► Three.js WebGL2
                           │               ├─► rules + Gemini intel ─► live feed & /api/ask
                           │               └─► SQLite 48h history
 OSM · Overture · Terrarium · TFI GTFS ──► bake ──► 1,619 building tiles ──► browser / GCS
```

Details: [ARCHITECTURE.md](ARCHITECTURE.md), [DATA_SOURCES.md](DATA_SOURCES.md),
[DATA_LICENSES.md](DATA_LICENSES.md), and [writing an adapter](docs/ADAPTERS.md).

## Controls

Drag to pan, right-drag to rotate and tilt, scroll to zoom. Double-click any vehicle to follow it.
`A` Ask Dublin (Gemini) · `/` search · `L` layers · `P` Dublin views & local areas · `T` time & playback ·
`M` ambient mode · `H` hide UI · `?` about

## Development & verification

- `npm run typecheck`
- `npm test`
- `npm run probe -- '^(dublin-gaa|greyhounds|tide-dublin|weather-now)' 15` (runs adapters live)
- `npm run registry` (regenerates `DATA_SOURCES.md` and `registry/_status.json` from a running server)

Code is [MIT](LICENSE). Data keeps its own licenses (see [DATA_LICENSES.md](DATA_LICENSES.md)). Not
affiliated with or endorsed by Dublin City Council, Fingal, South Dublin or Dún Laoghaire-Rathdown
councils, Iarnród Éireann, Met Éireann, or any data provider. Not for navigation, maritime safety, or
travel decisions.
