import { defineAdapter, ts, distM, plain, xmlAll, xmlText, bearing } from '../../core/adapter.ts';
import { CENTER, type CityEvent, type Entity } from '../../../../shared/model.ts';
import { readings } from '../env/_readings.ts';

/** Regional & major earthquakes via USGS + EMSC Euro-Med Seismic Centre. */
const quakes = defineAdapter({
  id: 'usgs-earthquakes',
  intervalMs: 10 * 60e3,
  async poll(ctx) {
    const now = Date.now(), start = new Date(now - 30 * 864e5).toISOString().slice(0, 10);
    const [emsc, big] = await Promise.all([
      ctx.json<any>(`https://www.seismicportal.eu/fdsnws/event/1/query?format=json&lat=${CENTER.lat}&lon=${CENTER.lon}&maxradius=6&starttime=${start}&limit=50`).catch(() => ({ features: [] })),
      ctx.json<any>('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_week.geojson').catch(() => ({ features: [] })),
    ]);
    const ev = new Map<string, CityEvent>();
    for (const [f, local] of [...(emsc.features ?? []).map((x: any) => [x, true]), ...(big.features ?? []).map((x: any) => [x, false])] as [any, boolean][]) {
      const p = f.properties, [lon, lat, depth] = f.geometry?.coordinates ?? [], t = ts(p.time);
      if (!t || lat == null || ev.has(String(f.id))) continue;
      const mag = Number(p.mag); if (!Number.isFinite(mag)) continue;
      const km = Math.round(distM(lat, lon, CENTER.lat, CENTER.lon) / 1000);
      if (!local && mag < 6.2 && km > 1500) continue;
      const place = String(p.flynn_region ?? p.place ?? 'North Atlantic');
      ev.set(String(f.id), {
        id: 'usgs-earthquakes:' + f.id, kind: 'earthquake', source: 'usgs-earthquakes',
        title: `Magnitude ${mag.toFixed(1)} earthquake, ${place}`,
        detail: `${km} km from Dublin${Number.isFinite(depth) ? `, ${Math.abs(Math.round(depth))} km deep` : ''}.`,
        lat, lon, place, t, start: t, severity: local ? (mag >= 3.2 ? 2 : mag >= 2.0 ? 1 : 0) : 0,
        basis: now - t < 2 * 864e5 ? 'observed' : 'historical',
        url: p.url || 'https://www.seismicportal.eu/', expires: t + (local ? 30 : 3) * 864e5,
        props: { mag, depthKm: depth, km, local },
      });
    }
    ctx.setEvents([...ev.values()]);
  },
});

/** DIAS Irish National Seismic Network (INSN) bulletins & earthquake reports across Ireland. */
const dias = defineAdapter({
  id: 'dias-seismic',
  intervalMs: 2 * 3600e3,
  async poll(ctx) {
    const xml = await ctx.text('https://www.insn.ie/feed/', { timeoutMs: 25e3 });
    const now = Date.now(), ev: CityEvent[] = [];
    for (const item of xmlAll(xml, 'item').slice(0, 8)) {
      const title = plain(xmlText(item.inner, 'title'), 110);
      const desc = plain(xmlText(item.inner, 'description'), 240);
      const link = xmlText(item.inner, 'link');
      const t = ts(xmlText(item.inner, 'pubDate')) ?? now;
      if (!title || now - t > 60 * 864e5) continue;
      ev.push({
        id: 'dias-seismic:' + Buffer.from(link || title).toString('base64url').slice(0, 14),
        kind: 'earthquake', source: 'dias-seismic', basis: now - t < 3 * 864e5 ? 'observed' : 'historical',
        title, detail: desc || undefined, place: 'Ireland (DIAS INSN)', t, severity: /dublin|munster|cork|clare|limerick/i.test(title + desc) ? 1 : 0,
        expires: t + 60 * 864e5, url: link || 'https://www.insn.ie/', props: {},
      });
    }
    ctx.setEvents(ev);
  },
});

/** Weather balloons heard by SondeHub volunteers (including twice-daily launches from Valentia Observatory in Co. Dublin!). */
const sondes = defineAdapter({
  id: 'radiosondes',
  intervalMs: 2 * 60e3,
  async poll(ctx) {
    const d = await ctx.json<Record<string, any>>(`https://api.v2.sondehub.org/sondes?lat=${CENTER.lat}&lon=${CENTER.lon}&distance=400000&last=10800`), out: Entity[] = [];
    for (const [serial, s] of Object.entries(d)) {
      const t = ts(s.datetime); if (!t || Date.now() - t > 3 * 36e5 || s.lat == null) continue;
      const age = Date.now() - t, down = s.vel_v < -1;
      out.push({
        id: 'radiosondes:' + serial, kind: 'other', source: 'radiosondes', basis: 'observed',
        label: `Weather balloon ${s.type ?? ''}`.trim(), lat: s.lat, lon: s.lon, alt: s.alt, heading: s.heading, speed: s.vel_h, t, expires: t + 3 * 36e5,
        props: {
          layer: 'sky', class: 'balloon', status: age > 15 * 60e3 ? 'last heard' : down ? 'falling' : 'rising',
          readings: readings([['Altitude', s.alt / 1000, 'km'], ['Temperature', s.temp, '°C'], ['Humidity', s.humidity, '%'], ['Vertical speed', s.vel_v, 'm/s'], ['Wind', s.vel_h, 'm/s']]),
          km: Math.round(distM(s.lat, s.lon, CENTER.lat, CENTER.lon) / 1000), toward: Math.round(bearing(CENTER.lat, CENTER.lon, s.lat, s.lon)),
          url: `https://sondehub.org/${serial}`,
        },
      });
    }
    ctx.setEntities(out);
  },
});

/** IRIS FDSN operating seismograph stations in Munster & SW Ireland (Irish National Seismic Network EI). */
const seismographs = defineAdapter({
  id: 'seismographs',
  intervalMs: 24 * 3600e3,
  async poll(ctx) {
    const txt = await ctx.text(`https://service.iris.edu/fdsnws/station/1/query?minlatitude=51.4&maxlatitude=53.6&minlongitude=-10.8&maxlongitude=-8.2&level=station&format=text&endafter=${new Date().toISOString().slice(0, 10)}`);
    const out = new Map<string, Entity>();
    for (const l of txt.split('\n').slice(1)) {
      const [net, sta, la, lo, el, name] = l.split('|'); if (!sta || net === 'SY') continue;
      const key = `${(+la).toFixed(3)},${(+lo).toFixed(3)}`; if (out.has(key)) continue;
      out.set(key, {
        id: `seismographs:${net}-${sta}`, kind: 'sensor', source: 'seismographs', basis: 'observed',
        label: `Seismograph, ${name || sta}`, lat: +la, lon: +lo, alt: +el, t: Date.now(),
        props: { network: net === 'EI' ? 'Irish National Seismic Network (DIAS)' : net, station: sta },
      });
    }
    if (!out.size) throw new Error('no Irish seismograph stations returned');
    ctx.setEntities([...out.values()]);
  },
});

export default [quakes, dias, sondes, seismographs];
