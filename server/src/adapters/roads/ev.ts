import { defineAdapter, plain, ts } from '../../core/adapter.ts';
import { BOUNDS, inBounds, type Entity } from '../../../../shared/model.ts';
import { DAY, HOUR } from './_util.ts';

/** Public EV charging stations across County Dublin from OpenStreetMap (ESB ecars, EasyGo, Ionity, Tesla, Lidl). */
const osmEv = defineAdapter({
  id: 'dublin-ev',
  intervalMs: 12 * HOUR,
  async poll(ctx) {
    const kept = ctx.cacheGet<Entity[]>('list');
    if (kept) return ctx.setEntities(kept);
    const q = `[out:json][timeout:25];(node["amenity"="charging_station"](${BOUNDS.south},${BOUNDS.west},${BOUNDS.north},${BOUNDS.east});way["amenity"="charging_station"](${BOUNDS.south},${BOUNDS.west},${BOUNDS.north},${BOUNDS.east}););out center;`;
    // overpass-api.de saturates regularly ("all query workers are busy"); the Kumi mirror is the
    // conventional second opinion, and a politeness delay on the retry costs nothing at a 12 h cadence.
    let d: any;
    for (const host of ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']) {
      try { d = await ctx.json<any>(host + '?data=' + encodeURIComponent(q), { timeoutMs: 45e3 }); break; }
      catch (e) { if (host.startsWith('https://overpass.kumi')) throw e; ctx.log(`overpass-api.de failed, trying the mirror`); }
    }
    const now = Date.now(), out: Entity[] = [];
    for (const el of d.elements ?? []) {
      const lat = el.lat ?? el.center?.lat, lon = el.lon ?? el.center?.lon, t = el.tags ?? {};
      if (!inBounds(lat, lon)) continue;
      const op = t.operator || t.brand || t.network;
      const label = plain(t.name || (op ? `${op} EV Charger` : 'EV Charging Station'), 60);
      out.push({
        id: 'dublin-ev:' + el.id, kind: 'ev', source: 'dublin-ev', basis: 'observed', label, lat, lon, t: now,
        props: {
          network: op || undefined, capacity: t.capacity ? +t.capacity || t.capacity : undefined,
          fee: t.fee || undefined, hours: t.opening_hours || undefined,
          url: `https://www.openstreetmap.org/${el.type}/${el.id}`,
        },
      });
    }
    if (!out.length) throw new Error('no EV chargers returned from Overpass');
    ctx.cacheSet('list', out, DAY);
    ctx.setEntities(out);
  },
});

const ocm = defineAdapter({
  id: 'open-charge-map',
  intervalMs: 12 * HOUR,
  requires: ['OPENCHARGEMAP_API_KEY'],
  async poll(ctx) {
    const d = await ctx.json<any[]>(`https://api.openchargemap.io/v3/poi/?output=json&boundingbox=(${BOUNDS.south},${BOUNDS.west}),(${BOUNDS.north},${BOUNDS.east})&maxresults=400&compact=false&verbose=false&statustypeid=50,10,20`, { headers: { 'x-api-key': ctx.secret('OPENCHARGEMAP_API_KEY')! }, timeoutMs: 45e3 });
    ctx.setEntities(d.filter((s) => inBounds(s.AddressInfo?.Latitude, s.AddressInfo?.Longitude)).map((s): Entity => ({
      id: 'open-charge-map:' + s.ID, kind: 'ev', source: 'open-charge-map', basis: 'observed', label: plain(s.AddressInfo.Title, 60), lat: s.AddressInfo.Latitude, lon: s.AddressInfo.Longitude, t: ts(s.DateLastVerified) ?? ts(s.DateLastStatusUpdate) ?? Date.now(),
      props: { network: s.OperatorInfo?.Title, ports: s.NumberOfPoints ?? undefined, kW: Math.max(0, ...(s.Connections ?? []).map((c: any) => c.PowerKW ?? 0)) || undefined, status: s.StatusType?.Title, attribution: 'Open Charge Map, CC BY 4.0' },
    })));
  },
});

export default [osmEv, ocm];
