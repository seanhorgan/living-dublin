# Data licenses and attribution

The MIT license covers the code in this repository. It does not cover third-party datasets. Every source retains its own terms; full details live in `registry/*.json` and [DATA_SOURCES.md](DATA_SOURCES.md).

## Baked 3D Tralee & County Kerry tiles

Because the baked tile package combines OpenStreetMap and Overture Maps datasets, **the tile package is offered under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/)**. Keep this attribution with it:

- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL): streets, rail, land use, rivers, lakes, places, building heights (via Geofabrik Ireland & NI extract)
- [Overture Maps Foundation](https://overturemaps.org/) (ODbL): building footprints and Atlantic coastline polygons
- Terrain Tiles (Mapzen / AWS Open Data): z13 Terrarium elevation tiles across County Kerry
- Transport for Ireland / National Transport Authority (CC BY 4.0): static GTFS rail and bus corridor shapes (Irish Rail, Bus Éireann, Local Link)

## Live feeds and key terms

| Source | Condition |
|---|---|
| Met Éireann | Irish Public Sector Data (CC BY 4.0); credit Met Éireann |
| OPW WaterLevel.ie | Irish Public Sector Open Data (CC BY 4.0); credit Office of Public Works |
| Marine Institute Ireland | CC BY 4.0 (ERDDAP tide predictions, tide gauge network, Atlantic weather buoys) |
| Iarnród Éireann (Irish Rail) | Public Realtime XML API; no implied endorsement |
| EPA Ireland (Bathing Water) | Open Data Ireland (CC BY 4.0) |
| DHLGH National Planning | Open Data Ireland (CC BY 4.0); personal applicant names omitted |
| adsb.fi (aircraft) | Personal, non-commercial use with attribution. Set `AIRCRAFT_PROVIDER=adsb.lol` for ODbL data |
| Open Waters AIS (vessels) | Free for personal use with credit to Open Waters AIS (openwaters.io/ais). Not for navigation |
| Open-Meteo | CC BY 4.0 (free tier is non-commercial) |
| RainViewer | Free public radar composite tiles with attribution |
| DIAS / INSN (seismic) | Open public bulletin and IRIS waveform metadata |
| iNaturalist | Observer-licensed sightings; only summaries and source links shown |
| Local RSS feeds | Tralee Today, Radio Kerry, Siamsa Tíre, Kerry GAA, Kerry FC, Kerry County Council: headlines, timestamps, and links back to original articles |
| Google Gemini API / Vertex AI | Optional; subject to Gemini API / Google Cloud Terms of Service |
| Google Maps Platform | Optional (`GOOGLE_MAPS_API_KEY`); subject to Google Maps Platform Terms of Service (no caching of GMP responses in SQLite) |

Living Tralee is an independent open-source project built from [RealMithrandir/living-boston](https://github.com/RealMithrandir/living-boston), not affiliated with Kerry County Council, Iarnród Éireann, Met Éireann, or any data provider. Not for navigation, maritime safety, or travel decisions.
