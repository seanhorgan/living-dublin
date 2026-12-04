# Roadmap

## Next high-value additions

1. **TFI GTFS-Realtime key (free):** Activate `TFI_GTFSR_API_KEY` from developer.nationaltransport.ie to stream live Bus Éireann (routes 13, 14, 40, 270, 272, 274, 275, 279) and Local Link Dublin buses across the baked route corridors.
2. **Gemini multimodal & audio briefings:** Add optional spoken Gemini weather/harbour morning summaries and satellite/radar image reasoning on top of the live Dublin telemetry snapshot.
3. **Google Maps Platform live layers:** Turn on `GOOGLE_MAPS_API_KEY` in Cloud Run Secret Manager to illuminate live travel times along the N22, N21, N69, N86, R558, and Dublin Bypass alongside Air Quality and Weather layers.
4. **Tailte Éireann / OPW high-resolution LiDAR:** Blend higher-resolution coastal and urban DEM tiles around Dublin, Blennerville, and Fenit where openly licensed.
5. **Custom landmark silhouettes:** Refine bespoke 3D meshes for Blennerville Windmill sails, St. John's Church spire, Ashe Memorial Hall, Fenit Viaduct, and Ross Castle.
6. **Live harbour & surf cameras:** Add verified public Dublin coastal/harbour webcam endpoints with explicit republishing permission.

## Known limits

- Ambient road cars, lit windows, and some street lamps are procedural/simulated and labeled accordingly.
- Live Irish Rail positions update roughly every 30 s; ADS-B aircraft routes come from community schedules.
- Maritime AIS coverage in Dublin Bay and Dingle Harbour depends on volunteer shore receivers.
- Building heights outside explicitly tagged OSM structures are estimated from Overture footprint metadata.
