import { defineAdapter, HttpError, plain } from '../../core/adapter.ts';
import { CENTER, inBounds, type Entity } from '../../../../shared/model.ts';

/**
 * Optional Google Maps Platform Places API (New) adapter: discovers live open cultural, civic & coastal places around Tralee.
 * Dormant until GOOGLE_MAPS_API_KEY is supplied. Strictly obeys GMP ToS:
 * - Zero persistent caching in SQLite (live in-memory store only).
 * - Minimal X-Goog-FieldMask; halts on HTTP 400/403/429.
 */
let halted = false;

export default defineAdapter({
  id: 'google-places',
  intervalMs: 6 * 3600e3,
  requires: ['GOOGLE_MAPS_API_KEY'],
  async poll(ctx) {
    if (halted) return;
    try {
      const d = await ctx.json<any>('https://places.googleapis.com/v1/places:searchNearby', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': ctx.secret('GOOGLE_MAPS_API_KEY')!,
          'x-goog-fieldmask': 'places.id,places.displayName,places.location,places.primaryTypeDisplayName,places.googleMapsUri,places.currentOpeningHours.openNow',
        },
        body: JSON.stringify({
          includedTypes: ['museum', 'performing_arts_theater', 'tourist_attraction', 'park', 'library'],
          maxResultCount: 20,
          languageCode: 'en',
          regionCode: 'IE',
          locationRestriction: { circle: { center: { latitude: CENTER.lat, longitude: CENTER.lon }, radius: 12000 } },
        }),
      });
      const now = Date.now(), out: Entity[] = [];
      for (const p of d.places ?? []) {
        const lat = p.location?.latitude, lon = p.location?.longitude;
        if (!inBounds(lat, lon)) continue;
        const openNow = p.currentOpeningHours?.openNow;
        out.push({
          id: 'google-places:' + p.id, kind: 'place', source: 'google-places', basis: 'observed',
          label: plain(p.displayName?.text, 70) || 'Place', lat, lon, t: now,
          props: {
            layer: 'venues',
            category: p.primaryTypeDisplayName?.text || undefined,
            status: openNow === true ? 'Open now' : openNow === false ? 'Closed now' : undefined,
            url: p.googleMapsUri || undefined,
            attribution: 'Google Maps Platform Places API',
          },
        });
      }
      ctx.setEntities(out);
    } catch (e) {
      if (e instanceof HttpError && [400, 403, 429].includes(e.status)) { halted = true; ctx.log(`google-places halted on HTTP ${e.status}`); return; }
      throw e;
    }
  },
});
