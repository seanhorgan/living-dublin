# Data sources

Generated 2026-12-04 05:41 UTC by `npm run registry` from `registry/*.json`. Do not edit by hand; edit the registry.

**66 sources investigated.** 44 integrated with no credentials, 17 integrated but waiting for a key, 5 baked into the city, 0 verified but not integrated, 0 restricted by terms or access, 0 unavailable, 0 rejected.

Classes: *live*, *near-real-time*, *scheduled*, *historical*, *static*, *simulated*. "Age" is how old the newest observation was when we last heard from the source. Full fields (endpoints, limits, licenses, caveats) are in the registry files and in the app under data sources.

## Waiting for a key

| Source | What it adds | To activate |
|---|---|---|
| Ticketmaster Ireland (Dublin venues) | Concerts and arena shows at Gleneagle INEC Killarney and across Dublin | Set TICKETMASTER_API_KEY in .env |
| Google Maps Platform Places API (New) | Live open/closed status for cultural, civic & park landmarks around Dublin | Enable Places API (New) in Google Cloud Console and set GOOGLE_MAPS_API_KEY in .env |
| OpenAQ Ireland air monitors | Reference air quality monitors near Dublin | Get a free key at explore.openaq.org and set OPENAQ_API_KEY in .env |
| Google Maps Platform Air Quality API | Local EAQI/UAQI, pollutant concentrations and health recommendations for Dublin | Enable Air Quality API in Google Cloud Console and set GOOGLE_MAPS_API_KEY in .env |
| Google Maps Platform Weather API | Hyperlocal current conditions for Dublin | Enable Weather API in Google Cloud Console and set GOOGLE_MAPS_API_KEY in .env |
| Open Charge Map EV chargers | Detailed EV charger power, connectors and operator metadata | Set OPENCHARGEMAP_API_KEY in .env |
| Google Maps Platform Routes API (Dublin corridors) | Live traffic-aware travel times & speed ratios on N22, N21, N69, N86, R558 & Dublin Bypass | Enable Routes API in Google Cloud Console and set GOOGLE_MAPS_API_KEY in .env |
| TomTom Traffic Flow | Road speeds vs free-flow across Dublin national and regional roads | Set TOMTOM_API_KEY in .env |
| TomTom Traffic Incidents | Road closures, roadworks and collisions | Set TOMTOM_API_KEY in .env |
| HERE Traffic Flow | Regional road speeds across Dublin | Set HERE_API_KEY in .env |
| HERE Traffic Incidents | Road closures and roadworks | Set HERE_API_KEY in .env |
| eBird Dublin hotspots | Recent and notable bird sightings at Dublin Bay, Blennerville & Dublin hotspots | Request a free key at ebird.org/api/keygen and set EBIRD_API_KEY in .env |
| Cloudflare Radar Ireland outages | Annotated internet outages in Ireland | Set CLOUDFLARE_RADAR_TOKEN in .env |
| Google Gemini Town Intelligence & Ask Dublin | Periodic cross-source town briefings and interactive Q&A grounded in live Dublin telemetr… | Set GEMINI_API_KEY (or GOOGLE_GENAI_USE_VERTEXAI=true and GOOGLE_CLOUD_PROJECT) in .env or Cloud Run |
| AISStream WebSocket vessels | Live streaming AIS vessel fixes | Set AISSTREAM_API_KEY in .env |
| AISHub pooled vessels | Live AIS vessels for receiver contributors | Set AISHUB_USERNAME in .env |
| TFI GTFS-Realtime buses (Bus Éireann & Local Link Dublin) | Live GPS positions of Bus Éireann & Local Link Dublin buses | Register a free account at developer.nationaltransport.ie and set TFI_GTFSR_API_KEY in .env |

## Integrated (44)

| Source | Provider | Class | State | Age | Response | License | Known limitations |
|---|---|---|---|---|---|---|---|
| [ADS-B aircraft over Dublin & Atlantic approaches](https://github.com/adsbfi/opendata) | adsb.fi / adsb.lol community receivers | live | – | – | – | Open / ODbL (adsb.lol) | Military, police, medical and privacy-flagged aircraft are withheld. Flight routes come from community schedules. |
| [Dublin Airport (EIKY) METAR](https://aviationweather.gov/data/api/) | NOAA Aviation Weather Center / Met Éire… | near-real-time | – | – | – | Public domain | Dublin Airport METAR reports during operating hours; Shannon/Cork provide 24h backup |
| [Dublin planning applications (all four authorities)](https://www.eplanning.ie/) | Department of Housing, Local Government… | near-real-time | – | – | – | CC BY 4.0 (data.gov.ie / DHLGH) | Applicant names and private addresses are stripped on ingest. Only applications with a mappable point inside the county are shown. |
| [County Dublin landmarks & venues](https://www.openstreetmap.org/) | Curated from OpenStreetMap | static | – | – | – | ODbL 1.0 | Capacities are approximate published figures |
| [Dublin club GAA news (St Vincent's, Lucan Sarsfields, Thomas Davis)](https://www.stvincentsgaa.ie/) | St Vincent's / Lucan Sarsfields / Thoma… | near-real-time | – | – | – | Public RSS (headlines & links only) | News, not a fixture feed; inter-county fixtures come through the Dublin GAA adapter. |
| [Dublin GAA fixtures & results](https://www.dublingaa.ie/mens-football/inter-county-fixtures-results) | Dublin County Board (dublingaa.ie) | near-real-time | – | – | – | Public web page (GMS fixtures); attribution to Dublin GAA | Server-rendered HTML with no public API or GMS markup, so the parser reads flattened text and a redesign would need it updated. Club fixtur… |
| [Dublin GAA newsroom](https://www.dublingaa.ie/) | Dublin County Board (dublingaa.ie) | near-real-time | – | – | – | Public web page (headlines & links only); attribution to Du… | The homepage carries no publication time, so items are stamped with the poll time and expire after four days. |
| [RTÉ News · Dublin, The Liberty & Extra.ie](https://www.rte.ie/news/dublin/) | RTÉ / The Liberty / Extra.ie | near-real-time | – | – | – | Public RSS (headlines & links only) | Headlines and short excerpts with links to the original journalism; the national outlets are filtered to items naming a Dublin place |
| [Shamrock Rovers club news](https://www.shamrockrovers.ie/) | Shamrock Rovers FC | near-real-time | – | – | – | Public RSS (headlines & links only) | Club news, not live scores. |
| [Shelbourne Park greyhound racing](https://www.grireland.ie/results/) | Greyhound Racing Ireland (grireland.ie) | near-real-time | – | – | – | Public web page; attribution to Greyhound Racing Ireland | Scraped tables, no API. Only the latest meeting is summarised; live cards and sectionals need a paid feed. |
| [Current weather (Met Éireann Valentia, EIKY METAR & Open-Meteo)](https://www.met.ie/open-data) | Met Éireann / NOAA AWC / Open-Meteo | near-real-time | – | – | – | CC BY 4.0 (Met Éireann / Open-Meteo) | Blends observed EIKY/Valentia synoptic readings with Open-Meteo upper-cloud and precipitation estimates for Dublin |
| [Dublin 1991–2020 climate normals](https://www.met.ie/climate/30-year-averages) | Met Éireann (Valentia Observatory) | historical | – | – | – | CC BY 4.0 (Met Éireann) | Monthly averages rather than daily station records |
| [Dublin 48-hour weather forecast](https://open-meteo.com/en/docs) | Open-Meteo | near-real-time | – | – | – | CC BY 4.0 | Numerical weather model output |
| [Dublin air quality & UV (CAMS)](https://open-meteo.com/en/docs/air-quality-api) | Copernicus CAMS via Open-Meteo | near-real-time | – | – | – | CC BY 4.0 | Regional CAMS assimilation model |
| [Dublin Port tide gauge & Dublin Bay predictions](https://www.marine.ie/site-area/data-services/real-time-observations/tidal-observations) | Marine Institute (ERDDAP imiTidePredict… | live | – | – | – | CC BY 4.0 (OPW / Marine Institute Ireland) | Chart Datum (LAT) offset from OD Malin at Fenit is approximate (~2.65 m) |
| [EPA Ireland Dublin bathing water quality](https://www.beaches.ie/) | Environmental Protection Agency (EPA Ir… | historical | – | – | – | CC BY 4.0 (EPA Ireland) | Sampling runs during Ireland's official bathing season (May–September) |
| [Ireland precipitation radar](https://www.rainviewer.com/api.html) | RainViewer | near-real-time | – | – | – | RainViewer public API | Zoom-6 composite tile covering Munster |
| [Met Éireann weather & marine warnings](https://www.met.ie/open-data) | Met Éireann | live | – | – | – | CC BY 4.0 (Met Éireann) | Empty list when no active warnings are in force |
| [OPW Dublin river & estuarine gauges](https://waterlevel.ie/) | Office of Public Works (OPW Ireland) | live | – | – | – | CC BY 4.0 (OPW Ireland) | Unverified real-time hydrometric telemetry; not for flood defence decisions |
| [Sensor.Community citizen air sensors](https://sensor.community/) | Sensor.Community | near-real-time | – | – | – | DbCL 1.0 | Citizen hardware; count in Dublin fluctuates |
| [Dublin public EV chargers (OSM)](https://wiki.openstreetmap.org/wiki/Tag:amenity%3Dcharging_station) | OpenStreetMap contributors | static | – | – | – | ODbL 1.0 | Locations only, not live stall occupancy |
| [CelesTrak satellites & ISS passes](https://celestrak.org/NORAD/documentation/gp-data-formats.php) | CelesTrak / NORAD | near-real-time | – | – | – | Public domain (US Space Command / CelesTrak) | SGP4 propagation from orbital elements |
| [DIAS Irish National Seismic Network bulletins](https://www.insn.ie/) | Dublin Institute for Advanced Studies (… | historical | – | – | – | DIAS public feed | Bulletins published after analyst review |
| Dublin sky almanac (sun, moon, planets, meteors, eclipses) | Computed ephemeris | scheduled | – | – | – | MIT | Approximate low-precision ephemeris (~0.02° moon) |
| [EMSC & USGS earthquakes](https://www.seismicportal.eu/fdsn-wsevent.html) | EMSC Euro-Med / USGS | near-real-time | – | – | – | Open / Public domain | Ireland is seismically quiet; local events are rare |
| [Euro-Argo North Atlantic floats](https://fleetmonitoring.euro-argo.eu/) | Ifremer / Euro-Argo ERDDAP | near-real-time | – | – | – | CC BY 4.0 (Argo) | Floats surface every ~10 days |
| [iNaturalist Dublin wildlife & flora](https://api.inaturalist.org/v2/docs/) | iNaturalist | near-real-time | – | – | – | CC licenses; photos shown only when CC0 | Positions rounded to ~100 m; obscured threatened taxa stay obscured |
| [IODA Ireland internet reachability](https://api.ioda.inetintel.cc.gatech.edu/v2/) | Georgia Tech IODA | near-real-time | – | – | – | Open research data | Country-level aggregation |
| [Irish National Seismic Network stations (IRIS EI)](https://service.iris.edu/fdsnws/station/1/) | DIAS / EarthScope IRIS | static | – | – | – | Open FDSN metadata | Station inventory, not live waveforms |
| [JPL MUR satellite sea-surface temperature](https://coastwatch.pfeg.noaa.gov/erddap/griddap/jplMURSST41.html) | NASA JPL / NOAA CoastWatch | near-real-time | – | – | – | Public domain (NASA/NOAA) | Typically 1–2 days behind real time |
| [NASA JPL near-Earth asteroid approaches](https://ssd-api.jpl.nasa.gov/doc/cad.html) | NASA JPL CNEOS | scheduled | – | – | – | Public domain (NASA) | Size estimated from absolute magnitude H |
| [NOAA SWPC space weather & Dublin aurora forecast](https://www.swpc.noaa.gov/products/aurora-30-minute-forecast) | NOAA Space Weather Prediction Center | near-real-time | – | – | – | Public domain (US NOAA) | Cloud cover determines actual aurora visibility from Dublin Head & Banna |
| [OpenStreetMap Dublin edits](https://wiki.openstreetmap.org/wiki/API_v0.6) | OpenStreetMap contributors | near-real-time | – | – | – | ODbL 1.0 | Wide regional edits are filtered out |
| [RIPE Atlas Ireland probes](https://atlas.ripe.net/docs/apis/rest-api-reference/) | RIPE NCC | near-real-time | – | – | – | CC BY 4.0 (RIPE NCC) | Counts only; probe host locations are not published |
| [RIPEstat BGP visibility (HEAnet/MTU Dublin, Eir, Vodafone, INEX)](https://stat.ripe.net/docs/02.data-api/) | RIPE NCC | near-real-time | – | – | – | RIPEstat Terms | Backbone visibility only |
| [SondeHub weather balloons (Valentia Observatory & SW Ireland)](https://sondehub.org/) | SondeHub volunteers | live | – | – | – | Open community telemetry | Empty between balloon flights |
| [Wikipedia edits on Dublin places](https://www.mediawiki.org/wiki/API:Main_page) | Wikimedia Foundation | near-real-time | – | – | – | CC BY-SA 4.0 | Walks geo-tagged Dublin articles in batches of 50 |
| [WSPR shortwave propagation (SW Ireland IO52/IO62)](https://wspr.live/) | wspr.live / amateur radio volunteers | near-real-time | – | – | – | Open amateur radio data | Totals only; no callsigns published |
| [Dublin Bay & Banna Strand sea state](https://open-meteo.com/en/docs/marine-weather-api) | Open-Meteo Marine | near-real-time | – | – | – | CC BY 4.0 | Modelled sea state rather than an in-situ wave buoy |
| [Irish Weather Buoy Network (M3, M6, M4, M5)](https://erddap.marine.ie/erddap/info/IWBNetwork/index.html) | Marine Institute Ireland / Met Éireann | near-real-time | – | – | – | CC BY 4.0 (Marine Institute Ireland) | Offshore buoys; coastal swell inside Dublin Bay is lower |
| [Open Waters AIS vessels](https://openwaters.io/ais/) | Open Waters / AISHub volunteers | live | – | – | – | Open Waters personal/community terms | Coverage depends on volunteer VHF shore receivers around Fenit, Dingle and Loop Head |
| [Shannon Ferry (Tarbert – Killimer) timetable](https://www.shannonferries.com/timetables/) | Shannon Ferries | scheduled | – | – | – | Published timetable | Timetable only; does not reflect unscheduled weather cancellations (check live AIS for moving vessel) |
| [Irish Rail Dublin stations & live departures](https://api.irishrail.ie/realtime/) | Iarnród Éireann / Irish Rail | live | – | – | – | Irish Rail Open Data / PSI | Departure boards cover next 90 minutes |
| [Irish Rail live trains](https://api.irishrail.ie/realtime/) | Iarnród Éireann / Irish Rail | live | – | – | – | Irish Rail Open Data / PSI | Some trains report station-snapped positions rather than continuous GPS between blocks |

## Baked into the city (5)

| Source | Provider | License | Result | Limitations |
|---|---|---|---|---|
| [OpenStreetMap (Geofabrik Ireland & NI extract)](https://download.geofabrik.de/europe/ireland-and-northern-ireland.html) | OpenStreetMap contributors / Geofabrik | ODbL 1.0, attribution required | 419 MB Ireland PBF clipped to Dublin bounds with pyosmium | Building heights and lane counts estimated where untagged in OSM |
| [Overture Maps base: water](https://docs.overturemaps.org/guides/base/) | Overture Maps Foundation | ODbL 1.0 | Clipped via DuckDB to Dublin coast | Inland lakes and rivers come directly from OSM |
| [Overture Maps buildings](https://docs.overturemaps.org/guides/buildings/) | Overture Maps Foundation | ODbL 1.0 | Clipped via DuckDB httpfs/spatial to Dublin bounding box | Combined with OSM building tags; residential pitched heights are representative |
| [Terrain Tiles (Terrarium z13)](https://registry.opendata.aws/terrain-tiles/) | Mapzen / AWS Open Data | Open, attribution required | z13 elevation mosaic resampled to 31 m grid | Coarser than sub-metre LiDAR; lightly smoothed for coastal continuity |
| [Transport for Ireland static GTFS (Irish Rail, Bus Éireann, Local Link)](https://www.transportforireland.ie/transitData/PT_Data.html) | National Transport Authority (TFI) | CC BY 4.0 (TFI / NTA Ireland) | Irish Rail, Bus Éireann, and Local Link zips fetched HTTP 200 | Baked into city/shapes.json; re-run bake after timetable changes |
