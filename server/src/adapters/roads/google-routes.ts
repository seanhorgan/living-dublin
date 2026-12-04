import { defineAdapter, HttpError } from '../../core/adapter.ts';
import type { Entity } from '../../../../shared/model.ts';
import type { P } from './_util.ts';

/**
 * Optional Google Maps Platform Routes API adapter: live traffic-aware travel times along Dublin & Dublin's
 * primary national road corridors (N22, N21, N69, N86, R558, Dublin Bypass).
 * Dormant until GOOGLE_MAPS_API_KEY is supplied. Zero SQLite persistence; halts on HTTP 400/403/429.
 */
const CORRIDORS: { id: string; name: string; origin: [number, number]; dest: [number, number] }[] = [
  { id: 'm50-south', name: 'M50 Dublin – Sandyford – Red Cow', origin: [53.2760, -6.2380], dest: [53.3200, -6.3550] },
  { id: 'm1-north', name: 'M1 Dublin – Swords – Airport', origin: [53.3720, -6.2400], dest: [53.4700, -6.2300] },
  { id: 'n4-west', name: 'N4 Dublin – Palmerstown – Lucan', origin: [53.3470, -6.2900], dest: [53.3570, -6.4500] },
  { id: 'n7-southwest', name: 'N7 Dublin – Red Cow – Newlands Cross', origin: [53.3350, -6.3200], dest: [53.3100, -6.4000] },
  { id: 'port-tunnel', name: 'Dublin Port Tunnel – Port to M50', origin: [53.3470, -6.2150], dest: [53.3970, -6.2800] },
  { id: 'n11-south', name: 'N11/M11 Dublin – Donnybrook – Bray', origin: [53.3230, -6.2280], dest: [53.2700, -6.1500] },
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
