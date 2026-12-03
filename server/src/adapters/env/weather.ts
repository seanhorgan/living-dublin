import { defineAdapter, ts, localDate, localTime, MPS_PER_KNOT } from '../../core/adapter.ts';
import { CENTER } from '../../../../shared/model.ts';

const OM = `https://api.open-meteo.com/v1/forecast?latitude=${CENTER.lat}&longitude=${CENTER.lon}&wind_speed_unit=ms&timeformat=unixtime&timezone=Europe%2FDublin`;
const MET_VALENTIA = 'https://prodapi.metweb.ie/observations/valentia/today';
const AWC_KERRY = 'https://aviationweather.gov/api/data/metar?ids=EIKY,EINN&format=json';
type Wx = 'clear' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'sleet' | 'thunder';

/** WMO weather code (Open-Meteo) → our condition. */
export function wmo(code: number, cloud: number): Wx {
  if (code >= 95) return 'thunder';
  if ([56, 57, 66, 67].includes(code)) return 'sleet';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if ((code >= 51 && code <= 65) || (code >= 80 && code <= 82)) return 'rain';
  if (code === 45 || code === 48) return 'fog';
  return cloud >= 0.5 ? 'cloudy' : 'clear';
}

const OKTA: Record<string, number> = { CLR: 0, SKC: 0, NSC: 0, CAVOK: 0, FEW: 0.19, SCT: 0.44, BKN: 0.75, OVC: 1, VV: 1 };
const DIR_DEG: Record<string, number> = { N: 0, NNE: 22.5, NE: 45, ENE: 67.5, E: 90, ESE: 112.5, SE: 135, SSE: 157.5, S: 180, SSW: 202.5, SW: 225, WSW: 247.5, W: 270, WNW: 292.5, NW: 315, NNW: 337.5 };
interface Obs {
  t: number; from: 'met' | 'awc'; station: string; tempC?: number; dewC?: number; humidity?: number; windMps?: number; windDir?: number; gustMps?: number;
  pressureHpa?: number; visibilityM?: number; text?: string; wx?: Wx; rainMmH?: number; layers: { amount: number; baseM?: number }[];
}
const num = (v: unknown): number | undefined => { const n = typeof v === 'number' ? v : typeof v === 'string' && /^-?[\d.]+$/.test(v.trim()) ? +v.trim() : NaN; return Number.isFinite(n) ? n : undefined; };

function fromMet(arr: any): Obs | undefined {
  if (!Array.isArray(arr) || !arr.length) return undefined;
  const x = arr.at(-1);
  const dateStr = String(x.date ?? '').trim(), timeStr = String(x.reportTime ?? '').trim();
  // Met Éireann date format: "03-12-2026" and reportTime "17:00"
  const dm = /^(\d{2})-(\d{2})-(\d{4})$/.exec(dateStr);
  const t = dm ? localTime(`${dm[3]}-${dm[2]}-${dm[1]} ${timeStr || '00:00'}`) : Date.now();
  if (!t) return undefined;
  const desc = String(x.weatherDescription ?? '').replace(/^"|"$/g, '').trim();
  const wx: Wx | undefined = /thunder/i.test(desc) ? 'thunder' : /sleet|hail|freezing/i.test(desc) ? 'sleet' : /snow/i.test(desc) ? 'snow' : /rain|drizzle|shower/i.test(desc) ? 'rain' : /fog|mist/i.test(desc) ? 'fog' : /cloud|overcast/i.test(desc) ? 'cloudy' : /clear|fair|sun/i.test(desc) ? 'clear' : undefined;
  const wspd = num(x.windSpeed), gust = num(x.windGust);
  return {
    t, from: 'met', station: `Met Éireann ${x.name || 'Valentia Observatory'}`,
    tempC: num(x.temperature), humidity: num(x.humidity),
    windMps: wspd !== undefined ? wspd / 3.6 : undefined,
    gustMps: gust !== undefined ? gust / 3.6 : undefined,
    windDir: DIR_DEG[String(x.cardinalWindDirection ?? '').toUpperCase()],
    pressureHpa: num(x.pressure), rainMmH: num(x.rainfall),
    text: desc || undefined, wx, layers: [],
  };
}

function fromMetar(list: any): Obs | undefined {
  if (!Array.isArray(list)) return undefined;
  const m = list.find((x: any) => x.icaoId === 'EIKY') ?? list[0];
  const t = ts(m?.obsTime); if (!t) return undefined;
  const w = String(m.wxString ?? '').split(/\s+/).filter((x) => x && !x.startsWith('VC')), has = (re: RegExp) => w.some((x) => re.test(x));
  const wx: Wx | undefined = has(/TS/) ? 'thunder' : has(/PL|FZRA|FZDZ|GS|GR/) || (has(/RA/) && has(/SN/)) ? 'sleet' : has(/SN|SG/) ? 'snow' : has(/RA|DZ|UP/) ? 'rain' : has(/FG|BR/) ? 'fog' : undefined;
  const vis = /^([\d.]+)/.exec(String(m.visib ?? ''));
  return {
    t, from: 'awc', station: `${m.icaoId} METAR`,
    tempC: num(m.temp), dewC: num(m.dewp), windMps: num(m.wspd) !== undefined ? num(m.wspd)! * MPS_PER_KNOT : undefined,
    windDir: num(m.wdir), gustMps: num(m.wgst) !== undefined ? num(m.wgst)! * MPS_PER_KNOT : undefined,
    pressureHpa: num(m.slp) ?? num(m.altim), visibilityM: vis ? Math.round(+vis[1] * 1609.344) : undefined, wx,
    layers: (m.clouds ?? []).map((l: any) => ({ amount: OKTA[l.cover] ?? 0, baseM: num(l.base) !== undefined ? num(l.base)! * 0.3048 : undefined })),
  };
}

const rh = (t?: number, d?: number) => (t === undefined || d === undefined ? undefined : Math.min(100, 100 * Math.exp((17.625 * d) / (243.04 + d) - (17.625 * t) / (243.04 + t))));
const feels = (o: Obs) => {
  const t = o.tempC, kmh = (o.windMps ?? 0) * 3.6; if (t === undefined) return undefined;
  if (t <= 10 && kmh > 4.8) return 13.12 + 0.6215 * t - 11.37 * kmh ** 0.16 + 0.3965 * t * kmh ** 0.16;
  return t;
};
const r = (v: number | undefined, n = 1) => (v === undefined ? undefined : Math.round(v * 10 ** n) / 10 ** n);
const clean = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null)) as T;

const weather = defineAdapter({
  id: 'weather-now',
  intervalMs: 5 * 60e3,
  staleAfterMs: 40 * 60e3,
  async poll(ctx) {
    const [a, b, c] = await Promise.allSettled([
      ctx.json(MET_VALENTIA),
      ctx.json(AWC_KERRY),
      ctx.json(OM + '&current=temperature_2m,apparent_temperature,dew_point_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl,visibility,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,precipitation,rain,snowfall,snow_depth,weather_code,is_day'),
    ]);
    const obsList = [b.status === 'fulfilled' ? fromMetar(b.value) : undefined, a.status === 'fulfilled' ? fromMet(a.value) : undefined]
      .filter((o): o is Obs => !!o && Date.now() - o.t < 150 * 60e3).sort((x, y) => (x.station.startsWith('EIKY') ? -1 : 0) - (y.station.startsWith('EIKY') ? -1 : 0) || y.t - x.t);
    const o = obsList[0], met = obsList.find((x) => x.from === 'met'), om = c.status === 'fulfilled' ? c.value?.current : undefined;
    if (!o && !om) throw (c as PromiseRejectedResult).reason ?? new Error('no current weather from any source');
    const per = om ? 3600 / (om.interval || 900) : 0, pct = (v: any) => (num(v) !== undefined ? num(v)! / 100 : undefined);
    const band = (lo: number, hi: number) => {
      const l = o?.layers.filter((x) => x.baseM !== undefined && x.baseM >= lo && x.baseM < hi); return l?.length ? Math.max(...l.map((x) => x.amount)) : undefined;
    };
    const sky = !!o?.layers.length, low = band(0, 2000) ?? (sky ? 0 : pct(om?.cloud_cover_low)), mid = band(2000, 6000) ?? pct(om?.cloud_cover_mid), high = band(6000, 2e4) ?? pct(om?.cloud_cover_high);
    const cloud = sky ? Math.max(...o!.layers.map((l) => l.amount), mid ?? 0, high ?? 0) : pct(om?.cloud_cover);
    const sn = num(om?.snowfall), depth = num(om?.snow_depth);
    const precip = num(om?.precipitation) !== undefined ? num(om?.precipitation)! * per : met?.rainMmH;
    ctx.env('weather', clean({
      tempC: r(o?.tempC ?? om?.temperature_2m), feelsC: r((o && feels(o)) ?? om?.apparent_temperature), dewC: r(o?.dewC ?? om?.dew_point_2m),
      humidity: r(o?.humidity ?? met?.humidity ?? rh(o?.tempC, o?.dewC) ?? om?.relative_humidity_2m, 0),
      windMps: r(o?.windMps ?? om?.wind_speed_10m), windDir: r(o?.windDir ?? om?.wind_direction_10m, 0),
      gustMps: r(o?.gustMps ?? met?.gustMps ?? om?.wind_gusts_10m), pressureHpa: r(o?.pressureHpa ?? met?.pressureHpa ?? om?.pressure_msl),
      visibilityM: r(o?.visibilityM ?? om?.visibility, 0),
      cloud: r(cloud, 2), cloudLow: r(low, 2), cloudMid: r(mid, 2), cloudHigh: r(high, 2),
      precipMmH: r(precip, 2), rainMmH: r(num(om?.rain) !== undefined ? num(om?.rain)! * per : met?.rainMmH, 2),
      snowMmH: r(sn !== undefined ? sn * 10 * per : undefined, 2), snowDepthM: r(depth, 3),
      text: met?.text ?? o?.text, isDay: om ? om.is_day === 1 : undefined,
      wx: o?.wx ?? met?.wx ?? (om ? wmo(om.weather_code, cloud ?? 0) : cloud !== undefined && cloud >= 0.5 ? 'cloudy' : 'clear'),
      sources: [o?.station, met && met !== o ? met.station : undefined, om ? 'Open-Meteo Tralee' : undefined].filter(Boolean),
    }), o?.t ?? ts(om.time)!, o ? 'observed' : 'estimated');
  },
});

const forecast = defineAdapter({
  id: 'weather-forecast',
  intervalMs: 30 * 60e3,
  async poll(ctx) {
    const d = await ctx.json(OM + '&forecast_days=4&past_days=10&hourly=temperature_2m,cloud_cover,precipitation,snowfall,wind_speed_10m,wind_direction_10m,weather_code,precipitation_probability&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum');
    const h = d.hourly, now = Date.now(), hourly: any[] = [];
    for (let i = 0; i < h.time.length && hourly.length < 48; i++) {
      const t = h.time[i] * 1000; if (t < now - 3600e3) continue;
      const c = (h.cloud_cover[i] ?? 0) / 100;
      hourly.push(clean({
        t, tempC: h.temperature_2m[i], cloud: c, precipMmH: h.precipitation[i], snowMmH: h.snowfall[i] == null ? undefined : h.snowfall[i] * 10,
        windMps: h.wind_speed_10m[i], windDir: h.wind_direction_10m[i], wx: wmo(h.weather_code[i] ?? 0, c),
        pop: h.precipitation_probability[i] == null ? undefined : h.precipitation_probability[i] / 100,
      }));
    }
    if (!hourly.length) throw new Error('forecast has no future hours');
    const days = new Map<string, any>();
    for (let i = 0; i < d.daily.time.length; i++) {
      const date = localDate(d.daily.time[i] * 1000 + 6 * 3600e3); if (date >= localDate(now)) continue;
      days.set(date, { date, minC: d.daily.temperature_2m_min[i], maxC: d.daily.temperature_2m_max[i], precipMm: d.daily.precipitation_sum[i], snowMm: r(d.daily.snowfall_sum[i] * 10), source: 'Open-Meteo' });
    }
    ctx.env('forecast', { hourly, historyDays: [...days.values()].sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-10), sources: ['Open-Meteo'] }, now, 'estimated');
  },
});

/** Met Éireann 1991–2020 monthly climate normals for Kerry (Valentia Observatory) for anomaly checks. */
const KERRY_NORMALS: [number, number, number][] = [
  [9.8, 4.7, 174], [9.8, 4.5, 134], [11.0, 5.2, 124], [12.7, 6.2, 100], [15.0, 8.3, 104], [17.1, 10.9, 108],
  [18.3, 12.6, 114], [18.4, 12.5, 126], [17.1, 11.1, 128], [14.4, 8.9, 165], [11.8, 6.6, 178], [10.3, 5.2, 175],
];
const normals = defineAdapter({
  id: 'climate-normals',
  intervalMs: 12 * 3600e3,
  async poll(ctx) {
    const day = localDate(), m = +day.slice(5, 7) - 1;
    const [highC, lowC, precipMonthMm] = KERRY_NORMALS[m] ?? KERRY_NORMALS[0];
    ctx.env('normals', { date: day, station: 'Met Éireann Kerry (Valentia 1991–2020 normal)', highC, lowC, precipMm: +(precipMonthMm / 30).toFixed(1) }, localTime(day + ' 00:00')!, 'historical');
  },
});

const air = defineAdapter({
  id: 'air-quality',
  intervalMs: 20 * 60e3,
  async poll(ctx) {
    const d = await ctx.json(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${CENTER.lat}&longitude=${CENTER.lon}&timeformat=unixtime&current=european_aqi,us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,carbon_monoxide,aerosol_optical_depth,dust,uv_index,uv_index_clear_sky&hourly=uv_index&forecast_days=1&timezone=Europe%2FDublin`);
    const c = d.current, eaqi = c.european_aqi ?? c.us_aqi ?? 0;
    const cat = (a: number) => ['Good', 'Fair', 'Moderate', 'Poor', 'Very poor', 'Extremely poor'][a <= 20 ? 0 : a <= 40 ? 1 : a <= 60 ? 2 : a <= 80 ? 3 : a <= 100 ? 4 : 5];
    ctx.env('air', clean({ aqi: eaqi, usAqi: c.us_aqi, category: cat(eaqi), pm25: c.pm2_5, pm10: c.pm10, ozone: c.ozone, no2: c.nitrogen_dioxide, dust: c.dust, aod: c.aerosol_optical_depth, unit: 'µg/m³', sources: ['Copernicus CAMS via Open-Meteo (Tralee)'] }), c.time * 1000, 'estimated');
    const max = Math.max(...(d.hourly?.uv_index ?? []).filter((v: any) => v != null));
    ctx.env('uv', clean({ uv: c.uv_index, clearSky: c.uv_index_clear_sky, maxToday: Number.isFinite(max) ? max : undefined, source: 'CAMS model via Open-Meteo' }), c.time * 1000, 'estimated');
  },
});

/** Precipitation radar over Kerry & SW Ireland via RainViewer global composite tiles (single z6 tile covering Ireland). */
const radar = defineAdapter({
  id: 'radar',
  intervalMs: 5 * 60e3,
  staleAfterMs: 30 * 60e3,
  async poll(ctx) {
    const d = await ctx.json<any>('https://api.rainviewer.com/public/weather-maps.json', { timeoutMs: 20e3 });
    const past: { time: number; path: string }[] = d?.radar?.past ?? [];
    const last = past.at(-1);
    if (!last || !d.host) throw new Error('no RainViewer radar frames');
    // Web Mercator tile z=6, x=30, y=21 covers -11.25.. -5.625 lon, 50.736.. 54.162 lat (all of Munster & Kerry!)
    const Z = 6, X = 30, Y = 21;
    const tileUrl = (path: string) => `${d.host}${path}/512/${Z}/${X}/${Y}/2/1_1.png`;
    const bounds = { west: -11.25, south: 50.736455, east: -5.625, north: 54.162434 };
    const frames = past.slice(-8).map((f) => ({ t: f.time * 1000, url: tileUrl(f.path) }));
    ctx.env('radar', {
      provider: 'RainViewer radar composite (Ireland)', url: tileUrl(last.path), bounds, width: 512, height: 512,
      frames, attribution: 'RainViewer weather radar',
    }, last.time * 1000);
  },
});

export default [weather, forecast, normals, air, radar];
