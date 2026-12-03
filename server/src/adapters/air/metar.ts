import { defineAdapter, MPS_PER_KNOT, ts } from '../../core/adapter.ts';
import type { CityEvent, Entity } from '../../../../shared/model.ts';
import { readings } from '../env/_readings.ts';

const AIRPORTS: Record<string, { name: string; lat: number; lon: number }> = {
  EIKY: { name: 'Kerry Airport (Farranfore)', lat: 52.1809, lon: -9.5238 },
  EINN: { name: 'Shannon Airport', lat: 52.702, lon: -8.9248 },
  EICK: { name: 'Cork Airport', lat: 51.8413, lon: -8.4911 },
};

/** Aviation METAR weather observations for Kerry Airport (EIKY), Shannon (EINN), and Cork (EICK). */
export default defineAdapter({
  id: 'kerry-metar',
  intervalMs: 10 * 60e3,
  staleAfterMs: 45 * 60e3,
  async poll(ctx) {
    const list = await ctx.json<any[]>('https://aviationweather.gov/api/data/metar?ids=EIKY,EINN,EICK&format=json');
    if (!Array.isArray(list) || !list.length) throw new Error('no METAR observations returned');
    const ents: Entity[] = [], ev: CityEvent[] = [];
    for (const m of list) {
      const id = String(m.icaoId ?? '').toUpperCase(), ap = AIRPORTS[id]; if (!ap) continue;
      const t = ts(m.obsTime) ?? ts(m.reportTime) ?? Date.now();
      const visKm = typeof m.visib === 'number' ? +(m.visib * 1.60934).toFixed(1) : undefined;
      const windKmh = typeof m.wspd === 'number' ? Math.round(m.wspd * MPS_PER_KNOT * 3.6) : undefined;
      const gustKmh = typeof m.wgst === 'number' ? Math.round(m.wgst * MPS_PER_KNOT * 3.6) : undefined;
      const cat = String(m.fltCat ?? 'VFR');
      if (id === 'EIKY') {
        ents.push({
          id: 'kerry-metar:' + id, kind: 'sensor', source: 'kerry-metar', basis: 'observed', label: ap.name + ' METAR', lat: ap.lat, lon: ap.lon, t,
          props: {
            layer: 'air', status: `${cat}${m.wxString ? ' · ' + m.wxString : ''}`,
            readings: readings([['Temperature', m.temp, '°C'], ['Dew point', m.dewp, '°C'], ['Wind', windKmh, 'km/h'], ['Gust', gustKmh, 'km/h'], ['Wind from', m.wdir, '°'], ['QNH', m.altim, 'hPa'], ['Visibility', visKm, 'km']]),
            raw: m.rawOb, url: 'https://kerryairport.ie/',
          },
        });
        ctx.env('airport', { icao: id, name: ap.name, category: cat, tempC: m.temp, windKmh, gustKmh, qnhHpa: m.altim, raw: m.rawOb }, t, 'observed');
        if (cat === 'IFR' || cat === 'LIFR') {
          ev.push({
            id: `kerry-metar:cat-${id}`, kind: 'flight-delay', source: 'kerry-metar', basis: 'observed', severity: cat === 'LIFR' ? 2 : 1,
            title: `Kerry Airport in ${cat} conditions (low ceiling or visibility)`, detail: String(m.rawOb ?? ''), lat: ap.lat, lon: ap.lon, place: ap.name,
            t, expires: t + 90 * 60e3, url: 'https://aviationweather.gov/data/metar/?ids=EIKY', props: { category: cat },
          });
        }
      }
    }
    ctx.setEntities(ents);
    ctx.setEvents(ev);
  },
});
