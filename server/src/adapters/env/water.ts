import { defineAdapter, ts } from '../../core/adapter.ts';
import { inBounds, type CityEvent, type Entity } from '../../../../shared/model.ts';
import { readings } from './_readings.ts';

const r = (v: number, n = 2) => Math.round(v * 10 ** n) / 10 ** n;
const enc = (q: string) => encodeURIComponent(q);

/**
 * Tralee Bay & Fenit Pier Tide Gauge:
 * - Live 15-minute observed water level at Fenit Pier (OPW station 0000023066, OD Malin & staff datum)
 * - 48-hour astronomical predictions + High/Low turning points for Fenit from Marine Institute ERDDAP (`imiTidePrediction`)
 * - Regional coastal tide gauges at Dingle Harbour & Kilrush Lough (`IrishNationalTideGaugeNetwork`)
 */
const tide = defineAdapter({
  id: 'tide-fenit',
  intervalMs: 6 * 60e3,
  staleAfterMs: 45 * 60e3,
  async poll(ctx) {
    const now = Date.now();
    // 1. Predicted tide curve for Fenit (cached 6h)
    let pred = ctx.cacheGet<{ pts: [number, number][]; hilo: { t: number; type: 'H' | 'L'; m: number }[] }>('pred');
    if (!pred) {
      const q = 'stationID,time,Water_Level&stationID="Fenit"&time>=now-6hours&time<=now+48hours';
      const d = await ctx.json<any>('https://erddap.marine.ie/erddap/tabledap/imiTidePrediction.json?' + enc(q), { timeoutMs: 35e3 });
      const rows: any[][] = d.table?.rows ?? [];
      const pts: [number, number][] = rows.map((x): [number, number] => [ts(x[1])!, +x[2]]).filter((x) => Number.isFinite(x[0]) && Number.isFinite(x[1])).sort((a, b) => a[0] - b[0]);
      if (pts.length < 10) throw new Error('insufficient Marine Institute Fenit tide predictions');
      // Detect local extrema (High / Low water) over 30-min windows
      const hilo: { t: number; type: 'H' | 'L'; m: number }[] = [];
      for (let i = 4; i < pts.length - 4; i++) {
        const v = pts[i][1];
        const win = pts.slice(i - 4, i + 5).map((p) => p[1]);
        if (v === Math.max(...win) && (!hilo.length || pts[i][0] - hilo.at(-1)!.t > 3 * 3600e3)) hilo.push({ t: pts[i][0], type: 'H', m: r(v) });
        else if (v === Math.min(...win) && (!hilo.length || pts[i][0] - hilo.at(-1)!.t > 3 * 3600e3)) hilo.push({ t: pts[i][0], type: 'L', m: r(v) });
      }
      pred = { pts, hilo };
      ctx.cacheSet('pred', pred, 6 * 3600e3);
    }

    const at = (t: number) => {
      const i = pred!.pts.findIndex((p) => p[0] > t);
      if (i < 1) return pred!.pts[0]?.[1];
      const [t0, v0] = pred!.pts[i - 1], [t1, v1] = pred!.pts[i];
      return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
    };

    // 2. Live observed tide at Fenit Pier (OPW) + Dingle/Kilrush (Marine Institute ERDDAP)
    const [opwRes, miRes] = await Promise.allSettled([
      ctx.json<any>('https://waterlevel.ie/geojson/latest/', { timeoutMs: 25e3 }),
      ctx.json<any>('https://erddap.marine.ie/erddap/tabledap/IrishNationalTideGaugeNetwork.json?' + enc('station_id,time,latitude,longitude,Water_Level_LAT,Water_Level_OD_Malin&time>=now-2hours'), { timeoutMs: 25e3 }),
    ]);

    let fenitOd: number | undefined, fenitStaff: number | undefined, fenitT = now;
    if (opwRes.status === 'fulfilled') {
      for (const f of opwRes.value?.features ?? []) {
        const p = f.properties;
        if (p?.station_ref !== '0000023066') continue;
        const val = +p.value, tm = ts(p.datetime);
        if (!Number.isFinite(val)) continue;
        if (p.sensor_ref === 'OD') { fenitOd = val; if (tm) fenitT = tm; }
        else if (p.sensor_ref === '0001') { fenitStaff = val; if (tm) fenitT = tm; }
      }
    }

    const predNow = at(fenitT);
    // Fenit MSL ≈ 2.65 m above Chart Datum (LAT), so OD Malin ≈ LAT - 2.65 m
    const levelMsl = fenitOd ?? (predNow != null ? predNow - 2.65 : 0);
    const levelLat = fenitOd != null ? fenitOd + 2.65 : predNow ?? 2.65;
    const surgeM = fenitOd != null && predNow != null ? r(levelLat - predNow, 2) : undefined;
    const next = pred.hilo.filter((x) => x.t > now).slice(0, 5);
    const curve: { t: number; m: number }[] = [];
    for (let x = now - 4 * 3600e3; x <= now + 40 * 3600e3; x += 1800e3) {
      const m = at(x); if (m !== undefined) curve.push({ t: Math.round(x / 1000) * 1000, m: r(m) });
    }
    const seaEnv: any = ctx.getEnv('sea')?.value;
    ctx.env('tide', JSON.parse(JSON.stringify({
      levelM: r(levelLat, 2), levelMsl: r(levelMsl, 2), predictedM: predNow != null ? r(predNow, 2) : undefined, surgeM,
      trend: next[0]?.type === 'H' ? 'rising' : 'falling', next,
      waterTempC: seaEnv?.waterTempC, waterTempStation: seaEnv?.station, curve,
      floodStageM: 5.5, datum: 'LAT (OD Malin MSL)', station: 'Fenit Pier (OPW / Marine Institute)',
    })), fenitT, fenitOd != null ? 'observed' : 'estimated');

    const ents: Entity[] = [{
      id: 'tide-fenit:fenit', kind: 'gauge', source: 'tide-fenit', basis: fenitOd != null ? 'observed' : 'estimated',
      label: 'Fenit Pier tide gauge', lat: 52.2707, lon: -9.8636, t: fenitT,
      props: {
        readings: readings([['Water level (OD Malin)', fenitOd, 'm'], ['Staff gauge', fenitStaff, 'm'], ['Predicted (LAT)', predNow, 'm'], ['Surge', surgeM, 'm']]),
        status: next[0]?.type === 'H' ? 'Rising toward high tide' : 'Falling toward low tide',
        url: 'https://waterlevel.ie/0000023066/OD/',
      },
    }];

    // Add Dingle Harbour & Kilrush Lough live Marine Institute tide gauges
    if (miRes.status === 'fulfilled') {
      const rows: any[][] = miRes.value?.table?.rows ?? [];
      const seen = new Map<string, any[]>();
      for (const row of rows) {
        const id = String(row[0] ?? '');
        if (!/Dingle|Kilrush/i.test(id)) continue;
        const cur = seen.get(id);
        if (!cur || String(row[1]) > String(cur[1])) seen.set(id, row);
      }
      for (const [id, row] of seen) {
        const lat = +row[2], lon = +row[3], tm = ts(row[1]) ?? now;
        if (!inBounds(lat, lon, 0.2)) continue;
        ents.push({
          id: 'tide-fenit:' + id.toLowerCase().replace(/\W+/g, '-'), kind: 'gauge', source: 'tide-fenit', basis: 'observed',
          label: `${id} tide gauge`, lat, lon, t: tm,
          props: {
            readings: readings([['Water level (LAT)', +row[4], 'm'], ['Water level (OD Malin)', +row[5], 'm']]),
            status: 'Irish National Tide Gauge Network',
            url: 'https://www.marine.ie/site-area/data-services/real-time-observations/tidal-observations',
          },
        });
      }
    }
    ctx.setEntities(ents);

    // Flag spring/king high tides (> 5.1 m LAT at Fenit)
    const ev: CityEvent[] = [];
    for (const h of pred.hilo) {
      if (h.type !== 'H' || h.t < now || h.t > now + 36 * 3600e3 || h.m < 5.1) continue;
      ev.push({
        id: `tide-fenit:spring-${h.t}`, kind: 'flood', source: 'tide-fenit', basis: 'scheduled',
        title: `Very high spring tide predicted at Fenit (${h.m.toFixed(1)} m LAT)`,
        detail: `Marine Institute astronomical prediction for Fenit Pier reaches ${h.m.toFixed(2)} m above Chart Datum.`,
        lat: 52.2707, lon: -9.8636, place: 'Fenit Pier & Tralee Bay',
        t: now - (now % 864e5), start: h.t - 3600e3, end: h.t + 3600e3, severity: h.m >= 5.4 ? 2 : 1, expires: h.t + 3 * 3600e3, props: {},
      });
    }
    ctx.setEvents(ev);
  },
});

/** OPW WaterLevel.ie live 15-minute river & estuarine gauges across Tralee and County Kerry (24 stations). */
const opwWater = defineAdapter({
  id: 'opw-water',
  intervalMs: 15 * 60e3,
  async poll(ctx) {
    const d = await ctx.json<any>('https://waterlevel.ie/geojson/latest/', { timeoutMs: 30e3 });
    const by = new Map<string, { name: string; lat: number; lon: number; t: number; staff?: number; od?: number; temp?: number; url?: string }>();
    for (const f of d.features ?? []) {
      const [lon, lat] = f.geometry?.coordinates ?? [];
      const p = f.properties; if (!p || !inBounds(lat, lon)) continue;
      const ref = String(p.station_ref ?? '');
      if (ref === '0000023066') continue; // Fenit Pier is published by tide-fenit
      const val = +p.value, tm = ts(p.datetime); if (!Number.isFinite(val) || !tm || Date.now() - tm > 24 * 3600e3) continue;
      const cur: { name: string; lat: number; lon: number; t: number; staff?: number; od?: number; temp?: number; url?: string } = by.get(ref) ?? { name: String(p.station_name || ref).trim(), lat, lon, t: 0 };
      cur.t = Math.max(cur.t, tm);
      if (p.sensor_ref === '0001') { cur.staff = val; cur.url = `https://waterlevel.ie${p.url}`; }
      else if (p.sensor_ref === 'OD') cur.od = val;
      else if (p.sensor_ref === '0002') cur.temp = val;
      by.set(ref, cur);
    }
    if (!by.size) throw new Error('no OPW gauges in Kerry bounds');
    const out: Entity[] = [];
    const gauges: object[] = [];
    for (const [ref, g] of by) {
      const rd = readings([['Stage', g.staff, 'm'], ['Level (OD Malin)', g.od, 'm'], ['Water temp', g.temp, '°C']]);
      if (!rd.length) continue;
      out.push({
        id: 'opw-water:' + ref, kind: 'gauge', source: 'opw-water', basis: 'observed',
        label: `${g.name} river gauge`, lat: g.lat, lon: g.lon, t: g.t,
        props: { readings: rd, status: 'OPW Hydrometric Network', url: g.url ?? `https://waterlevel.ie/${ref}/` },
      });
      gauges.push({ id: ref, name: g.name, lat: g.lat, lon: g.lon, stageM: g.staff, odM: g.od, t: g.t });
    }
    ctx.setEntities(out);
    ctx.env('rivers', { gauges }, Math.max(...out.map((e) => e.t)));
  },
});

/** EPA Ireland Bathing Water Quality for County Kerry Blue Flag beaches (Banna, Fenit, Ballyheigue, Castlegregory, Inch). */
const KERRY_BEACHES: [string, string, number, number][] = [
  ['Banna Strand', 'banna', 52.3412, -9.8355],
  ['Fenit Beach', 'fenit', 52.2735, -9.8588],
  ['Ballyheigue Beach', 'ballyheigue', 52.3878, -9.8355],
  ['Castlegregory Beach', 'castlegregory', 52.2564, -10.0175],
  ['Inch Beach', 'inch', 52.1388, -9.9782],
  ['Maharees (Cappagh)', 'maharees', 52.3135, -10.0252],
  ['Rossbeigh Beach', 'rossbeigh', 52.0608, -9.9742],
  ['Ballybunion South Beach', 'ballybunion', 52.5078, -9.6762],
];
const bathing = defineAdapter({
  id: 'epa-bathing-water',
  intervalMs: 6 * 3600e3,
  async poll(ctx) {
    // Query EPA Ireland bathing water API (most recent page of measurements)
    const d = await ctx.json<any>('https://data.epa.ie/bw/api/v1/measurements?per_page=100&page=1', { timeoutMs: 25e3 });
    const latest = new Map<string, any>();
    for (const m of d.list ?? []) {
      if (!/kerry/i.test(String(m.county_name ?? ''))) continue;
      const key = String(m.beach_name ?? '').toLowerCase();
      if (!latest.has(key) || String(m.result_date) > String(latest.get(key).result_date)) latest.set(key, m);
    }
    const now = Date.now(), out: Entity[] = [];
    for (const [name, slug, lat, lon] of KERRY_BEACHES) {
      if (!inBounds(lat, lon)) continue;
      const hit = [...latest.entries()].find(([k]) => k.includes(slug))?.[1];
      out.push({
        id: 'epa-bathing-water:' + slug, kind: 'sensor', source: 'epa-bathing-water',
        basis: hit ? 'observed' : 'historical', label: name, lat, lon,
        t: hit ? (ts(hit.result_date) ?? now) : now,
        props: {
          layer: 'air-sensors',
          status: hit ? `Bathing water: ${hit.sample_water_quality_status} (${hit.result_date})` : 'EPA monitored Kerry beach (seasonal May–Sept)',
          url: 'https://www.beaches.ie/',
        },
      });
    }
    ctx.setEntities(out);
  },
});

export default [tide, opwWater, bathing];
