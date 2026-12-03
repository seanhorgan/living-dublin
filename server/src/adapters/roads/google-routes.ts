import { defineAdapter, HttpError } from '../../core/adapter.ts';
import type { Entity } from '../../../../shared/model.ts';
import type { P } from './_util.ts';

/**
 * Optional Google Maps Platform Routes API adapter: live traffic-aware travel times along Tralee & Kerry's
 * primary national road corridors (N22, N21, N69, N86, R558, Tralee Bypass).
 * Dormant until GOOGLE_MAPS_API_KEY is supplied. Zero SQLite persistence; halts on HTTP 400/403/429.
 */
const CORRIDORS: { id: string; name: string; origin: [number, number]; dest: [number, number] }[] = [
  { id: 'n22-killarney', name: 'N22 Tralee – Farranfore – Killarney', origin: [52.2681, -9.6901], dest: [52.0622, -9.5061] },
  { id: 'n21-castleisland', name: 'N21 Tralee – Castleisland', origin: [52.2642, -9.6710], dest: [52.2292, -9.4648] },
  { id: 'n69-listowel', name: 'N69 Tralee – Listowel', origin: [52.2768, -9.6962], dest: [52.4445, -9.4865] },
  { id: 'n86-dingle', name: 'N86 Tralee – Camp – Dingle', origin: [52.2577, -9.7358], dest: [52.1412, -10.2682] },
  { id: 'r558-fenit', name: 'R558 Tralee – Spa – Fenit', origin: [52.2725, -9.7145], dest: [52.2742, -9.8632] },
  { id: 'n22-bypass', name: 'N22/N69 Tralee Bypass', origin: [52.2952, -9.6875], dest: [52.2448, -9.6560] },
];

const hue = (r: number) => (r < 0.45 ? '#b3261e' : r < 0.7 ? '#e4572e' : r < 0.88 ? '#f2b134' : '#4caf6d');

function decodePolyline(enc: string): P[] {
  const out: P[] = []; let i = 0, lat = 0, lon = 0;
  while (i < enc.length) {
    let b = 0, s = 0, r = 0;
    do { b = enc.charCodeAt(i++) - 63; r |= (b & 0x1f) << s; s += 5; } while (b >= 0x20);
    lat += r & 1 ? ~(r >> 1) : r >> 1;
    s = 0; r = 0;
    do { b = enc.charCodeAt(i++) - 63; r |= (b & 0x1f) << s; s += 5; } while (b >= 0x20);
    lon += r & 1 ? ~(r >> 1) : r >> 1;
    out.push([+(lat / 1e5).toFixed(5), +(lon / 1e5).toFixed(5)]);
  }
  return out;
}

const sec = (s: unknown) => { const m = /^(\d+)s$/.exec(String(s ?? '')); return m ? +m[1] : undefined; };
let halted = false;
// Default 60 min: 6 corridors * 730 h/mo = 4,380 calls/mo (stays inside the 5,000/mo Routes Pro free allowance).
const INTERVAL_MS = Math.max(15, +(process.env.GOOGLE_ROUTES_INTERVAL_MIN ?? 60) || 60) * 60e3;

export default defineAdapter({
  id: 'google-routes',
  intervalMs: INTERVAL_MS,
  requires: ['GOOGLE_MAPS_API_KEY'],
  async poll(ctx) {
    if (halted) return;
    const key = ctx.secret('GOOGLE_MAPS_API_KEY')!, now = Date.now(), out: Entity[] = [];
    for (const c of CORRIDORS) {
      try {
        const d = await ctx.json<any>('https://routes.googleapis.com/directions/v2:computeRoutes', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-goog-api-key': key,
            'x-goog-fieldmask': 'routes.duration,routes.staticDuration,routes.distanceMeters,routes.polyline.encodedPolyline',
          },
          body: JSON.stringify({
            origin: { location: { latLng: { latitude: c.origin[0], longitude: c.origin[1] } } },
            destination: { location: { latLng: { latitude: c.dest[0], longitude: c.dest[1] } } },
            travelMode: 'DRIVE',
            routingPreference: 'TRAFFIC_AWARE',
            units: 'METRIC',
          }),
        });
        const rt = d.routes?.[0];
        const dur = sec(rt?.duration), stat = sec(rt?.staticDuration), dist = Number(rt?.distanceMeters);
        const enc = rt?.polyline?.encodedPolyline;
        if (!dur || !stat || !enc) continue;
        const pts = decodePolyline(enc);
        const step = Math.max(1, Math.ceil(pts.length / 45));
        const path = pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
        const mid = path[Math.floor(path.length / 2)];
        const ratio = Math.min(1, Math.round((stat / dur) * 100) / 100);
        const kmh = dist && dur ? Math.round((dist / 1000) / (dur / 3600)) : undefined;
        const mins = Math.round(dur / 60), delayMin = Math.max(0, Math.round((dur - stat) / 60));
        out.push({
          id: 'google-routes:' + c.id, kind: 'roadsegment', source: 'google-routes', basis: 'observed',
          label: c.name, lat: mid[0], lon: mid[1], t: now, expires: now + Math.max(INTERVAL_MS * 2, 90 * 60e3),
          props: {
            path, ratio, kmh, color: hue(ratio),
            status: delayMin >= 2 ? `${mins} min (+${delayMin} min delay)` : `${mins} min · free flowing`,
            distance: dist ? `${(dist / 1000).toFixed(1)} km` : undefined,
            attribution: 'Google Maps Platform Routes API',
          },
        });
      } catch (e) {
        if (e instanceof HttpError && [400, 403, 429].includes(e.status)) { halted = true; ctx.log(`google-routes halted on HTTP ${e.status}`); return; }
        throw e;
      }
    }
    ctx.setEntities(out);
  },
});
