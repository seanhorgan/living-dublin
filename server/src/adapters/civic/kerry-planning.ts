import { defineAdapter, plain, redact, ts, xmlAll, xmlText } from '../../core/adapter.ts';
import { BOUNDS, CENTER, inBounds, type CityEvent } from '../../../../shared/model.ts';

const PLANNING_URL = 'https://services.arcgis.com/NzlPQPKn5QF9v2US/ArcGIS/rest/services/IrishPlanningApplications_FVLayer/FeatureServer/0/query';

/**
 * National Planning Applications (Department of Housing, Local Government and Heritage) for Kerry County Council.
 * Privacy by design: applicant names and home addresses are never requested or published.
 */
const planning = defineAdapter({
  id: 'kerry-planning',
  intervalMs: 4 * 3600e3,
  async poll(ctx) {
    const q = new URLSearchParams({
      where: "PlanningAuthority LIKE '%Kerry%'",
      geometry: `${BOUNDS.west},${BOUNDS.south},${BOUNDS.east},${BOUNDS.north}`,
      geometryType: 'esriGeometryEnvelope',
      inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
      outFields: 'ApplicationNumber,DevelopmentDescription,DevelopmentAddress,ApplicationStatus,ApplicationType,Decision,NumResidentialUnits,FloorArea,ReceivedDate,DecisionDate',
      orderByFields: 'ReceivedDate DESC',
      resultRecordCount: '120',
      returnGeometry: 'true',
      outSR: '4326',
      f: 'json',
    });
    const d = await ctx.json<any>(`${PLANNING_URL}?${q}`, { timeoutMs: 40e3 });
    const now = Date.now(), cutoff = now - 90 * 864e5, ev: CityEvent[] = [];
    for (const f of d.features ?? []) {
      const a = f.attributes ?? {}, g = f.geometry;
      const t = ts(a.ReceivedDate); if (!t || t < cutoff) continue;
      let lat: number | undefined, lon: number | undefined;
      if (g?.rings?.[0]?.length) {
        const ring: [number, number][] = g.rings[0];
        lon = ring.reduce((s, p) => s + p[0], 0) / ring.length;
        lat = ring.reduce((s, p) => s + p[1], 0) / ring.length;
      } else if (typeof g?.x === 'number' && typeof g?.y === 'number') {
        lon = g.x; lat = g.y;
      }
      if (lat == null || lon == null || !inBounds(lat, lon)) continue;
      const addr = redact(plain(a.DevelopmentAddress, 80));
      const desc = redact(plain(a.DevelopmentDescription, 280));
      const units = Number(a.NumResidentialUnits) || 0;
      const area = Number(a.FloorArea) || 0;
      const type = String(a.ApplicationType || 'Planning').toLowerCase().replace(/^./, (c) => c.toUpperCase());
      const big = units >= 5 || area >= 500 || /hotel|wind|solar|school|commercial|apartments|housing|extension.*park/i.test(desc);
      ev.push({
        id: 'kerry-planning:' + a.ApplicationNumber,
        kind: big ? 'development' : 'permit',
        source: 'kerry-planning',
        basis: 'observed',
        title: plain(`${type} (${a.ApplicationNumber}): ${addr || 'Co. Kerry'}`, 110),
        detail: desc || undefined,
        lat: +lat.toFixed(5), lon: +lon.toFixed(5), place: addr || 'Co. Kerry',
        t, severity: big ? 1 : 0, expires: t + 90 * 864e5,
        url: 'https://www.eplanning.ie/KerryCC/searchtypes',
        props: {
          application: a.ApplicationNumber,
          status: a.ApplicationStatus || undefined,
          decision: a.Decision && a.Decision !== 'N/A' ? a.Decision : undefined,
          units: units || undefined,
          floorAreaM2: area ? Math.round(area) : undefined,
        },
      });
    }
    if (!ev.length) throw new Error('no recent Kerry planning applications returned');
    ctx.setEvents(ev);
  },
});

/** Kerry County Council official RSS notices (road closures, works, municipal alerts). */
const coco = defineAdapter({
  id: 'kerry-coco',
  intervalMs: 60 * 60e3,
  async poll(ctx) {
    const xml = await ctx.text('https://www.kerrycoco.ie/feed/', { timeoutMs: 25e3 });
    const now = Date.now(), ev: CityEvent[] = [];
    for (const item of xmlAll(xml, 'item').slice(0, 25)) {
      const title = plain(xmlText(item.inner, 'title'), 110);
      const desc = plain(xmlText(item.inner, 'description'), 240);
      const link = xmlText(item.inner, 'link');
      const t = ts(xmlText(item.inner, 'pubDate')) ?? now;
      if (!title || now - t > 21 * 864e5) continue;
      const road = /road closure|temporary closing|roadworks|traffic/i.test(title + ' ' + desc);
      ev.push({
        id: 'kerry-coco:' + Buffer.from(link || title).toString('base64url').slice(0, 16),
        kind: road ? 'road-closure' : 'public-meeting',
        source: 'kerry-coco', basis: 'observed', title, detail: desc || undefined,
        lat: CENTER.lat, lon: CENTER.lon, place: 'Kerry County Council',
        t, severity: road ? 1 : 0, expires: t + 21 * 864e5, url: link || 'https://www.kerrycoco.ie/', props: {},
      });
    }
    ctx.setEvents(ev);
  },
});

export default [planning, coco];
