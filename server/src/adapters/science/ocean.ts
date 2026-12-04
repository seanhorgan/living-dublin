import { defineAdapter, ts, csv, distM } from '../../core/adapter.ts';
import { CENTER, type Entity } from '../../../../shared/model.ts';

const rows = (t: string) => csv(t).slice(1);
const enc = (q: string) => q.replace(/>/g, '%3E').replace(/</g, '%3C').replace(/"/g, '%22');

/** Euro-Argo profiling floats drifting in the Irish Sea and the Celtic Sea approaches to Dublin. */
const argo = defineAdapter({
  id: 'argo-floats',
  intervalMs: 6 * 3600e3,
  async poll(ctx) {
    const q = enc('platform_number,time,latitude,longitude&time>=now-20days&latitude>=51.7&latitude<=54.4&longitude>=-8.2&longitude<=-4.4&distinct()');
    const latest = new Map<string, any>();
    let csvText = '';
    try {
      csvText = await ctx.text('https://erddap.ifremer.fr/erddap/tabledap/ArgoFloats.csv?' + q, { timeoutMs: 60000 });
    } catch (e) {
      // ERDDAP answers 404 "Your query produced no matching results" when no float has surfaced in
      // the box recently. That is an empty sea, not a broken feed: publish nothing and stay healthy.
      if (/no matching results|Not Found/i.test(String((e as Error)?.message ?? e))) csvText = '';
      else throw e;
    }
    for (const r of csvText ? rows(csvText) : []) {
      const p = latest.get(r.platform_number); if (!p || r.time > p.time) latest.set(r.platform_number, r);
    }
    ctx.setEntities([...latest.values()].map((r): Entity => ({
      id: 'argo-floats:' + r.platform_number, kind: 'buoy', source: 'argo-floats', basis: 'observed',
      label: `Argo float ${r.platform_number}`, lat: +r.latitude, lon: +r.longitude, t: ts(r.time)!,
      props: { status: 'Drifting Atlantic profiler, last surfaced position', km: Math.round(distM(+r.latitude, +r.longitude, CENTER.lat, CENTER.lon) / 1000), url: `https://fleetmonitoring.euro-argo.eu/float/${r.platform_number}` },
    })));
  },
});

/** Satellite sea-surface temperature sampled across Dublin Bay and the Irish Sea. */
const sst = defineAdapter({
  id: 'mur-sst',
  intervalMs: 6 * 3600e3,
  async poll(ctx) {
    const q = 'analysed_sst[(last)][(53.1):15:(53.6)][(-6.5):15:(-5.6)]'.replace(/\[/g, '%5B').replace(/\]/g, '%5D');
    const r = rows(await ctx.text('https://coastwatch.pfeg.noaa.gov/erddap/griddap/jplMURSST41.csv?' + q, { timeoutMs: 60000 })).filter((x) => x.analysed_sst && x.analysed_sst !== 'NaN'), v = r.map((x) => +x.analysed_sst);
    if (!v.length) throw new Error('no SST values');
    ctx.env('sst', { meanC: Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100, minC: Math.min(...v), maxC: Math.max(...v), grid: r.map((x) => [+x.latitude, +x.longitude, Math.round(+x.analysed_sst * 100) / 100]), source: 'JPL MUR v4.1 via NOAA CoastWatch', area: 'Dublin Bay & the Irish Sea' }, ts(r[0].time));
  },
});

export default [argo, sst];
