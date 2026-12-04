# Data sources

Generated 2026-12-04 04:24 UTC by `npm run registry` from `registry/*.json` and a running server. Do not edit by hand; edit the registry.

**67 sources investigated.** 45 integrated with no credentials, 17 integrated but waiting for a key, 5 baked into the city, 0 verified but not integrated, 0 restricted by terms or access, 0 unavailable, 0 rejected. At generation time 44 adapters were healthy and 1 were failing.

Classes: *live*, *near-real-time*, *scheduled*, *historical*, *static*, *simulated*. "Age" is how old the newest observation was when we last heard from the source. Full fields (endpoints, limits, licenses, caveats) are in the registry files and in the app under data sources.

## Waiting for a key

| Source | What it adds | To activate |
|---|---|---|
| Ticketmaster Ireland (Kerry venues) | Concerts and arena shows at Gleneagle INEC Killarney and across Kerry | Set TICKETMASTER_API_KEY in .env |
| Google Maps Platform Places API (New) | Live open/closed status for cultural, civic & park landmarks around Tralee | Enable Places API (New) in Google Cloud Console and set GOOGLE_MAPS_API_KEY in .env |
| OpenAQ Ireland air monitors | Reference air quality monitors near Tralee | Get a free key at explore.openaq.org and set OPENAQ_API_KEY in .env |
| Google Maps Platform Air Quality API | Local EAQI/UAQI, pollutant concentrations and health recommendations for Tralee | Enable Air Quality API in Google Cloud Console and set GOOGLE_MAPS_API_KEY in .env |
| Google Maps Platform Weather API | Hyperlocal current conditions for Tralee | Enable Weather API in Google Cloud Console and set GOOGLE_MAPS_API_KEY in .env |
| Open Charge Map EV chargers | Detailed EV charger power, connectors and operator metadata | Set OPENCHARGEMAP_API_KEY in .env |
| Google Maps Platform Routes API (Kerry corridors) | Live traffic-aware travel times & speed ratios on N22, N21, N69, N86, R558 & Tralee Bypass | Enable Routes API in Google Cloud Console and set GOOGLE_MAPS_API_KEY in .env |
| TomTom Traffic Flow | Road speeds vs free-flow across Kerry national and regional roads | Set TOMTOM_API_KEY in .env |
| TomTom Traffic Incidents | Road closures, roadworks and collisions | Set TOMTOM_API_KEY in .env |
| HERE Traffic Flow | Regional road speeds across Kerry | Set HERE_API_KEY in .env |
| HERE Traffic Incidents | Road closures and roadworks | Set HERE_API_KEY in .env |
| eBird Kerry hotspots | Recent and notable bird sightings at Tralee Bay, Blennerville & Kerry hotspots | Request a free key at ebird.org/api/keygen and set EBIRD_API_KEY in .env |
| Cloudflare Radar Ireland outages | Annotated internet outages in Ireland | Set CLOUDFLARE_RADAR_TOKEN in .env |
| Google Gemini Town Intelligence & Ask Kerry | Periodic cross-source town briefings and interactive Q&A grounded in live Kerry telemetry… | Set GEMINI_API_KEY (or GOOGLE_GENAI_USE_VERTEXAI=true and GOOGLE_CLOUD_PROJECT) in .env or Cloud Run |
| AISStream WebSocket vessels | Live streaming AIS vessel fixes | Set AISSTREAM_API_KEY in .env |
| AISHub pooled vessels | Live AIS vessels for receiver contributors | Set AISHUB_USERNAME in .env |
| TFI GTFS-Realtime buses (Bus Éireann & Local Link Kerry) | Live GPS positions of Bus Éireann & Local Link Kerry buses | Register a free account at developer.nationaltransport.ie and set TFI_GTFSR_API_KEY in .env |

## Integrated (45)

| Source | Provider | Class | State | Age | Response | License | Known limitations |
|---|---|---|---|---|---|---|---|
| [ADS-B aircraft over Kerry & Atlantic approaches](https://github.com/adsbfi/opendata) | adsb.fi / adsb.lol community receivers | live | ok | 1 s | 193 ms | Open / ODbL (adsb.lol) | Military, police, medical and privacy-flagged aircraft are withheld. Flight routes come from community schedules. |
| [Kerry Airport (EIKY) METAR](https://aviationweather.gov/data/api/) | NOAA Aviation Weather Center / Met Éire… | near-real-time | ok | 10 h | – | Public domain | Kerry Airport METAR reports during operating hours; Shannon/Cork provide 24h backup |
| [Kerry County Council notices](https://www.kerrycoco.ie/) | Kerry County Council | near-real-time | ok | – | – | Public sector information (PSI Ireland) | Feed item count varies with active council announcements |
| [Kerry County Council planning applications](https://data.gov.ie/dataset/national-planning-applications) | Department of Housing, Local Government… | near-real-time | ok | 9 d | – | CC BY 4.0 (data.gov.ie / DHLGH) | Applicant names and private details are omitted by design |
| [Austin Stacks GAA club news](https://www.austinstacks.ie/) | Austin Stacks (austinstacks.ie) | near-real-time | ok | 20 h | – | Public RSS (headlines & links only) | News, not a fixture feed; fixtures for the club come through the Kerry GAA adapter. |
| [Kerry GAA & Kerry FC](https://www.kerrygaa.ie/) | Kerry GAA / Kerry FC | near-real-time | ok | 18 h | – | Public RSS | News and fixture announcements rather than live minute-by-minute scores |
| [Kerry GAA fixtures & results](https://www.kerrygaa.ie/fixtures-results/) | Kerry County Board (kerrygaa.ie) | near-real-time | ok | – | – | Public web page (GMS fixtures); attribution to Kerry GAA | Server-rendered HTML, no public API: a markup change needs the parser updated. Venue names are the GAA's own, not always matching OSM. |
| [Kingdom Greyhound Stadium racing](https://www.grireland.ie/results/) | Greyhound Racing Ireland (grireland.ie) | near-real-time | ok | 5 d | 216 ms | Public web page; attribution to Greyhound Racing Ireland | Scraped tables, no API. Only the latest meeting is summarised; live cards and sectionals need a paid feed. |
| [Siamsa Tíre (National Folk Theatre of Ireland)](https://www.siamsatire.com/) | Siamsa Tíre | near-real-time | ok | 9 d | – | Public RSS | RSS publishes news and featured performances |
| [Tralee & Kerry landmarks and venues](https://www.openstreetmap.org/) | Curated from OpenStreetMap | static | ok | 12 h | – | ODbL 1.0 | Capacities are approximate published figures |
| [Tralee Today, Radio Kerry & Killarney Advertiser](https://traleetoday.ie/) | Tralee Today / Radio Kerry / Killarney … | near-real-time | ok | 15 h | – | Public RSS (headlines & links only) | Headlines and short excerpts with links to original journalism |
| [Current weather (Met Éireann Valentia, EIKY METAR & Open-Meteo)](https://www.met.ie/open-data) | Met Éireann / NOAA AWC / Open-Meteo | near-real-time | ok | 7 min | – | CC BY 4.0 (Met Éireann / Open-Meteo) | Blends observed EIKY/Valentia synoptic readings with Open-Meteo upper-cloud and precipitation estimates for Tralee |
| [EPA Ireland Kerry bathing water quality](https://www.beaches.ie/) | Environmental Protection Agency (EPA Ir… | historical | ok | 0 s | – | CC BY 4.0 (EPA Ireland) | Sampling runs during Ireland's official bathing season (May–September) |
| [Fenit Pier & Dingle Harbour tides](https://erddap.marine.ie/erddap/info/imiTidePrediction/index.html) | OPW WaterLevel.ie & Marine Institute Ir… | live | ok | 9 min | – | CC BY 4.0 (OPW / Marine Institute Ireland) | Chart Datum (LAT) offset from OD Malin at Fenit is approximate (~2.65 m) |
| [Ireland precipitation radar](https://www.rainviewer.com/api.html) | RainViewer | near-real-time | ok | 9 min | – | RainViewer public API | Zoom-6 composite tile covering Munster |
| [Kerry 1991–2020 climate normals](https://www.met.ie/climate/30-year-averages) | Met Éireann (Valentia Observatory) | historical | ok | 24 h | – | CC BY 4.0 (Met Éireann) | Monthly averages rather than daily station records |
| [Met Éireann weather & marine warnings](https://www.met.ie/open-data) | Met Éireann | live | ok | – | 64 ms | CC BY 4.0 (Met Éireann) | Empty list when no active warnings are in force |
| [OPW Kerry river & estuarine gauges](https://waterlevel.ie/) | Office of Public Works (OPW Ireland) | live | ok | 9 min | – | CC BY 4.0 (OPW Ireland) | Unverified real-time hydrometric telemetry; not for flood defence decisions |
| [Sensor.Community citizen air sensors](https://sensor.community/) | Sensor.Community | near-real-time | ok | – | – | DbCL 1.0 | Citizen hardware; count in Kerry fluctuates |
| [Tralee 48-hour weather forecast](https://open-meteo.com/en/docs) | Open-Meteo | near-real-time | ok | 0 s | – | CC BY 4.0 | Numerical weather model output |
| [Tralee air quality & UV (CAMS)](https://open-meteo.com/en/docs/air-quality-api) | Copernicus CAMS via Open-Meteo | near-real-time | ok | 19 min | – | CC BY 4.0 | Regional CAMS assimilation model |
| [Kerry public EV chargers (OSM)](https://wiki.openstreetmap.org/wiki/Tag:amenity%3Dcharging_station) | OpenStreetMap contributors | static | error | – | – | ODbL 1.0 | Locations only, not live stall occupancy |
| [CelesTrak satellites & ISS passes](https://celestrak.org/NORAD/documentation/gp-data-formats.php) | CelesTrak / NORAD | near-real-time | ok | 0 s | – | Public domain (US Space Command / CelesTrak) | SGP4 propagation from orbital elements |
| [DIAS Irish National Seismic Network bulletins](https://www.insn.ie/) | Dublin Institute for Advanced Studies (… | historical | ok | 42 d | – | DIAS public feed | Bulletins published after analyst review |
| [EMSC & USGS earthquakes](https://www.seismicportal.eu/fdsn-wsevent.html) | EMSC Euro-Med / USGS | near-real-time | ok | 17 h | – | Open / Public domain | Ireland is seismically quiet; local events are rare |
| [Euro-Argo North Atlantic floats](https://fleetmonitoring.euro-argo.eu/) | Ifremer / Euro-Argo ERDDAP | near-real-time | ok | 33 h | – | CC BY 4.0 (Argo) | Floats surface every ~10 days |
| [iNaturalist Kerry wildlife & flora](https://api.inaturalist.org/v2/docs/) | iNaturalist | near-real-time | ok | 16 h | – | CC licenses; photos shown only when CC0 | Positions rounded to ~100 m; obscured threatened taxa stay obscured |
| [IODA Ireland internet reachability](https://api.ioda.inetintel.cc.gatech.edu/v2/) | Georgia Tech IODA | near-real-time | ok | 19 min | – | Open research data | Country-level aggregation |
| [Irish National Seismic Network stations (IRIS EI)](https://service.iris.edu/fdsnws/station/1/) | DIAS / EarthScope IRIS | static | ok | 0 s | – | Open FDSN metadata | Station inventory, not live waveforms |
| [JPL MUR satellite sea-surface temperature](https://coastwatch.pfeg.noaa.gov/erddap/griddap/jplMURSST41.html) | NASA JPL / NOAA CoastWatch | near-real-time | ok | 39 h | – | Public domain (NASA/NOAA) | Typically 1–2 days behind real time |
| [NASA JPL near-Earth asteroid approaches](https://ssd-api.jpl.nasa.gov/doc/cad.html) | NASA JPL CNEOS | scheduled | ok | 24 h | – | Public domain (NASA) | Size estimated from absolute magnitude H |
| [NOAA SWPC space weather & Kerry aurora forecast](https://www.swpc.noaa.gov/products/aurora-30-minute-forecast) | NOAA Space Weather Prediction Center | near-real-time | ok | 79 min | – | Public domain (US NOAA) | Cloud cover determines actual aurora visibility from Kerry Head & Banna |
| [OpenStreetMap Kerry edits](https://wiki.openstreetmap.org/wiki/API_v0.6) | OpenStreetMap contributors | near-real-time | ok | 36 h | – | ODbL 1.0 | Wide regional edits are filtered out |
| [RIPE Atlas Ireland probes](https://atlas.ripe.net/docs/apis/rest-api-reference/) | RIPE NCC | near-real-time | ok | 0 s | – | CC BY 4.0 (RIPE NCC) | Counts only; probe host locations are not published |
| [RIPEstat BGP visibility (HEAnet/MTU Kerry, Eir, Vodafone, INEX)](https://stat.ripe.net/docs/02.data-api/) | RIPE NCC | near-real-time | ok | 4 h | – | RIPEstat Terms | Backbone visibility only |
| [SondeHub weather balloons (Valentia Observatory & SW Ireland)](https://sondehub.org/) | SondeHub volunteers | live | ok | 3 h | 613 ms | Open community telemetry | Empty between balloon flights |
| Tralee sky almanac (sun, moon, planets, meteors, eclipses) | Computed ephemeris | scheduled | ok | 0 s | – | MIT | Approximate low-precision ephemeris (~0.02° moon) |
| [Wikipedia edits on Kerry places](https://www.mediawiki.org/wiki/API:Main_page) | Wikimedia Foundation | near-real-time | ok | – | 131 ms | CC BY-SA 4.0 | Walks geo-tagged Kerry articles in batches of 50 |
| [WSPR shortwave propagation (SW Ireland IO52/IO62)](https://wspr.live/) | wspr.live / amateur radio volunteers | near-real-time | ok | 3 min | – | Open amateur radio data | Totals only; no callsigns published |
| [Irish Weather Buoy Network (M3, M6, M4, M5)](https://erddap.marine.ie/erddap/info/IWBNetwork/index.html) | Marine Institute Ireland / Met Éireann | near-real-time | ok | 79 min | – | CC BY 4.0 (Marine Institute Ireland) | Offshore buoys; coastal swell inside Tralee Bay is lower |
| [Open Waters AIS vessels](https://openwaters.io/ais/) | Open Waters / AISHub volunteers | live | ok | – | 406 ms | Open Waters personal/community terms | Coverage depends on volunteer VHF shore receivers around Fenit, Dingle and Loop Head |
| [Shannon Ferry (Tarbert – Killimer) timetable](https://www.shannonferries.com/timetables/) | Shannon Ferries | scheduled | ok | 4 h | – | Published timetable | Timetable only; does not reflect unscheduled weather cancellations (check live AIS for moving vessel) |
| [Tralee Bay & Banna Strand sea state](https://open-meteo.com/en/docs/marine-weather-api) | Open-Meteo Marine | near-real-time | ok | 4 min | – | CC BY 4.0 | Modelled sea state rather than an in-situ wave buoy |
| [Irish Rail Kerry stations & live departures](https://api.irishrail.ie/realtime/) | Iarnród Éireann / Irish Rail | live | ok | 0 s | – | Irish Rail Open Data / PSI | Departure boards cover next 90 minutes |
| [Irish Rail live trains](https://api.irishrail.ie/realtime/) | Iarnród Éireann / Irish Rail | live | ok | – | 493 ms | Irish Rail Open Data / PSI | Some trains report station-snapped positions rather than continuous GPS between blocks |

## Baked into the city (5)

| Source | Provider | License | Result | Limitations |
|---|---|---|---|---|
| [OpenStreetMap (Geofabrik Ireland & NI extract)](https://download.geofabrik.de/europe/ireland-and-northern-ireland.html) | OpenStreetMap contributors / Geofabrik | ODbL 1.0, attribution required | 419 MB Ireland PBF clipped to Kerry bounds with pyosmium | Building heights and lane counts estimated where untagged in OSM |
| [Overture Maps base: water](https://docs.overturemaps.org/guides/base/) | Overture Maps Foundation | ODbL 1.0 | Clipped via DuckDB to Kerry coast | Inland lakes and rivers come directly from OSM |
| [Overture Maps buildings](https://docs.overturemaps.org/guides/buildings/) | Overture Maps Foundation | ODbL 1.0 | Clipped via DuckDB httpfs/spatial to Kerry bounding box | Combined with OSM building tags; residential pitched heights are representative |
| [Terrain Tiles (Terrarium z13)](https://registry.opendata.aws/terrain-tiles/) | Mapzen / AWS Open Data | Open, attribution required | z13 elevation mosaic resampled to 31 m grid | Coarser than sub-metre LiDAR; lightly smoothed for coastal continuity |
| [Transport for Ireland static GTFS (Irish Rail, Bus Éireann, Local Link)](https://www.transportforireland.ie/transitData/PT_Data.html) | National Transport Authority (TFI) | CC BY 4.0 (TFI / NTA Ireland) | Irish Rail, Bus Éireann, and Local Link zips fetched HTTP 200 | Baked into city/shapes.json; re-run bake after timetable changes |
