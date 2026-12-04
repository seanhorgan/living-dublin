import { defineAdapter, ts } from '../../core/adapter.ts';
import { inBounds, type CityEvent, type Entity } from '../../../../shared/model.ts';
import { readings } from './_readings.ts';

const r = (v: number, n = 2) => Math.round(v * 10 ** n) / 10 ** n;
const enc = (q: string) => encodeURIComponent(q);

/** Dublin Port tide station: 53.3457 N, 6.2217 W (North Wall, at the mouth of the Liffey). */
const TIDE_LAT = 53.3457, TIDE_LON = -6.2217;
/** Chart datum (LAT) sits ~2.46 m below OD Malin at Dublin Port — measured live from the gauge, which
 *  publishes both datums. Same relationship the Fenit build used (2.65 m). */
const LAT_OFFSET_M = 2.46;

/**
 * Dublin Bay tide:
 * - 48-hour astronomical predictions + High/Low turning points for Dublin Port (Marine Institute ERDDAP `imiTidePrediction`)
 * - Live observed water level at Dublin Port, Howth and Skerries (`IrishNationalTideGaugeNetwork`, both datums)
 */
const tide = defineAdapter({
  id: 'tide-dublin',
  intervalMs: 6 * 60e3,
  staleAfterMs: 45 * 60e3,
  async poll(ctx) {
    const now = Date.now();
    // 1. Predicted tide curve for Dublin Port (cached 6h)
    let pred = ctx.cacheGet<{ pts: [number, number][]; hilo: { t: number; type: 'H' | 'L'; m: number }[] }>('pred');
    if (!pred) {
      const q = 'stationID,time,Water_Level&stationID="Dublin_Port"&time>=now-6hours&time<=now+48hours';
      const d = await ctx.json<any>('https://erddap.marine.ie/erddap/tabledap/imiTidePrediction.json?' + enc(q), { timeoutMs: 35e3 });
      const rows: any[][] = d.table?.rows ?? [];
      const pts: [number, number][] = rows.map((x): [number, number] => [ts(x[1])!, +x[2]]).filter((x) => Number.isFinite(x[0]) && Number.isFinite(x[1])).sort((a, b) => a[0] - b[0]);
      if (pts.length < 10) throw new Error('insufficient Marine Institute Dublin Port tide predictions');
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

    // 2. Live observed water level at the Dublin Bay gauges (Marine Institute ERDDAP).
    const miRes = await Promise.allSettled([
      ctx.json<any>('https://erddap.marine.ie/erddap/tabledap/IrishNationalTideGaugeNetwork.json?' + enc('station_id,time,latitude,longitude,Water_Level_LAT,Water_Level_OD_Malin&time>=now-2hours'), { timeoutMs: 25e3 }),
    ]);
    const rows: any[][] = miRes[0].status === 'fulfilled' ? (miRes[0].value?.table?.rows ?? []) : [];
    const seen = new Map<string, any[]>();
    for (const row of rows) {
      const id = String(row[0] ?? '');
      if (!/Dublin Port|Howth|Skerries/i.test(id)) continue;
      const cur = seen.get(id);
      if (!cur || String(row[1]) > String(cur[1])) seen.set(id, row);
    }
    const port = seen.get('Dublin Port');
    const portOd = port ? +port[5] : undefined;
    const portT = port ? (ts(port[1]) ?? now) : now;

    const predNow = at(portT);
    // OD Malin ≈ LAT - 2.46 m at Dublin Port; fall back to the 2.46 m mean offset when the gauge is quiet.
    const levelMsl = Number.isFinite(portOd) ? portOd! : (predNow != null ? predNow - LAT_OFFSET_M : 0);
    const levelLat = Number.isFinite(portOd) ? portOd! + LAT_OFFSET_M : predNow ?? LAT_OFFSET_M;
    const surgeM = Number.isFinite(portOd) && predNow != null ? r(levelLat - predNow, 2) : undefined;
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
      floodStageM: 3.6, datum: 'LAT (OD Malin MSL)', station: 'Dublin Port (Marine Institute)',
    })), portT, Number.isFinite(portOd) ? 'observed' : 'estimated');

    const ents: Entity[] = [];
    for (const [id, row] of seen) {
      const lat = +row[2], lon = +row[3], tm = ts(row[1]) ?? now;
      if (!inBounds(lat, lon, 0.2)) continue;
      const label = id === 'Dublin Port' ? 'Dublin Port tide gauge' : `${id.replace(/ Water Level \d$/, '')} tide gauge`;
      ents.push({
        id: 'tide-dublin:' + id.toLowerCase().replace(/\W+/g, '-'), kind: 'gauge', source: 'tide-dublin', basis: 'observed',
        label, lat, lon, t: tm,
        props: {
          readings: readings([['Water level (LAT)', +row[4], 'm'], ['Water level (OD Malin)', +row[5], 'm'], ['Predicted (LAT)', id === 'Dublin Port' ? (predNow != null ? r(predNow, 2) : undefined) : undefined, 'm'], ['Surge', id === 'Dublin Port' ? surgeM : undefined, 'm']]),
          status: id === 'Dublin Port' ? (next[0]?.type === 'H' ? 'Rising toward high tide' : 'Falling toward low tide') : 'Irish National Tide Gauge Network',
          url: 'https://www.marine.ie/site-area/data-services/real-time-observations/tidal-observations',
        },
      });
    }
    ctx.setEntities(ents);

    // Flag spring high tides (> 3.6 m LAT at Dublin Port — neaps run ~2.6-3.2 m)
    const ev: CityEvent[] = [];
    for (const h of pred.hilo) {
      if (h.type !== 'H' || h.t < now || h.t > now + 36 * 3600e3 || h.m < 3.6) continue;
      ev.push({
        id: `tide-dublin:spring-${h.t}`, kind: 'flood', source: 'tide-dublin', basis: 'scheduled',
        title: `High spring tide predicted at Dublin Port (${h.m.toFixed(1)} m LAT)`,
        detail: `Marine Institute astronomical prediction for Dublin Port reaches ${h.m.toFixed(2)} m above Chart Datum. Clontarf, Sandymount and the North Wall are the low-lying spots to watch.`,
        lat: TIDE_LAT, lon: TIDE_LON, place: 'Dublin Port & Dublin Bay',
        t: now - (now % 864e5), start: h.t - 3600e3, end: h.t + 3600e3, severity: h.m >= 3.9 ? 2 : 1, expires: h.t + 3 * 3600e3, props: {},
      });
    }
    ctx.setEvents(ev);
  },
});

/** OPW WaterLevel.ie live 15-minute river & estuarine gauges across County Dublin (Liffey, Dodder, Tolka). */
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
      if (/dublin port/i.test(String(p.station_name ?? ''))) continue; // published by tide-dublin
      const val = +p.value, tm = ts(p.datetime); if (!Number.isFinite(val) || !tm || Date.now() - tm > 24 * 3600e3) continue;
      const cur: { name: string; lat: number; lon: number; t: number; staff?: number; od?: number; temp?: number; url?: string } = by.get(ref) ?? { name: String(p.station_name || ref).trim(), lat, lon, t: 0 };
      cur.t = Math.max(cur.t, tm);
      if (p.sensor_ref === '0001') { cur.staff = val; cur.url = `https://waterlevel.ie${p.url}`; }
      else if (p.sensor_ref === 'OD') cur.od = val;
      else if (p.sensor_ref === '0002') cur.temp = val;
      by.set(ref, cur);
    }
    if (!by.size) throw new Error('no OPW gauges in Dublin bounds');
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

/** EPA Ireland Bathing Water Quality for County Dublin beaches (Portmarnock, Dollymount, Sandymount,
 *  Seapoint, Killiney, Sutton, the Fingal strands). */
const DUBLIN_BEACHES: [string, string, number, number][] = [
  ['Portmarnock, Velvet Strand', 'velvet strand', 53.4150, -6.1300],
  ['Malahide & Balcarrick (Donabate)', 'balcarrick', 53.4950, -6.1200],
  ['Sutton, Burrow Beach', 'burrow', 53.3900, -6.1100],
  ['Claremont Beach (Howth)', 'claremont', 53.3890, -6.0630],
  ['Dollymount Strand', 'dollymount', 53.3650, -6.1500],
  ['Sandymount Strand', 'sandymount', 53.3300, -6.2050],
  ['Seapoint', 'seapoint', 53.2960, -6.1600],
  ['Killiney', 'killiney', 53.2560, -6.1150],
  ['Loughshinny Beach', 'loughshinny', 53.5450, -6.0850],
  ['Skerries, South Beach', 'skerries', 53.5800, -6.1050],
  ['Balbriggan, Front Strand', 'front strand', 53.6080, -6.1780],
];
const bathing = defineAdapter({
  id: 'epa-bathing-water',
  intervalMs: 6 * 3600e3,
  async poll(ctx) {
    // Query EPA Ireland bathing water API (most recent page of measurements)
    const d = await ctx.json<any>('https://data.epa.ie/bw/api/v1/measurements?per_page=200&page=1', { timeoutMs: 25e3 });
    const latest = new Map<string, any>();
    for (const m of d.list ?? []) {
      if (!/dublin/i.test(String(m.county_name ?? ''))) continue;
      const key = String(m.beach_name ?? '').toLowerCase();
      if (!latest.has(key) || String(m.result_date) > String(latest.get(key).result_date)) latest.set(key, m);
    }
    const now = Date.now(), out: Entity[] = [];
    for (const [name, slug, lat, lon] of DUBLIN_BEACHES) {
      if (!inBounds(lat, lon)) continue;
      const hit = [...latest.entries()].find(([k]) => k.includes(slug))?.[1];
      out.push({
        id: 'epa-bathing-water:' + slug.replace(/\W+/g, '-'), kind: 'sensor', source: 'epa-bathing-water',
        basis: hit ? 'observed' : 'historical', label: name, lat, lon,
        t: hit ? (ts(hit.result_date) ?? now) : now,
        props: {
          layer: 'air-sensors',
          status: hit ? `Bathing water: ${hit.sample_water_quality_status} (${hit.result_date})` : 'EPA monitored Dublin beach (seasonal May–Sept)',
          url: 'https://www.beaches.ie/',
        },
      });
    }
    ctx.setEntities(out);
  },
});

export default [tide, opwWater, bathing];
