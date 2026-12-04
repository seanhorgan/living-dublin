import { defineAdapter, ts, plain, redact, xmlAll } from '../../core/adapter.ts';
import { BOUNDS, inBounds, type CityEvent } from '../../../../shared/model.ts';

/** RIPE Atlas: measurement probes online across Ireland. Counts only; hosts are private volunteers. */
const atlas = defineAdapter({
  id: 'ripe-atlas',
  intervalMs: 10 * 60e3,
  async poll(ctx) {
    const q = 'https://atlas.ripe.net/api/v2/probes/?country_code=IE&page_size=200&fields=id,asn_v4,is_anchor,status_since';
    const [on, off] = [await ctx.json(q + '&status=1'), await ctx.json(q + '&status=2')], now = Date.now();
    const dropped = (off.results ?? []).filter((p: any) => now - p.status_since * 1000 < 3600e3), asn = new Map<number, number>();
    for (const p of on.results ?? []) if (p.asn_v4) asn.set(p.asn_v4, (asn.get(p.asn_v4) ?? 0) + 1);
    ctx.env('internet', { probesOnline: on.count, droppedLastHour: dropped.length, networks: asn.size, anchors: (on.results ?? []).filter((p: any) => p.is_anchor).length, region: 'Ireland' }, now);
    const share = dropped.length / Math.max(1, on.count + dropped.length);
    ctx.setEvents(dropped.length >= 4 && share > 0.2 ? [{ id: 'ripe-atlas:drop-' + Math.floor(now / 36e5), kind: 'internet-outage', source: 'ripe-atlas', title: `${dropped.length} of ${on.count + dropped.length} Irish internet probes went offline within an hour`, detail: 'Measurement probes lose contact when their network or power fails.', t: now, severity: share > 0.4 ? 2 : 1, basis: 'observed', url: 'https://atlas.ripe.net/', expires: now + 2 * 3600e3, props: { share: Math.round(share * 100) / 100 } }] : []);
  },
});

const ioda = defineAdapter({
  id: 'ioda',
  intervalMs: 10 * 60e3,
  async poll(ctx) {
    const now = Math.floor(Date.now() / 1000), B = 'https://api.ioda.inetintel.cc.gatech.edu/v2';
    const [e, s] = await Promise.all([
      ctx.json(`${B}/outages/events?from=${now - 864e2}&until=${now}&entityType=country&entityCode=IE&limit=20`, { timeoutMs: 40000 }),
      ctx.json(`${B}/signals/raw/country/IE?from=${now - 6 * 3600}&until=${now}&maxPoints=40`, { timeoutMs: 40000 }),
    ]);
    const sig: Record<string, unknown> = {}; let t = 0;
    for (const g of (s.data ?? []).flat()) {
      if (!['bgp', 'ping-slash24', 'merit-nt'].includes(g.datasource)) continue;
      const v = (g.values ?? []) as (number | null)[];
      for (let i = v.length - 1; i >= 0; i--) if (typeof v[i] === 'number') { sig[{ bgp: 'bgpPrefixes24', 'ping-slash24': 'activeBlocks24', 'merit-nt': 'telescope' }[g.datasource as 'bgp']!] = Math.round(v[i] as number); t = Math.max(t, (g.from + i * g.step) * 1000); break; }
    }
    ctx.env('reachability', { region: 'Ireland', ...sig, source: 'IODA, Georgia Tech' }, t || now * 1000);
    ctx.setEvents((e.data ?? []).map((x: any): CityEvent => ({ id: `ioda:${x.datasource}-${x.start}`, kind: 'internet-outage', source: 'ioda', title: 'Internet disruption detected in Ireland', detail: `Signal: ${x.datasource}. Lasted ${Math.round(x.duration / 60)} minutes so far.`, t: x.start * 1000, start: x.start * 1000, end: (x.start + x.duration) * 1000, severity: x.score > 10000 ? 2 : 1, basis: 'observed', url: 'https://ioda.inetintel.cc.gatech.edu/country/IE', expires: (x.start + x.duration) * 1000 + 6 * 36e5, props: { signal: x.datasource } })));
  },
});

const cloudflare = defineAdapter({
  id: 'cloudflare-radar',
  intervalMs: 15 * 60e3,
  requires: ['CLOUDFLARE_RADAR_TOKEN'],
  async poll(ctx) {
    const d = await ctx.json('https://api.cloudflare.com/client/v4/radar/annotations/outages?location=IE&dateRange=7d&limit=20', { headers: { authorization: 'Bearer ' + ctx.secret('CLOUDFLARE_RADAR_TOKEN') } });
    ctx.setEvents((d.result?.annotations ?? []).map((a: any): CityEvent => ({ id: 'cloudflare-radar:' + a.id, kind: 'internet-outage', source: 'cloudflare-radar', title: `Internet outage: ${plain(a.scope || a.asnsDetails?.[0]?.name || 'Ireland', 80)}`, detail: plain(a.description, 300), t: ts(a.startDate) ?? Date.now(), start: ts(a.startDate), end: ts(a.endDate), severity: 2, basis: 'observed', url: 'https://radar.cloudflare.com/outage-center', props: { cause: a.outage?.outageCause } })));
  },
});

/** Irish academic & telecom backbones (HEAnet serving MTU Dublin, Eir, Vodafone Ireland, INEX). */
const bgp = defineAdapter({
  id: 'ripestat-bgp',
  intervalMs: 60 * 60e3,
  async poll(ctx) {
    const AS: Record<string, string> = { AS1213: 'HEAnet (MTU Dublin)', AS5466: 'Eir', AS15502: 'Vodafone Ireland', AS2128: 'INEX' }, out: object[] = [], ev: CityEvent[] = []; let t = 0;
    for (const [as, name] of Object.entries(AS)) {
      const d = (await ctx.json(`https://stat.ripe.net/data/routing-status/data.json?resource=${as}`, { timeoutMs: 45000 })).data, v = d.visibility?.v4, q = ts(d.query_time + 'Z') ?? Date.now(); t = Math.max(t, q);
      const share = v?.total_ris_peers ? v.ris_peers_seeing / v.total_ris_peers : undefined;
      out.push({ as, name, visible: share === undefined ? undefined : Math.round(share * 1000) / 1000, prefixes4: d.announced_space?.v4?.prefixes, neighbours: d.observed_neighbours });
      if (share !== undefined && v.total_ris_peers > 50 && share < 0.5) ev.push({ id: `ripestat-bgp:${as}-${Math.floor(q / 36e5)}`, kind: 'internet-outage', source: 'ripestat-bgp', title: `${name} network has partly vanished from the global internet`, detail: `Only ${Math.round(share * 100)}% of RIPE route collectors can see ${as}.`, t: q, severity: 2, basis: 'observed', url: `https://stat.ripe.net/${as}`, expires: q + 3 * 36e5, props: {} });
    }
    ctx.env('routing', { networks: out }, t); ctx.setEvents(ev);
  },
});

/** Shortwave propagation as heard from South-West Ireland (Maidenhead IO51/IO52/IO62). Totals only, no callsigns. */
const wspr = defineAdapter({
  id: 'wspr',
  intervalMs: 15 * 60e3,
  async poll(ctx) {
    const q = `SELECT band,countIf(rx_loc LIKE 'IO5%' OR rx_loc LIKE 'IO62%') AS heard,countIf(tx_loc LIKE 'IO5%' OR tx_loc LIKE 'IO62%') AS sent,max(distance) AS km,max(time) AS t FROM wspr.rx WHERE time>now()-7200 AND (rx_loc LIKE 'IO5%' OR tx_loc LIKE 'IO5%' OR rx_loc LIKE 'IO62%' OR tx_loc LIKE 'IO62%') GROUP BY band ORDER BY heard DESC LIMIT 14 FORMAT JSON`;
    const d = await ctx.json('https://db1.wspr.live/?query=' + encodeURIComponent(q)), rows = d.data ?? [];
    if (!rows.length) { ctx.env('radio', { grid: 'IO52/IO62', window: '2 h', heard: 0, bands: [] }, Date.now()); return; }
    const name = (b: number) => ({ '-1': 'LF', 0: 'MF', 1: '160 m', 3: '80 m', 5: '60 m', 7: '40 m', 10: '30 m', 14: '20 m', 18: '17 m', 21: '15 m', 24: '12 m', 28: '10 m', 50: '6 m', 70: '4 m', 144: '2 m' } as Record<string, string>)[String(b)] ?? `${b} MHz`;
    ctx.env('radio', { grid: 'IO52/IO62', window: '2 h', heard: rows.reduce((s: number, r: any) => s + +r.heard, 0), farthestKm: Math.max(...rows.map((r: any) => +r.km)), bands: rows.map((r: any) => ({ band: name(+r.band), heard: +r.heard, sent: +r.sent, farthestKm: +r.km })) }, Date.parse(rows.map((r: any) => r.t).sort().at(-1).replace(' ', 'T') + 'Z'));
  },
});

const cityWeb = defineAdapter({
  id: 'osm-changesets',
  intervalMs: 15 * 60e3,
  async poll(ctx) {
    const x = await ctx.text(`https://api.openstreetmap.org/api/0.6/changesets?bbox=${BOUNDS.west},${BOUNDS.south},${BOUNDS.east},${BOUNDS.north}&closed=true`), ev: CityEvent[] = [];
    for (const c of xmlAll(x, 'changeset')) {
      const a = c.attrs, t = ts(a.closed_at), s = +a.min_lat, n = +a.max_lat, w = +a.min_lon, e = +a.max_lon;
      if (!t || Date.now() - t > 48 * 36e5 || !(n - s < 0.25 && e - w < 0.35) || !inBounds((s + n) / 2, (w + e) / 2)) continue;
      const note = redact(plain(xmlAll(c.inner, 'tag').find((g) => g.attrs.k === 'comment')?.attrs.v, 120)), k = +a.changes_count;
      ev.push({ id: 'osm-changesets:' + a.id, kind: 'other', source: 'osm-changesets', title: `OpenStreetMap edited in Dublin: ${k} change${k === 1 ? '' : 's'}`, detail: note || undefined, lat: Math.round(((s + n) / 2) * 1e4) / 1e4, lon: Math.round(((w + e) / 2) * 1e4) / 1e4, t, severity: 0, basis: 'observed', url: `https://www.openstreetmap.org/changeset/${a.id}`, expires: t + 48 * 36e5, props: { layer: 'web', changes: k } });
    }
    ctx.setEvents(ev.slice(0, 60));
  },
});

let cursor = 0;
const wiki = defineAdapter({
  id: 'wikipedia-edits',
  intervalMs: 60e3,
  staleAfterMs: 60 * 60e3,
  async poll(ctx) {
    const API = 'https://en.wikipedia.org/w/api.php?format=json&formatversion=2&maxlag=5&';
    const CENTERS = ['52.2713|-9.7016', '52.060|-9.504', '52.445|-9.486', '52.141|-10.268'];
    const pages = ctx.cacheGet<Record<string, { title: string; lat: number; lon: number }>>('pages') ?? {}, done = ctx.cacheGet<number>('centers') ?? 0;
    if (done < CENTERS.length) {
      const d = await ctx.json(`${API}action=query&list=geosearch&gscoord=${encodeURIComponent(CENTERS[done])}&gsradius=10000&gslimit=250`);
      if (d.error) throw new Error('Wikipedia: ' + d.error.code);
      for (const p of d.query?.geosearch ?? []) if (inBounds(p.lat, p.lon)) pages[p.pageid] = { title: p.title, lat: p.lat, lon: p.lon };
      ctx.cacheSet('pages', pages, 14 * 864e5); ctx.cacheSet('centers', done + 1, 13 * 864e5); return;
    }
    const ids = Object.keys(pages), now = Date.now(), ev: CityEvent[] = []; if (!ids.length) return; if (cursor >= ids.length) cursor = 0;
    const d = await ctx.json(`${API}action=query&prop=revisions&rvprop=timestamp%7Cflags&pageids=${ids.slice(cursor, cursor + 50).join('%7C')}`);
    if (d.error) throw new Error('Wikipedia: ' + d.error.code);
    cursor += 50;
    for (const p of d.query?.pages ?? []) {
      const r = p.revisions?.[0], t = ts(r?.timestamp), g = pages[p.pageid]; if (!t || !g || now - t > 72 * 36e5) continue;
      ev.push({ id: `wikipedia-edits:${p.pageid}`, kind: 'other', source: 'wikipedia-edits', title: `Wikipedia article edited: ${p.title}`, lat: g.lat, lon: g.lon, place: p.title, t, severity: 0, basis: 'observed', url: `https://en.wikipedia.org/?curid=${p.pageid}`, expires: t + 72 * 36e5, props: { layer: 'web', minor: r.minor || undefined } });
    }
    ctx.upsertEvents(ev);
  },
});

export default [atlas, ioda, cloudflare, bgp, wspr, cityWeb, wiki];
