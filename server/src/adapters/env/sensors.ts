import { defineAdapter, ts } from '../../core/adapter.ts';
import { BOUNDS, CENTER, inBounds, type Entity } from '../../../../shared/model.ts';
import { readings } from './_readings.ts';

/** Sensor.Community citizen fine-particle sensors in County Dublin & surrounding Munster. */
const sensorCommunity = defineAdapter({
  id: 'sensor-community',
  intervalMs: 10 * 60e3,
  async poll(ctx) {
    const d = await ctx.json<any[]>(`https://data.sensor.community/airrohr/v1/filter/box=${BOUNDS.south},${BOUNDS.west},${BOUNDS.north},${BOUNDS.east}`, { timeoutMs: 30e3 });
    const by = new Map<string, { lat: number; lon: number; t: number; vals: Map<string, number> }>();
    for (const r of Array.isArray(d) ? d : []) {
      const lat = +r.location?.latitude, lon = +r.location?.longitude, t = ts(String(r.timestamp ?? '').replace(' ', 'T') + 'Z');
      if (!inBounds(lat, lon) || !t || r.location?.indoor) continue;
      const id = String(r.location.id), cur = by.get(id) ?? { lat, lon, t, vals: new Map() };
      cur.t = Math.max(cur.t, t);
      for (const v of r.sensordatavalues ?? []) if (Number.isFinite(+v.value)) cur.vals.set(v.value_type, +v.value);
      by.set(id, cur);
    }
    const out: Entity[] = [];
    for (const [id, s] of by) {
      const rd = readings([['PM2.5', s.vals.get('P2'), 'µg/m³'], ['PM10', s.vals.get('P1'), 'µg/m³'], ['Temperature', s.vals.get('temperature'), '°C'], ['Humidity', s.vals.get('humidity'), '%']]);
      if (!rd.length) continue;
      out.push({ id: 'sensor-community:' + id, kind: 'sensor', source: 'sensor-community', basis: 'observed', label: `Citizen air sensor #${id}`, lat: s.lat, lon: s.lon, t: s.t, props: { readings: rd, status: 'Sensor.Community', url: 'https://maps.sensor.community/' } });
    }
    ctx.setEntities(out);
  },
});

/** OpenAQ air quality monitors in Dublin & SW Ireland (EPA Ireland stations via OpenAQ v3, free key at openaq.org). */
const openaq = defineAdapter({
  id: 'openaq',
  intervalMs: 20 * 60e3,
  requires: ['OPENAQ_API_KEY'],
  async poll(ctx) {
    const headers = { 'x-api-key': ctx.secret('OPENAQ_API_KEY')! };
    const d = await ctx.json<any>(`https://api.openaq.org/v3/locations?coordinates=${CENTER.lat},${CENTER.lon}&radius=25000&limit=50`, { headers });
    const out: Entity[] = [];
    for (const loc of d.results ?? []) {
      const lat = loc.coordinates?.latitude, lon = loc.coordinates?.longitude;
      if (!inBounds(lat, lon)) continue;
      const last = ts(loc.datetimeLast?.utc) ?? Date.now();
      out.push({
        id: 'openaq:' + loc.id, kind: 'sensor', source: 'openaq', basis: 'observed',
        label: loc.name || `Air monitor ${loc.id}`, lat, lon, t: last,
        props: { status: loc.provider?.name ?? 'OpenAQ', sensors: (loc.sensors ?? []).map((s: any) => s.parameter?.displayName).filter(Boolean).join(', '), url: `https://explore.openaq.org/locations/${loc.id}` },
      });
    }
    ctx.setEntities(out);
  },
});

export default [sensorCommunity, openaq];
