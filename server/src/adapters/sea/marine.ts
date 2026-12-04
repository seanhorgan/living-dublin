import { defineAdapter, distM, MPS_PER_KNOT, ts } from '../../core/adapter.ts';
import { CENTER, type Entity } from '../../../../shared/model.ts';
import { readings } from '../env/_readings.ts';

const enc = (q: string) => encodeURIComponent(q);
const r1 = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10) / 10 : undefined);

/** Marine Institute Irish Weather Buoy Network (M2, M3, M4, M5, M6): live offshore Atlantic waves, sea temp, wind. */
const buoys = defineAdapter({
  id: 'marine-buoys',
  intervalMs: 15 * 60e3,
  async poll(ctx) {
    const q = 'station_id,time,latitude,longitude,WaveHeight,WavePeriod,MeanWaveDirection,SeaTemperature,WindSpeed,WindDirection,AirTemperature,AtmosphericPressure&time>=now-8hours';
    const d = await ctx.json<any>('https://erddap.marine.ie/erddap/tabledap/IWBNetwork.json?' + enc(q), { timeoutMs: 35e3 });
    const cols: string[] = d.table?.columnNames ?? [], rows: any[][] = d.table?.rows ?? [];
    const ix = (n: string) => cols.indexOf(n);
    const latest = new Map<string, any[]>();
    for (const row of rows) {
      const id = String(row[ix('station_id')] ?? ''); if (!id) continue;
      const cur = latest.get(id);
      if (!cur || String(row[ix('time')]) > String(cur[ix('time')])) latest.set(id, row);
    }
    const LABELS: Record<string, string> = {
      M3: 'Atlantic buoy M3 (SW of Dublin)',
      M6: 'Deep Atlantic buoy M6 (West of Ireland)',
      M4: 'Atlantic buoy M4 (NW Ireland)',
      M5: 'Celtic Sea buoy M5',
      M2: 'Irish Sea buoy M2',
    };
    const out: Entity[] = [];
    for (const [id, row] of latest) {
      const lat = Number(row[ix('latitude')]), lon = Number(row[ix('longitude')]), t = ts(row[ix('time')]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || !t) continue;
      // Keep Atlantic / SW Ireland buoys relevant to Dublin's coast (M3, M6, M4, M5)
      if (!['M3', 'M6', 'M4', 'M5'].includes(id)) continue;
      const wave = r1(row[ix('WaveHeight')]), per = r1(row[ix('WavePeriod')]), wdir = r1(row[ix('MeanWaveDirection')]);
      const sst = r1(row[ix('SeaTemperature')]), air = r1(row[ix('AirTemperature')]), pres = r1(row[ix('AtmosphericPressure')]);
      const wspdKt = r1(row[ix('WindSpeed')]), wspdMps = wspdKt != null ? r1(wspdKt * MPS_PER_KNOT) : undefined;
      const km = Math.round(distM(lat, lon, CENTER.lat, CENTER.lon) / 1000);
      out.push({
        id: 'marine-buoys:' + id, kind: 'buoy', source: 'marine-buoys', basis: 'observed',
        label: LABELS[id] ?? `Marine Institute buoy ${id}`, lat, lon, t,
        props: {
          readings: readings([['Waves', wave, 'm'], ['Wave period', per, 's'], ['Wave dir', wdir, '°'], ['Sea temp', sst, '°C'], ['Wind', wspdMps != null ? Math.round(wspdMps * 3.6) : undefined, 'km/h'], ['Air', air, '°C'], ['Pressure', pres, 'hPa']]),
          status: `${km} km offshore · Irish Weather Buoy Network`,
          url: 'https://www.marine.ie/site-area/data-services/real-time-observations/irish-weather-buoy-network',
        },
      });
      if (id === 'M3') {
        ctx.env('sea', JSON.parse(JSON.stringify({ waveM: wave, periodS: per, dirDeg: wdir, waterTempC: sst, windMps: wspdMps, airTempC: air, pressureHpa: pres, station: 'Marine Institute M3 (SW of Dublin)' })), t, 'observed');
      }
    }
    if (!out.length) throw new Error('no Marine Institute buoys reporting');
    ctx.setEntities(out);
  },
});

/** Open-Meteo Marine coastal sea state directly in Dublin Bay (53.33 N, 6.12 W). */
const dublinBaySea = defineAdapter({
  id: 'dublin-bay-sea',
  intervalMs: 20 * 60e3,
  async poll(ctx) {
    const d = await ctx.json<any>('https://marine-api.open-meteo.com/v1/marine?latitude=53.33&longitude=-6.12&timeformat=unixtime&current=wave_height,wave_period,wave_direction,swell_wave_height,swell_wave_period,sea_surface_temperature');
    const c = d.current; if (!c) throw new Error('no Dublin Bay marine data');
    const t = (c.time ?? Math.floor(Date.now() / 1000)) * 1000;
    const waveM = r1(c.wave_height), swellM = r1(c.swell_wave_height), sst = r1(c.sea_surface_temperature);
    // Only populate env.sea if M3 buoy hasn't reported recently; always expose Dublin Bay buoy entity
    if (!ctx.getEnv('sea')) {
      ctx.env('sea', JSON.parse(JSON.stringify({ waveM, periodS: r1(c.wave_period), dirDeg: r1(c.wave_direction), waterTempC: sst, station: 'Dublin Bay (Open-Meteo Marine)' })), t, 'estimated');
    }
    ctx.setEntities([{
      id: 'dublin-bay-sea:bay', kind: 'buoy', source: 'dublin-bay-sea', basis: 'estimated',
      label: 'Dublin Bay sea state', lat: 53.33, lon: -6.12, t,
      props: {
        readings: readings([['Wave height', waveM, 'm'], ['Wave period', r1(c.wave_period), 's'], ['Swell', swellM, 'm'], ['Swell period', r1(c.swell_wave_period), 's'], ['Wave dir', r1(c.wave_direction), '°'], ['Sea temp', sst, '°C']]),
        status: 'Modelled coastal sea state · Open-Meteo Marine',
        url: 'https://open-meteo.com/en/docs/marine-weather-api',
      },
    }]);
  },
});

export default [buoys, dublinBaySea];
