import { defineAdapter, ts, plain, localDate, localTime } from '../../core/adapter.ts';
import { BOUNDS, CENTER, inBounds, type CityEvent, type Entity } from '../../../../shared/model.ts';

const ICON: Record<string, string> = { Aves: 'Bird', Mammalia: 'Mammal', Reptilia: 'Reptile', Amphibia: 'Amphibian', Actinopterygii: 'Fish', Insecta: 'Insect', Arachnida: 'Spider', Mollusca: 'Mollusk', Plantae: 'Plant', Fungi: 'Fungus', Animalia: 'Animal', Chromista: 'Seaweed', Protozoa: 'Slime mold' };
const r3 = (v: number) => Math.round(v * 1000) / 1000;

/**
 * iNaturalist across Tralee Bay Nature Reserve, Slieve Mish, Banna, Killarney National Park, and Dingle.
 * Last 7 days so Kerry's rural & coastal observations stay lively year-round; obscured threatened taxa stay obscured.
 */
const inat = defineAdapter({
  id: 'inaturalist',
  intervalMs: 20 * 60e3,
  async poll(ctx) {
    const now = Date.now(), fields = '(id:!t,quality_grade:!t,time_observed_at:!t,location:!t,obscured:!t,uri:!t,taxon:(name:!t,preferred_common_name:!t,iconic_taxon_name:!t,threatened:!t),photos:(url:!t,license_code:!t))';
    const base = `https://api.inaturalist.org/v2/observations?nelat=${BOUNDS.north}&nelng=${BOUNDS.east}&swlat=${BOUNDS.south}&swlng=${BOUNDS.west}&d1=${localDate(now - 7 * 864e5)}&order_by=created_at&order=desc&captive=false&geo=true&without_taxon_id=43584&quality_grade=research,needs_id&per_page=150&fields=${fields}`;
    const d = await ctx.json<any>(base, { timeoutMs: 40000 });
    const out: Entity[] = [];
    for (const o of d.results ?? []) {
      const t = ts(o.time_observed_at), [lat, lon] = String(o.location ?? '').split(',').map(Number);
      if (!t || !o.taxon || !Number.isFinite(lat) || !inBounds(lat, lon) || t > now + 36e5) continue;
      const common = o.taxon.preferred_common_name as string | undefined, photo = (o.photos ?? []).find((p: any) => p.license_code === 'cc0'), group = ICON[o.taxon.iconic_taxon_name] ?? 'Living thing';
      out.push({
        id: 'inaturalist:' + o.id, kind: 'wildlife', source: 'inaturalist', basis: 'observed', label: common ?? o.taxon.name,
        lat: o.obscured ? Math.round(lat * 10) / 10 : r3(lat), lon: o.obscured ? Math.round(lon * 10) / 10 : r3(lon), t, expires: now + 7 * 864e5,
        props: { group, species: o.taxon.name, status: o.quality_grade === 'research' ? 'Identification confirmed' : 'Awaiting identification', threatened: o.taxon.threatened || undefined, obscured: o.obscured || undefined, precision: o.obscured ? 'hidden within about 20 km' : 'about 100 m', image: photo ? String(photo.url).replace('/square.', '/medium.') : undefined, url: `https://www.inaturalist.org/observations/${o.id}` },
      });
    }
    ctx.setEntities(out);
    const groups: Record<string, number> = {}; for (const e of out) groups[e.props.group as string] = (groups[e.props.group as string] ?? 0) + 1;
    ctx.env('wildlife', { observations7d: d.total_results ?? out.length, shown: out.length, groups }, out.length ? Math.max(...out.map((e) => e.t)) : now);
  },
});

const ebird = defineAdapter({
  id: 'ebird',
  intervalMs: 30 * 60e3,
  requires: ['EBIRD_API_KEY'],
  async poll(ctx) {
    const headers = { 'x-ebirdapitoken': ctx.secret('EBIRD_API_KEY')! }, q = `lat=${CENTER.lat}&lng=${CENTER.lon}&dist=35&back=5&maxResults=300`;
    const [recent, notable] = [await ctx.json<any[]>(`https://api.ebird.org/v2/data/obs/geo/recent?${q}&hotspot=true`, { headers }), await ctx.json<any[]>(`https://api.ebird.org/v2/data/obs/geo/recent/notable?${q}&hotspot=true&detail=simple`, { headers })];
    const rare = new Set(notable.map((o) => o.speciesCode)), seen = new Set<string>(), out: Entity[] = [], ev: CityEvent[] = [];
    for (const o of [...notable, ...recent]) {
      const t = localTime(o.obsDt), key = o.locId + o.speciesCode; if (!t || o.locationPrivate || o.obsValid === false || seen.has(key) || !inBounds(o.lat, o.lng)) continue; seen.add(key);
      out.push({ id: `ebird:${key}`, kind: 'wildlife', source: 'ebird', basis: 'observed', label: o.comName, lat: o.lat, lon: o.lng, t, expires: t + 5 * 864e5, props: { group: 'Bird', species: o.sciName, count: o.howMany, place: plain(o.locName, 60), notable: rare.has(o.speciesCode) || undefined, url: `https://ebird.org/hotspot/${o.locId}` } });
      if (rare.has(o.speciesCode) && !ev.some((x) => x.props.code === o.speciesCode)) ev.push({ id: `ebird:rare-${o.speciesCode}-${localDate(t)}`, kind: 'wildlife', source: 'ebird', title: `Rare bird in Kerry: ${o.comName} at ${plain(o.locName, 50)}`, lat: o.lat, lon: o.lng, place: plain(o.locName, 60), t, severity: 1, basis: 'observed', expires: t + 3 * 864e5, url: `https://ebird.org/hotspot/${o.locId}`, props: { code: o.speciesCode, species: o.sciName } });
    }
    ctx.setEntities(out.slice(0, 300)); ctx.setEvents(ev.slice(0, 30));
  },
});

export default [inat, ebird];
