import { defineAdapter } from '../../core/adapter.ts';
import { inBounds, type Entity } from '../../../../shared/model.ts';
import { vehiclePositions } from './_gtfs.ts';

/**
 * Transport for Ireland (TFI / NTA) GTFS-Realtime live vehicles: Bus Éireann (Routes 40, 272, 273, 274, 275, 278, 279,
 * Dublin Town T1/T2) and TFI Local Link Dublin. Free API key at https://developer.nationaltransport.ie/
 */
const vehicles = defineAdapter({
  id: 'tfi-vehicles',
  intervalMs: 25e3,
  staleAfterMs: 3 * 60e3,
  requires: ['TFI_GTFSR_API_KEY'],
  async poll(ctx) {
    const buf = await ctx.buffer('https://api.nationaltransport.ie/gtfsr/v2/Vehicles', {
      headers: { 'x-api-key': ctx.secret('TFI_GTFSR_API_KEY')! },
      timeoutMs: 25e3,
    });
    const feed = vehiclePositions(buf), now = Date.now(), out: Entity[] = [];
    for (const v of feed.vehicles) {
      if (!inBounds(v.lat, v.lon)) continue;
      const t = v.t ?? feed.t ?? now;
      if (now - t > 10 * 60e3) continue;
      const route = v.route ?? '';
      out.push({
        id: 'tfi-vehicles:' + (v.id || `${route}-${v.trip}`),
        kind: 'bus', source: 'tfi-vehicles', basis: 'observed',
        label: v.label ? `Bus ${v.label}` : route ? `TFI Route ${route}` : 'TFI Bus',
        lat: v.lat, lon: v.lon, heading: v.bearing, speed: v.speed, t, expires: now + 3 * 60e3,
        props: {
          route: route || undefined, vehicle: v.label, color: '#00a651',
          url: 'https://www.transportforireland.ie/',
        },
      });
    }
    ctx.setEntities(out);
  },
});

export default [vehicles];
